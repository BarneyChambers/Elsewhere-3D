import test from 'node:test'
import assert from 'node:assert/strict'
import fixture from '../src/world-depth/trip/examples.json' with {type: 'json'}
import admission from '../evidence/A/A-TRIP.A03/vector.json' with {type: 'json'}
import publication from '../evidence/A/A-TRIP.A06/vector.json' with {type: 'json'}
import restart from '../evidence/A/A-TRIP.A09/vector.json' with {type: 'json'}
import collision from '../evidence/A/A-TRIP.A12/vector.json' with {type: 'json'}
import {overlapSettleJourney} from '../src/world-depth/trip/owner/overlap.js'
import {commitSettleJourney} from '../src/world-depth/trip/owner/commit.js'
import {resumeSettleJourney} from '../src/world-depth/trip/owner/resume.js'
import {orderSettleJourney} from '../src/world-depth/trip/owner/order.js'
import {eligibleSettleJourney} from '../src/world-depth/trip/owner/eligible.js'

const {state, input, context, expected} = fixture

function packet(snapshot, step, leg = input) {
  const {id, gameMs, tick, clear, phase} = fixture.journey[step]
  const payload = {...leg, phase}
  const command = {...context.command, id, revision: snapshot.revision, payload, target: payload.trip}
  return [payload, {...context, clear, command, clock: {...context.clock, gameMs, tick}}]
}

function offer({seed, priority}) {
  const local = structuredClone(context)
  const world = JSON.parse(state.planKey)
  world[1] = seed
  local.command.world = local.binding.planKey = JSON.stringify(world)
  return {id: input.trip, priority, input: admission.input, context: local}
}

test('A-TRIP.A03 excludes a neighbouring world before comparing priorities or duplicate trip IDs', () => {
  const offers = admission.offers.map(offer)
  const before = structuredClone([state, input, context, offers])
  assert.equal(state.schema, admission.version)
  const selection = eligibleSettleJourney(state, input, context, offers)
  const {eligible, ...receipt} = admission.expected
  assert.deepEqual(selection.eligible, eligible)
  assert.equal(selection.next, state)
  assert.deepEqual(selection.events, [])
  for (const [key, value] of Object.entries(receipt)) assert.equal(selection.receipt[key], value)
  assert.deepEqual(orderSettleJourney(state, input, context, offers), expected)
  assert.deepEqual(orderSettleJourney(state, input, context, [...offers].reverse()), expected)
  const denied = orderSettleJourney(state, input, context, [offers[0]])
  assert.equal(denied.reason, admission.refusal.reason)
  assert.equal(denied.receipt.field, admission.refusal.field)
  assert.equal(denied.next, state)
  assert.deepEqual(denied.events, [])
  for (const field of admission.unchanged) assert.deepEqual(denied.next[field], before[0][field])
  assert.deepEqual([state, input, context, offers], before)
})

test('A-TRIP.A03 never borrows host authority, clearance or a current observation for scoped offers', () => {
  const local = offer(admission.offers[1])
  for (const edit of [
    row => { row.context.authority = 'guest' },
    row => { row.context.clock.mode = 'horde' },
    row => { row.context.epoch++ },
    row => { row.context.command.revision++ },
    row => { row.context.binding.schema++ },
    row => { row.context.clock.tick++ },
    row => { row.context.clock.gameMs++ },
    row => { row.context.clear = false },
    row => { row.context = undefined },
    row => { row.input.party.pop(); row.context.command.payload = row.input },
    row => { row.input.loads = []; row.context.command.payload = row.input },
    row => { row.input.to = 'elsewhere'; row.context.command.payload = row.input },
    row => Object.defineProperty(row.context, 'phase', {get: () => assert.fail('phase getter')})
  ]) {
    const bad = structuredClone(local)
    edit(bad)
    assert.deepEqual(eligibleSettleJourney(state, input, context, [bad, local]).eligible, [1])
  }
  const direct = {id: input.trip, priority: 1, input}
  const other = {id: 'a', priority: 1, input: {...input, trip: 'a'}}
  const order = rows => orderSettleJourney(state, input, context, rows)
  assert.equal(order([direct, other]).reason, 'candidate_not_selected')
  assert.equal(order([direct, local]).reason, 'duplicate_candidate')
  assert.deepEqual(order([{...direct, priority: 2}, other]), expected)
  const retry = orderSettleJourney(expected.next, input, context, null)
  assert.equal(retry.next, expected.next)
  assert.deepEqual(retry.receipt, expected.receipt)
  assert.deepEqual(retry.events, [])
})

