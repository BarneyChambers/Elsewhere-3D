import test from 'node:test'
import assert from 'node:assert/strict'
import fixture from '../src/world-depth/trip/examples.json' with {type: 'json'}
import {schemaSettleJourney as issue} from '../src/world-depth/trip/owner/schema.js'
import {receiveSettleJourney as receive} from '../src/world-depth/trip/client/receive.js'

const copy = x => JSON.parse(JSON.stringify(x))
const {state, input, context, expected, journey: j} = fixture

function wire(s, command, data) {
  return copy({schema: s.schema, planKey: s.planKey, role: s.role, generation: s.epoch,
    id: command.id, data})
}

function attempt(s, step, base = input, inspect = false) {
  const payload = {...copy(base), phase: step.phase}
  const {gameMs, tick, clear, id} = step
  const c = copy(context)
  if (inspect) c.phase = 'inspect'
  c.clear = clear
  c.clock = {gameMs, tick, mode: s.mode, pending: null}
  c.command = {...c.command, revision: s.revision, payload, id, target: payload.trip}
  const before = copy([s, payload, c])
  const data = issue(s, payload, c)
  const reply = wire(s, c.command, data)
  const result = receive(s, payload, c, reply)
  const {view, ...verified} = result
  assert.deepEqual(verified, data)
  assert.deepEqual([s, payload, c], before)
  if (data.events.length) assert.equal(view.phase, step.phase)
  else assert.equal(Object.hasOwn(result, 'view'), false)
  return result
}

function unchanged(result, before, reason, field) {
  assert.equal(result.ok, false)
  assert.equal(result.reason, reason)
  assert.equal(result.receipt.field, field)
  assert.equal(result.next, before)
  assert.deepEqual(result.events, [])
  assert.equal(Object.hasOwn(result, 'view'), false)
}

test('owner validates all eight exact fields in place and retains the previous receipt', () => {
  const before = copy(fixture)
  assert.deepEqual(issue(state, input, context), expected)
  for (const key of Object.keys(input)) {
    const bad = copy(input)
    delete bad[key]
    const saved = copy(bad)
    const refusal = issue(expected.next, bad, context)
    unchanged(refusal, expected.next, 'missing_field', 'input.' + key)
    assert.deepEqual(refusal.receipt.previous, expected.receipt)
    assert.deepEqual(bad, saved)
    Object.defineProperty(bad, key, {enumerable: true, get: () => assert.fail('input getter')})
    unchanged(issue(state, bad, context), state, 'missing_field', 'input.' + key)
  }
  const extra = {...input, [Symbol('trip')]: 'another leg'}
  unchanged(issue(state, extra, context), state, 'unknown_field', 'input')
  assert.deepEqual(fixture, before)
})

test('one failed seat, weight, landing or fare check refuses the whole party', () => {
  for (const [patch, clear, reason, field] of [
    [{seats: 1}, true, 'seat_capacity', 'input.party'],
    [{capacity: 6}, true, 'load_capacity', 'input.loads'],
    [{}, false, 'landing_unavailable', 'context.clear'],
    [{funds: 6, balance: 6}, true, 'insufficient_fare', 'input.hold'],
    [{driver: state.people[1]}, true, 'duplicate_entity', 'state']
  ]) {
    const before = {...copy(state), ...patch}
    unchanged(issue(before, input, {...context, clear}), before, reason, field)
    assert.equal(before.history.length, 0)
    assert.equal(before.balance, before.funds)
  }
})

test('validate reply scope and the entire result before offering a choice', () => {
  const valid = () => wire(state, context.command, expected)
  const decode = reply => receive(state, input, context, reply)
  for (const [key, value, reason] of [
    ['schema', 2, 'version_conflict'], ['role', 'other', 'role_conflict'],
    ['id', 'old', 'stale_reply'], ['generation', 1, 'stale_reply'],
    ['planKey', state.planKey.replace('Quay', 'Quay2'), 'world_conflict']
  ]) {
    const reply = valid()
    reply[key] = value
    Object.defineProperty(reply.data, 'next', {get: () => assert.fail('read before scope')})
    const failed = decode(reply)
    unchanged(failed, state, reason, 'reply.' + key)
    if (key === 'schema') assert.deepEqual(failed.receipt, {field: 'reply.schema',
      supportedSchema: 1, actualSchema: 2, recovery: 'reload_matching_world'})
  }
  // A future envelope can change every field other than its discriminator.
  const future = decode({schema: 3, get body() { return assert.fail('future payload') }})
  unchanged(future, state, 'version_conflict', 'reply.schema')
  assert.equal(future.receipt.actualSchema, 3)
  assert.equal(future.receipt.recovery, 'reload_matching_world')
  for (const key of Object.keys(valid())) {
    const reply = valid()
    Object.defineProperty(reply, key, {get: () => assert.fail('reply getter')})
    unchanged(decode(reply), state, 'invalid_reply', 'reply')
  }
  for (const malformed of [null, [], {...valid(), extra: true}, Object.create(valid())]) {
    unchanged(decode(malformed), state, 'invalid_reply', 'reply')
  }
  for (const change of [
    d => { d.next.balance-- },
    d => { d.next.history[0].receipt.terms.fare++ },
    d => { d.next.people[1] = d.next.people[0] },
    d => { d.next.active.alternate = d.next.active.to },
    d => { d.events[0].charged = 7 },
    d => { d.receipt.cargo[0].serial = 'substituted' },
    d => { delete d.receipt.party[1] },
    d => { d.next.cargo[0] = d.next },
    d => { d.next.routes[Symbol('fake')] = 1 },
    d => Object.defineProperty(d.receipt, 'party', {get: () => assert.fail('payload getter')}),
    d => Object.defineProperty(d.events, 'extra', {value: 'hidden'})
  ]) {
    const reply = valid()
    change(reply.data)
    unchanged(decode(reply), state, 'result_mismatch', 'reply.data')
  }
  const packet = valid()
  const result = decode(packet)
  packet.data.next.people.length = 0
  packet.data.receipt.cargo[0].serial = 'edited'
  const {view, ...verified} = result
  assert.deepEqual(verified, expected)
  assert.equal(view.canCancel, true)
  assert.equal(view.waitUntilMs, j.lock.gameMs)
})

