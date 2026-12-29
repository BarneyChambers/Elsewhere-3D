import test from 'node:test'
import assert from 'node:assert/strict'
import {settleJourney} from '../src/world-depth/trip/contract.js'
import fixture from '../src/world-depth/trip/examples.json' with {type: 'json'}
import {boardingConnections} from '../Elsewhere/src/boarding.js'
import {hash, roll} from '../Elsewhere/src/math.js'

const copy = value => JSON.parse(JSON.stringify(value))
const bytes = JSON.stringify(fixture)
const generator = JSON.parse(fixture.state.planKey)[0]
const journey = fixture.journey

function call(state, input, context) {
  const saved = JSON.stringify([state, input, context])
  const result = settleJourney(state, input, context)
  assert.equal(JSON.stringify([state, input, context]), saved)
  assert.deepEqual(copy(result), result)
  return result
}

function denied(state, input, context, reason, field, previous = state.history.at(-1)?.receipt ?? null) {
  const result = call(state, input, context)
  assert.deepEqual(result, {ok: false, next: state, events: [], reason, receipt: {field, previous}})
  assert.deepEqual(call(copy(state), copy(input), copy(context)), result)
  return result
}

function reservation() {
  const {state, input, context, expected} = JSON.parse(bytes)
  const result = call(state, input, context)
  assert.deepEqual(result, expected)
  return result
}

function command(state, step, base = fixture.input) {
  const input = {...copy(base), phase: step.phase}
  const context = copy(fixture.context)
  context.binding.planKey = state.planKey
  context.clock = {mode: state.mode, gameMs: step.gameMs, tick: step.tick, pending: null}
  context.clear = step.clear
  context.command = {...context.command, id: step.id, world: state.planKey,
    target: input.trip, revision: state.revision, payload: copy(input)}
  return [input, context]
}

function retry(state, input, context, receipt) {
  const result = call(copy(state), copy(input), copy(context))
  assert.deepEqual(result, {ok: true, next: state, events: [], reason: null, receipt})
  return result
}

function advance(state, step, base = fixture.input) {
  const [input, context] = command(state, step, base)
  const result = call(state, input, context)
  assert.equal(result.ok, true, result.reason ?? step.phase)
  const {next, receipt, events} = result
  const route = state.routes.find(r => r.from === input.from && r.to === input.to)
  const terms = {planKey: state.planKey, mode: state.mode, role: state.role,
    target: state.target, owner: state.owner, epoch: state.epoch, ...route}
  const expected = {commandId: step.id, revision: state.revision + 1, trip: input.trip,
    hold: input.hold, carrier: state.carrier, driver: state.driver, party: state.people,
    cargo: state.cargo, phase: step.phase, stop: step.stop, frame: step.frame,
    payer: state.payer, charged: step.charged, held: step.held, balance: step.balance,
    gameMs: step.gameMs, tick: step.tick, terms}
  const event = {id: JSON.stringify([state.planKey, 'trip', input.trip, step.phase]),
    cause: step.id, owner: state.owner, kind: step.phase, trip: input.trip,
    carrier: state.carrier, revision: expected.revision, stop: step.stop, charged: step.charged}
  if (step.outcome) {
    expected.outcome = step.outcome
    event.outcome = step.outcome
  }
  assert.deepEqual(receipt, expected)
  assert.deepEqual(events, [event])
  assert.equal(result.reason, null)
  const active = step.active === null ? null : {...route, trip: input.trip,
    hold: input.hold, phase: step.active, held: step.held}
  const row = {id: step.id, input, gameMs: step.gameMs, tick: step.tick,
    clear: step.clear, receipt: expected}
  assert.deepEqual(next, {...state, active, revision: expected.revision, stop: step.stop,
    balance: step.balance, history: [...state.history, row], termsFrom: state.termsFrom ?? state.revision})
  retry(next, input, context, expected)
  return result
}

function keyed(seed) {
  const {state, input, context} = JSON.parse(bytes)
  const key = JSON.stringify([generator, seed, 'world', 1])
  state.planKey = key
  context.binding.planKey = key
  context.command.world = key
  return [state, input, context]
}

function unitsOf(seed) {
  return Array.from({length: seed.length}, (_, i) => seed.charCodeAt(i))
}

// Exercise the pinned atlas producer with a private copy of the same gate.
// The transfer head is the stop identity consumed by the trip manifest.
function boarding(data) {
  const {site, aviation} = copy(data)
  const count = site.features.length
  boardingConnections(site, aviation)
  assert.equal(site.features.length, count + 2)
  const [path, head] = site.features.slice(count)
  const terminal = aviation.terminals[0]
  assert.equal(head.id, path.headId)
  assert.equal(path.id, head.boardingId)
  assert.equal(head.tags['boarding:point'], 'yes')
  assert.deepEqual(head.p[0], path.p.at(-1))
  assert.equal(site.features[1].boardingId, path.id)
  assert.equal(site.features[2].boardingId, path.id)
  return {boardingId: path.id, headId: head.id, standId: path.standId,
    gateId: path.gateId, terminalId: path.terminalId, boardingPath: path.boardingPath,
    path: path.p, bridges: terminal.bridges, transfers: terminal.transfers}
}