test('A-TRIP.A06 interruption on either side of a lock publishes one whole debit and one durable receipt', () => {
  const base = structuredClone(expected.next)
  const request = packet(base, publication.step)
  assert.equal(base.schema, publication.version)
  assert.deepEqual(request[0], publication.input)
  const interrupted = commitSettleJourney(base, ...request)
  assert.deepEqual(base, expected.next)
  for (const [key, value] of Object.entries(publication.before)) assert.equal(base.history.at(-1).receipt[key], value)
  const result = commitSettleJourney(structuredClone(base), ...request)
  assert.deepEqual(result, interrupted)
  assert.equal(result.receipt, result.next.history.at(-1).receipt)
  assert.ok(Object.isFrozen(result.receipt.cargo[0]))
  assert.ok(Object.isFrozen(result.events[0]))
  assert.equal(result.events.length, 1)
  assert.equal(result.events[0].charged, publication.expected.charged)
  for (const [key, value] of Object.entries(publication.expected)) assert.equal(result.receipt[key], value)
  for (const key of publication.unchanged) assert.deepEqual(result.next[key], base[key])
  const saved = JSON.parse(JSON.stringify(result.next))
  const replay = commitSettleJourney(saved, ...request)
  assert.equal(replay.next, saved)
  assert.deepEqual(replay.events, [])
  assert.deepEqual(replay.receipt, result.receipt)
  const refused = commitSettleJourney(saved, ...packet(saved, publication.refusal.step))
  assert.equal(refused.reason, publication.refusal.reason)
  assert.equal(refused.receipt.field, publication.refusal.field)
  assert.equal(refused.next, saved)
  assert.deepEqual(refused.events, [])
  const cancelled = commitSettleJourney(base, ...packet(base, 'cancel'))
  assert.equal(cancelled.next.active, null)
  assert.equal(cancelled.next.balance, base.funds)
})

test('A-TRIP.A09 reload after reservation reproduces lock and movement, then diverts the same party once', () => {
  let manifest = structuredClone(expected.next)
  for (const [index, step] of restart.steps.entries()) {
    const request = packet(manifest, step)
    if (index === 0) assert.deepEqual(request[0], restart.input)
    const original = commitSettleJourney(manifest, ...request)
    const checkpoint = resumeSettleJourney.checkpoint(manifest, ...request)
    assert.equal(checkpoint.schema, restart.version)
    assert.equal(checkpoint.revision, manifest.revision)
    assert.deepEqual(checkpoint.state, manifest)
    assert.notEqual(checkpoint.state, manifest)
    assert.ok(!Object.hasOwn(checkpoint, 'events'))
    const saved = JSON.parse(JSON.stringify(checkpoint))
    const reopened = resumeSettleJourney.restore(saved, manifest, request[1])
    assert.deepEqual(reopened, original)
    for (const [key, value] of Object.entries(restart.expected[index])) assert.equal(reopened.receipt[key], value)
    for (const key of restart.unchanged) assert.deepEqual(reopened.next[key], state[key])
    const retry = resumeSettleJourney.restore(saved, reopened.next, request[1])
    assert.equal(retry.next, reopened.next)
    assert.deepEqual(retry.events, [])
    assert.deepEqual(retry.receipt, original.receipt)
    manifest = reopened.next
  }
})