test('cancellation, missed departure and committed alternate keep distinct outcomes', () => {
  const reserved = copy(expected.next)
  const cancelled = attempt(reserved, j.cancel)
  assert.equal(cancelled.receipt.held, 0)
  assert.equal(cancelled.next.balance, state.funds)
  assert.equal(cancelled.view.canCancel, false)
  assert.equal(cancelled.view.disruption, null)
  assert.equal(cancelled.view.returnOffer, null)
  unchanged(attempt(reserved, j.wait), reserved, 'waiting', 'context.clock.gameMs')
  unchanged(attempt(reserved, j.lateCancel), reserved, 'committed_leg', 'input.phase')
  unchanged(attempt(reserved, j.miss), reserved, 'departure_missed', 'context.clock.gameMs')
  const missed = attempt(reserved, j.missRelease)
  assert.equal(missed.next.balance, state.funds)
  assert.equal(missed.view.disruption, 'departure_missed')
  assert.equal(missed.view.returnOffer, null)
  assert.equal(missed.view.stop, state.origin)

  const preview = attempt(reserved, j.lock, input, true)
  assert.equal(preview.next, reserved)
  assert.equal(preview.receipt.charged, 7)
  const lock = attempt(reserved, j.lock)
  assert.deepEqual(lock.receipt, preview.receipt)
  assert.equal(lock.view.canCancel, false)
  const restored = copy(lock.next)
  unchanged(attempt(restored, j.lateCancel), restored, 'committed_leg', 'input.phase')
  const moving = attempt(restored, j.move)
  assert.equal(moving.view.waitUntilMs, j.land.gameMs)
  const alternate = attempt(moving.next, j.divert)
  assert.equal(alternate.view.disruption, 'alternate')
  assert.equal(alternate.view.stop, state.routes[0].alternate)
  const released = attempt(alternate.next, j.safeRelease)
  assert.equal(released.view.disruption, 'alternate')
  assert.equal(released.view.returnOffer, null)
  assert.equal(released.next.balance, 5)
  assert.deepEqual(released.receipt.party, state.people)
  assert.deepEqual(released.receipt.cargo, state.cargo)
})

test('live and skipped calendar positions settle once each and preserve the party on return', () => {
  for (const mode of ['explore', 'survival', 'horde']) {
    for (const skip of [true, false]) {
      let saved = {...copy(state), mode}
      const phases = [{...context.clock, id: 'r', clear: true, phase: 'reserved'},
        j.lock, j.move, j.land, j.release, j.onward, j.returnLock, j.returnMove, j.returnLand, j.returnRelease]
      for (const [index, step] of phases.entries()) {
        const base = index < 5 ? input : j.returnInput
        const commit = attempt(saved, skip ? {...step, tick: 0} : step, base)
        assert.equal(commit.ok, true)
        assert.equal(commit.events.length, 1)
        assert.equal(commit.receipt.driver, state.driver)
        assert.deepEqual(commit.receipt.party, state.people)
        assert.deepEqual(commit.receipt.cargo, state.cargo)
        assert.equal(commit.receipt.terms.mode, mode)
        assert.equal(commit.receipt.charged, step.charged ?? 0)
        assert.equal(commit.view.canCancel, step.phase === 'reserved')
        if (index === 4) {
          assert.deepEqual(commit.view.returnOffer, state.routes[1])
          commit.view.returnOffer.fare = 0
          assert.equal(commit.next.routes[1].fare, 5)
        } else assert.equal(commit.view.returnOffer, null)
        saved = copy(commit.next)
      }
      assert.equal(saved.stop, state.origin)
      assert.equal(saved.balance, 0)
      assert.equal(saved.history.length, 10)
      // A delayed confirmation from the first boarding must never repaint
      // the cancelled or completed leg or append another debit.
      const retry = {...copy(context), clock: {...context.clock, mode}}
      const data = issue(saved, input, retry)
      const again = receive(saved, input, retry, wire(saved, retry.command, data))
      assert.equal(again.next, saved)
      assert.deepEqual(again.events, [])
      assert.deepEqual(again.receipt, saved.history[0].receipt)
      assert.equal(Object.hasOwn(again, 'view'), false)
      const old = {...copy(context), clock: {...context.clock, mode}}
      const original = issue({...copy(state), mode}, input, old)
      unchanged(receive(saved, input, old, wire(state, old.command, original)), saved,
        'result_mismatch', 'reply.data')
    }
  }
})

test('no return is offered at or after departure or without the quoted fare', () => {
  for (const [balance, gameMs] of [[11, j.release.gameMs], [12, j.returnLock.gameMs],
    [12, j.returnLock.gameMs + 1]]) {
    let s = {...copy(state), balance, funds: balance}
    for (const step of [{...context.clock, id: 'r', clear: true, phase: 'reserved'}, j.lock, j.move, j.land]) {
      s = attempt(s, step).next
    }
    const release = attempt(s, {...j.release, gameMs})
    assert.equal(release.ok, true)
    assert.equal(release.view.returnOffer, null)
  }
})