test('pinned boarding transfer supplies the frozen exchange and its single-field refusal', () => {
  const connection = boarding(fixture.boarding)
  assert.deepEqual(connection, fixture.boarding.expected)
  assert.equal(connection.headId, fixture.input.from)
  assert.equal(connection.headId, fixture.context.binding.entity)
  const {state, input, context, expected, negative} = JSON.parse(bytes)
  assert.deepEqual(negative.state, state)
  assert.deepEqual(negative.input, input)
  assert.deepEqual(negative.context, {...context, clear: false})
  const result = reservation()
  assert.equal(Object.hasOwn(state, 'termsFrom'), false)
  assert.equal(result.next.termsFrom, 0)
  assert.equal(result.next.history.length, journey.retryReceiptCount)
  assert.equal(result.next.balance, state.funds)
  assert.equal(result.receipt.held, state.routes[0].fare)
  assert.equal(Object.hasOwn(result.receipt, 'outcome'), false)
  assert.deepEqual(unitsOf(JSON.parse(result.next.planKey)[1]), fixture.seedUnits)
  assert.equal(JSON.parse(result.next.planKey)[1], fixture.seed)
  const preview = call(state, input, {...context, phase: 'inspect'})
  assert.deepEqual(preview, {...expected, next: state, events: []})
  const duplicate = retry(result.next, input, context, expected.receipt)
  assert.equal(duplicate.next.history.length, journey.retryReceiptCount)
  const refusal = denied(negative.state, negative.input, negative.context,
    negative.expected.reason, negative.expected.receipt.field)
  assert.deepEqual(refusal, negative.expected)
  assert.deepEqual(call(refusal.next, input, context), expected)
  assert.equal(JSON.stringify(fixture), bytes)
})

test('refuse incomplete manifests, unavailable seats, overweight cargo and unfunded holds atomically', () => {
  const {state, input, context} = JSON.parse(bytes)
  const cases = [
    [{seats: 1}, 'seat_capacity', 'input.party'],
    [{capacity: 6}, 'load_capacity', 'input.loads'],
    [{funds: 6, balance: 6}, 'insufficient_fare', 'input.hold'],
    [{capacity: -1}, 'invalid_counter', 'state.capacity'],
    [{seats: 9007199254740992}, 'invalid_counter', 'state.seats'],
    [{cargo: [{...state.cargo[0], kg: 0}]}, 'invalid_load', 'state.cargo'],
    [{driver: 'child'}, 'duplicate_entity', 'state'],
    [{routes: [{...state.routes[0], fare: 0.5}]}, 'invalid_route', 'state.routes']
  ]
  for (const [patch, reason, field] of cases) {
    denied({...state, ...patch}, input, context, reason, field)
  }
  for (const [patch, reason, field] of [
    [{party: ['p']}, 'party_conflict', 'input.party'],
    [{party: ['p', 'p']}, 'duplicate_entity', 'input.party[1]'],
    [{loads: []}, 'load_conflict', 'input.loads'],
    [{loads: ['child']}, 'duplicate_entity', 'input.loads[0]'],
    [{carrier: 'other'}, 'wrong_carrier', 'input.carrier'],
    [{to: 'unserved'}, 'unknown_route', 'input.to']
  ]) {
    const changed = {...input, ...patch}
    const bound = {...context, command: {...context.command, payload: copy(changed)}}
    denied(state, changed, bound, reason, field)
  }
  const missing = copy(input)
  delete missing.hold
  denied(state, missing, context, 'missing_field', 'input.hold')
  denied(state, input, {...context, clock: {...context.clock, pending: 0}},
    'pending_clock', 'context.clock.pending')
  denied(state, input, {...context, payer: 'child'}, 'wrong_payer', 'context.payer')
  denied(state, input, {...context, command: {...context.command, actor: 'child'}},
    'wrong_actor', 'context.command.actor')
  denied(state, {...input, hold: 'changed'}, context, 'payload_mismatch', 'context.command.payload')
  assert.deepEqual(reservation().next.people, state.people)
})