test('A-TRIP.A09 a corrupted checkpoint or a stale grant cannot replace the live fare or crew', () => {
  const base = expected.next
  const request = packet(base, 'lock')
  const checkpoint = resumeSettleJourney.checkpoint(base, ...request)
  for (const change of [
    row => { row.revision++ },
    row => { row.state.history[0].receipt.cargo[0].serial = 'changed' },
    row => { row.context.command.id = 'other' },
    row => { row.extra = true },
    row => Object.defineProperty(row, 'state', {get: () => assert.fail('state getter')})
  ]) {
    const broken = structuredClone(checkpoint)
    change(broken)
    const denied = resumeSettleJourney.restore(broken, base, request[1])
    assert.equal(denied.reason, restart.refusal.reason)
    assert.equal(denied.receipt.field, restart.refusal.field)
    assert.equal(denied.next, base)
    assert.deepEqual(denied.events, [])
  }
  assert.equal(resumeSettleJourney.restore(checkpoint, base, {...request[1], epoch: 1}).reason, 'wrong_epoch')
})

function contender() {
  const command = {...context.command, id: collision.commandId, payload: collision.input, target: collision.input.trip}
  return structuredClone({state, input: collision.input, context: {...context, command}})
}

test('A-TRIP.A12 competing reservations reread the winning journal and only one hold is visible', () => {
  const left = {state, input, context}
  const right = contender()
  for (const [a, b] of [[left, right], [right, left]]) {
    const {first, second} = overlapSettleJourney.pair(a, b)
    assert.equal(first.receipt.commandId, a.context.command.id)
    assert.equal(first.receipt.held, collision.expected.held)
    assert.equal(first.next.revision, collision.expected.revision)
    assert.equal(first.events.length + second.events.length, collision.expected.events)
    assert.equal(second.reason, collision.refusal.reason)
    assert.equal(second.receipt.field, collision.refusal.field)
    assert.equal(second.next, first.next)
    assert.deepEqual(second.receipt.previous, first.receipt)
    for (const field of collision.unchanged) assert.deepEqual(first.next[field], state[field])
  }
  const duplicate = overlapSettleJourney.pair(left, structuredClone(left))
  assert.equal(duplicate.second.next, duplicate.first.next)
  assert.deepEqual(duplicate.second.receipt, duplicate.first.receipt)
  assert.deepEqual(duplicate.second.events, [])
})

test('A-TRIP.A12 a newer journal cannot be replaced by resolving an older reservation first', () => {
  const stale = contender()
  const [lock, grant] = packet(expected.next, 'lock')
  const live = {state: expected.next, input: lock, context: grant}
  const result = overlapSettleJourney.pair(stale, live)
  assert.equal(result.first.reason, 'stale_revision')
  assert.equal(result.first.next, live.state)
  assert.equal(result.second.next.active.phase, 'locked')
  assert.equal(result.second.next.balance, 5)
  assert.equal(result.second.events.length, 1)
})

test('A-TRIP.A12 independent carriers retain both reservations while a shared pack or payer blocks the second', () => {
  const left = {state, input, context}
  const right = contender()
  Object.assign(right.state, {carrier:'v2', actor:'q', payer:'q', driver:'d2', people:['q'],
    cargo:[{id:'bag2', serial:'S1', kg:4}]})
  Object.assign(right.input, {carrier:'v2', party:['q'], loads:['bag2']})
  Object.assign(right.context, {actor:'q', payer:'q'})
  Object.assign(right.context.command, {actor:'q', payer:'q', payload:right.input})
  const both = overlapSettleJourney.pair(left, right)
  assert.deepEqual(both.first, expected)
  assert.equal(both.second.next.active.trip, right.input.trip)
  assert.deepEqual(both.second.receipt.cargo, right.state.cargo)
  assert.equal(both.second.events.length, 1)
  for (const share of [
    r => { r.state.cargo[0].serial = 'S0' },
    r => { r.state.payer = r.context.payer = r.context.command.payer = state.payer },
    r => { r.state.driver = state.people[1] }
  ]) {
    const conflict = structuredClone(right)
    share(conflict)
    const result = overlapSettleJourney.pair(left, conflict)
    assert.deepEqual(result.first, expected)
    assert.equal(result.second.reason, 'shared_resource')
    assert.equal(result.second.next, conflict.state)
    assert.deepEqual(result.second.events, [])
  }
})