test('waiting and cancellation release the unspent hold only before the lock boundary', () => {
  const reserved = reservation().next
  denied(reserved, ...command(reserved, journey.wait), 'waiting', 'context.clock.gameMs')
  const cancelled = advance(copy(reserved), journey.cancel)
  assert.equal(cancelled.next.stop, reserved.origin)
  assert.equal(cancelled.next.active, null)
  assert.equal(cancelled.next.balance, reserved.funds)
  const reused = command(cancelled.next, {...journey.cancel, phase: 'reserved', id: 'again'})
  denied(cancelled.next, ...reused, 'trip_used', 'input.trip')
  denied(reserved, ...command(reserved, journey.lateCancel), 'committed_leg', 'input.phase')
  denied(reserved, ...command(reserved, journey.miss), 'departure_missed', 'context.clock.gameMs')
  const missed = advance(copy(reserved), journey.missRelease)
  assert.equal(missed.receipt.outcome, 'departure_missed')
  assert.equal(missed.next.balance, reserved.funds)
  const noLanding = {...journey.lock, clear: false}
  denied(reserved, ...command(reserved, noLanding), 'landing_unavailable', 'context.clear')
  const atLock = {...fixture.context, clock: {...fixture.context.clock,
    gameMs: journey.lock.gameMs, tick: journey.lock.tick}}
  denied(fixture.state, fixture.input, atLock, 'departure_missed', 'context.clock.gameMs')
  assert.equal(advance(reserved, journey.lock).receipt.charged, 7)
})

function ride(interrupted, diverted) {
  const reserved = reservation().next
  const lockArgs = command(reserved, journey.lock)
  const checkpoint = JSON.stringify([reserved, ...lockArgs])
  const lock = advance(reserved, journey.lock)
  const locked = interrupted ? call(...JSON.parse(checkpoint)) : lock
  assert.deepEqual(locked, lock)
  const saved = JSON.stringify(locked.next)
  const state = interrupted ? JSON.parse(saved) : locked.next
  retry(state, ...lockArgs, lock.receipt)
  denied(state, ...command(state, journey.lateCancel), 'committed_leg', 'input.phase')
  const moving = advance(state, journey.move)
  const resume = interrupted ? copy(moving.next) : moving.next
  const early = {...journey.land, gameMs: journey.move.gameMs, tick: journey.move.tick}
  denied(resume, ...command(resume, early), 'waiting', 'context.clock.gameMs')
  const landed = advance(resume, diverted ? journey.divert : journey.land)
  const released = advance(copy(landed.next), diverted ? journey.safeRelease : journey.release)
  const rows = released.next.history
  assert.deepEqual(rows.map(row => row.input.phase), journey.phases)
  assert.equal(rows.length, journey.receiptCount)
  assert.equal(rows.filter(row => row.receipt.charged > 0).length, journey.chargedCount)
  assert.equal(rows.reduce((sum, row) => sum + row.receipt.charged, 0), 7)
  assert.equal(rows.filter(row => row.receipt.phase === 'landed').length, 1)
  assert.equal(released.next.active, null)
  assert.deepEqual(released.next.people, ['p', 'child'])
  assert.deepEqual(released.next.cargo, fixture.state.cargo)
  assert.equal(released.next.driver, fixture.state.driver)
  assert.equal(released.next.carrier, fixture.state.carrier)
  assert.equal(released.next.stop, diverted ? 'c' : 'b')
  retry(released.next, ...lockArgs, lock.receipt)
  retry(released.next, fixture.input, fixture.context, fixture.expected.receipt)
  assert.equal(JSON.stringify(locked.next), saved)
  return released
}

test('interrupted boarding resumes the same itinerary through primary or reserved alternate', () => {
  for (const diverted of [false, true]) {
    assert.deepEqual(ride(true, diverted), ride(false, diverted))
  }
  const released = ride(true, false)
  let state = copy(released.next)
  for (const step of [journey.onward, journey.returnLock, journey.returnMove,
    journey.returnLand, journey.returnRelease]) {
    state = advance(state, step, journey.returnInput).next
  }
  assert.equal(state.balance, 0)
  assert.equal(state.stop, fixture.state.origin)
  assert.equal(state.active, null)
  assert.deepEqual(state.cargo, fixture.state.cargo)
  assert.deepEqual(state.people, fixture.state.people)
  assert.deepEqual(state.history.slice(0, journey.receiptCount), released.next.history)
  retry(state, fixture.input, fixture.context, fixture.expected.receipt)
})

test('lost lock reply, changed intent, stale revision and edited terms never charge twice', () => {
  const reserved = reservation().next
  const args = command(reserved, journey.lock)
  const locked = advance(reserved, journey.lock)
  const saved = JSON.stringify(locked.next)
  const state = JSON.parse(saved)
  const [changed, context] = copy(args)
  changed.hold = journey.changedHold
  context.command.payload = copy(changed)
  denied(state, changed, context, 'id_conflict', 'context.command.id')
  const [move, stale] = command(state, journey.move)
  stale.command.revision = reserved.revision
  denied(state, move, stale, 'stale_revision', 'context.command.revision')
  for (const patch of [{fare: 6}, {alternate: 'other'}, {arrivalMs: 28800600}]) {
    const edited = JSON.parse(saved)
    Object.assign(edited.routes[0], patch)
    denied(edited, ...args, 'invalid_history', 'state.history[0]', null)
  }
  const tampered = JSON.parse(saved)
  tampered.history[1].receipt.charged = 0
  denied(tampered, ...args, 'invalid_history', 'state.history[1]', null)
  const other = keyed('Other quay')[0].planKey
  const wrong = copy(args[1])
  wrong.command.world = other
  denied(state, args[0], wrong, 'wrong_world', 'context.command.world')
  const wrongBinding = copy(args[1])
  wrongBinding.binding.planKey = other
  denied(state, args[0], wrongBinding, 'wrong_role', 'context.binding')
  const published = copy(locked.next)
  locked.receipt.cargo[0].serial = 'edited'
  locked.receipt.party.pop()
  args[0].party.pop()
  assert.deepEqual(locked.next, published)
  assert.equal(JSON.stringify(state), saved)
  const original = command(reserved, journey.lock)
  retry(state, ...original, published.history[1].receipt)
  assert.equal(advance(state, journey.move).next.balance, 5)
})

test('an unpinned version-one reservation keeps its original receipt when the next row pins terms', () => {
  const historical = copy(fixture.expected.next)
  delete historical.termsFrom
  delete historical.history[0].receipt.terms
  const old = copy(historical.history[0])
  retry(historical, fixture.input, fixture.context, old.receipt)
  const locked = advance(historical, journey.lock)
  assert.equal(locked.next.termsFrom, 1)
  assert.deepEqual(locked.next.history[0], old)
  assert.equal(Object.hasOwn(locked.next.history[0].receipt, 'terms'), false)
  retry(copy(locked.next), fixture.input, fixture.context, old.receipt)
  const moving = advance(copy(locked.next), journey.move)
  assert.deepEqual(moving.next.history[0], old)
})

test('exact UTF-16 identities survive the exchange and invalid boundaries retain the source', () => {
  const keys = []
  for (const {units, valid} of fixture.seedCases) {
    const seed = String.fromCharCode(...units)
    const [state, input, context] = keyed(seed)
    assert.deepEqual(unitsOf(JSON.parse(copy(state).planKey)[1]), units)
    if (!valid) {
      denied(state, input, context, 'wrong_world', 'state.planKey')
      continue
    }
    const result = call(state, input, context)
    assert.equal(result.ok, true)
    assert.deepEqual(unitsOf(JSON.parse(result.receipt.terms.planKey)[1]), units)
    assert.equal(keys.includes(result.next.planKey), false)
    keys.push(result.next.planKey)
    retry(result.next, input, context, result.receipt)
  }
  assert.equal(fixture.seedCases[6].units.length, 80)
  assert.equal(fixture.seedCases[7].units.length, 81)
})

// Vary the local test frontage and quote using atlas primitives. This checks
// the producer boundary only. Full World generation belongs to integration.
function transferCase(seed) {
  const data = copy(fixture.boarding)
  const value = hash(seed)
  const shift = 10 + Math.floor(roll(value, 3) * 10000)
  for (const feature of data.site.features) {
    feature.p = feature.p.map(([x, y]) => [x, y + shift])
  }
  const connection = boarding(data)
  const [state, input, context] = keyed(seed)
  const fare = 1 + Math.floor(roll(value, 4) * 10)
  state.routes[0].fare = fare
  assert.equal(connection.headId, state.origin)
  assert.equal(connection.path[0][1], shift)
  const reserved = call(state, input, context)
  assert.equal(reserved.ok, true)
  const lock = {...journey.lock, charged: fare, balance: state.funds - fare}
  const locked = advance(copy(reserved.next), lock)
  let current = copy(locked.next)
  for (const step of [journey.move, journey.land, journey.release]) {
    current = advance(current, {...step, balance: state.funds - fare}).next
  }
  assert.equal(current.stop, 'b')
  assert.equal(current.active, null)
  assert.deepEqual(current.cargo, state.cargo)
  return {connection, current}
}

test('independent atlas transfer layouts and trip journals survive reversed fixture construction', () => {
  const seeds = ['Copper inlet', 'Linden crossing']
  const forward = seeds.map(transferCase)
  const reverse = [...seeds].reverse().map(transferCase).reverse()
  assert.deepEqual(reverse, forward)
  assert.notEqual(forward[0].current.planKey, forward[1].current.planKey)
  assert.notDeepEqual(forward[0].connection.path, forward[1].connection.path)
  assert.equal(JSON.stringify(fixture), bytes)
})
