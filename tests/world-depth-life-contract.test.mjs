import test from 'node:test'
import assert from 'node:assert/strict'
import { chooseRoutine } from '../src/world-depth/life/contract.js'
import { readChooseRoutine } from '../src/world-depth/life/owner/read.js'
import { schemaChooseRoutine } from '../src/world-depth/life/owner/schema.js'
import fixture from '../src/world-depth/life/examples.json' with { type: 'json' }

const copy = value => JSON.parse(JSON.stringify(value))

function exchange(seed) {
  const record = copy(fixture)
  const { state, context, expected } = record
  const [generator] = JSON.parse(state.planKey)
  const world = JSON.stringify([generator, seed, 'world', 1])
  state.planKey = world
  context.binding.planKey = world
  context.clock.planKey = world
  context.command.world = world
  expected.receipt.planKey = world
  expected.events[0].id = JSON.stringify([world, 'routine', context.command.id])
  return record
}

function resolve(record, state, step) {
  const context = copy(record.context)
  const input = copy(step.input || record.input)
  context.command.id = step.id
  context.command.revision = state.revision
  context.command.payload = copy(input)
  context.clock.gameMs = step.gameMs
  context.tier = step.tier
  context.weather = step.weather
  const before = copy({ state, input, context })
  const result = chooseRoutine(state, input, context)
  assert.deepEqual({ state, input, context }, before)
  assert.equal(result.ok, true)
  assert.equal(result.reason, null)
  assert.equal(result.next.revision, state.revision + 1)
  assert.equal(result.next.history.length, result.next.revision)
  assert.deepEqual(result.next.history.slice(0, -1), state.history)
  assert.deepEqual(result.next.history.at(-1).input, input)
  assert.deepEqual(result.next.history.at(-1).receipt, result.receipt)
  assert.deepEqual(result.next.routines, [result.receipt])
  assert.equal(result.events.length, 1)
  assert.deepEqual(result.events[0].subjects, [input.resident, step.position.place])
  assert.equal(result.events[0].id, JSON.stringify([state.planKey, 'routine', step.id]))
  for (const [field, value] of Object.entries(step.position)) {
    assert.deepEqual(result.receipt[field], value, field)
  }
  for (const field of ['resident', 'role', 'occupation', 'home', 'wardrobe', 'socialRole', 'memory']) {
    assert.deepEqual(result.receipt[field], record.expected.receipt[field], field)
  }
  assert.deepEqual(result.receipt.route, input.route)
  assert.deepEqual(result.receipt.shift, input.shift)
  assert.equal(result.receipt.tier, step.tier)
  assert.equal(result.receipt.gameMs, step.gameMs)
  assert.equal(result.receipt.weather, step.weather)
  const retry = chooseRoutine(copy(result.next), input, context)
  assert.deepEqual(retry, { ok: true, next: result.next, events: [], reason: null, receipt: result.receipt })
  return result
}

function refuse(state, input, context, expected) {
  const before = copy({ state, input, context })
  const result = chooseRoutine(state, input, context)
  assert.deepEqual(result, { ...expected, next: before.state })
  assert.deepEqual({ state, input, context }, before)
  assert.deepEqual(chooseRoutine(copy(state), copy(input), copy(context)), result)
}

test('literal producer and consumer exchange survives interruption and duplicate delivery', () => {
  const bytes = JSON.stringify(fixture)
  const { state, input, context, expected, invalid } = JSON.parse(bytes)
  assert.deepEqual(exchange('Mill Beck'), fixture)
  assert.equal(state.revision, 0)
  assert.equal(Object.hasOwn(state, 'lastReceipt'), false)
  assert.deepEqual(invalid.input, { ...input, fallback: input.destination })
  refuse(state, invalid.input, context, invalid.expected)
  const inspection = chooseRoutine(state, input, { ...context, phase: 'inspect' })
  assert.deepEqual(inspection, { ok: true, next: state, events: [], reason: null, receipt: expected.receipt })
  const first = chooseRoutine(state, input, context)
  const next = {
    ...fixture.state,
    revision: expected.revision,
    routines: [expected.receipt],
    history: [{ input: fixture.input, receipt: expected.receipt, journey: expected.journey }]
  }
  assert.deepEqual(first, { ok: expected.ok, next, events: expected.events, reason: expected.reason, receipt: expected.receipt })
  assert.deepEqual({ state, input, context }, { state: fixture.state, input: fixture.input, context: fixture.context })
  const reopened = JSON.parse(bytes)
  const restored = chooseRoutine(reopened.state, reopened.input, reopened.context)
  assert.deepEqual(restored, first)
  const retry = chooseRoutine(copy(restored.next), input, context)
  assert.deepEqual(retry, { ok: true, next, events: [], reason: null, receipt: expected.receipt })
  assert.equal(retry.next.history.length, expected.retryCount)
  assert.equal(JSON.stringify(fixture), bytes)
})

function commute(seed) {
  const record = exchange(seed)
  const { state, input, context, steps } = record
  assert.deepEqual(copy(record), record)
  assert.equal(JSON.parse(state.planKey)[1], seed)
  const far = chooseRoutine(state, input, context)
  assert.deepEqual(far.receipt, record.expected.receipt)
  const near = resolve(record, copy(far.next), steps.near)
  assert.deepEqual(near.receipt, { ...far.receipt, tier: 'near', commandId: steps.near.id, revision: 2 })
  const work = resolve(record, near.next, steps.work)
  const back = resolve(record, copy(work.next), steps.back)
  const home = resolve(record, back.next, steps.home)
  const visit = resolve(record, home.next, steps.visit)
  const old = chooseRoutine(copy(visit.next), input, context)
  assert.deepEqual(old, { ok: true, next: visit.next, events: [], reason: null, receipt: far.receipt })
  return visit.next
}

test('promotion, arrival, return, rest and visiting retain the same world-bound resident in either order', () => {
  const seeds = ['Mill Beck', 'Cové Hill', '0', '00']
  const forward = seeds.map(commute)
  const reverse = [...seeds].reverse().map(commute).reverse()
  assert.deepEqual(reverse, forward)
  assert.equal(new Set(forward.map(state => state.planKey)).size, seeds.length)
  const other = exchange(seeds[1])
  refuse(other.state, other.input, fixture.context, {
    ok: false, events: [], reason: 'wrong_world', receipt: { field: 'context.clock.planKey' }
  })
})

test('closure, absence, unusable sockets and storms reserve only the public refuge', () => {
  const record = copy(fixture)
  const { state, input, context, steps } = record
  const far = chooseRoutine(state, input, context)
  const near = resolve(record, far.next, steps.near)
  for (const field of ['open', 'legal', 'usable', 'absent']) {
    const closed = copy(near.next)
    if (field === 'absent') closed.places = closed.places.filter(p => p.id !== input.destination)
    else closed.places.find(p => p.id === input.destination)[field] = false
    const recovered = resolve(record, closed, steps.closed)
    assert.equal(recovered.next.history.at(-1).journey.available, false)
    const reopened = copy(recovered.next)
    reopened.places = copy(state.places)
    const replay = chooseRoutine(reopened, input, context)
    assert.deepEqual(replay, { ok: true, next: reopened, events: [], reason: null, receipt: far.receipt })
    const back = resolve(record, reopened, steps.back)
    assert.deepEqual(back.next.history[2].receipt, recovered.receipt)
  }
  const storm = resolve(record, near.next, steps.storm)
  assert.equal(storm.next.history.at(-1).journey.available, true)
})

test('dependent, unavailable refuge and exhausted detail budget cannot publish a routine', () => {
  const { state, input, context } = copy(fixture)
  const dependent = copy(state)
  dependent.residents[0].dependent = true
  refuse(dependent, input, context, {
    ok: false, events: [], reason: 'incompatible_role', receipt: { field: 'input.purpose' }
  })
  const blocked = copy(state)
  blocked.places.find(p => p.id === input.destination).open = false
  blocked.places.find(p => p.id === input.fallback).usable = false
  refuse(blocked, input, context, {
    ok: false, events: [], reason: 'unavailable', receipt: { field: 'input.fallback' }
  })
  for (const tier of ['near', 'far']) {
    const full = copy(state)
    full.budget[tier] = 0
    refuse(full, input, { ...context, tier }, {
      ok: false, events: [], reason: 'tier_full', receipt: { field: 'context.tier' }
    })
  }
})

test('routine schema requires each journey field before spending a detail slot', () => {
  for (const seed of ['0', '00']) {
    const { state, input, context } = exchange(seed)
    const before = copy({ state, input, context })
    const valid = schemaChooseRoutine(state, input, context)
    assert.equal(valid.ok, true)
    assert.deepEqual(valid, chooseRoutine(state, input, context))
    for (const field of ['resident', 'home', 'shift', 'purpose', 'destination', 'route', 'fallback']) {
      const partial = copy(input)
      delete partial[field]
      const request = copy(context)
      request.command.payload = copy(partial)
      const expected = copy({ partial, request })
      for (let retry = 0; retry < 2; retry++) {
        const refused = schemaChooseRoutine(state, partial, request)
        assert.equal(refused.next, state)
        assert.deepEqual(refused, {
          ok: false, next: state, events: [], reason: 'missing_field', receipt: { field: 'input.' + field }
        })
        assert.deepEqual({ partial, request }, expected)
      }
    }
    assert.deepEqual({ state, input, context }, before)
    assert.deepEqual(schemaChooseRoutine(state, input, context), valid)
  }
})

test('a closed workplace releases its occupied socket when the resident moves to shelter', () => {
  for (const seed of ['0', '00']) {
    const record = exchange(seed)
    const { state, input, context, steps } = record
    const far = chooseRoutine(state, input, context)
    const near = resolve(record, far.next, steps.near)
    const work = resolve(record, near.next, steps.work)
    const closed = copy(work.next)
    closed.places.find(place => place.id === input.destination).open = false
    const seen = copy(context)
    seen.command.id = steps.closed.id
    seen.command.revision = closed.revision
    seen.clock.gameMs = steps.work.gameMs + 100
    seen.weather = steps.closed.weather
    seen.tier = steps.closed.tier
    const before = copy({ closed, input, seen })
    const read = () => readChooseRoutine(closed, input, seen)
    const selected = read()
    assert.equal(selected.ok, true)
    assert.equal(selected.record.activity, 'recover')
    assert.equal(selected.record.place, input.fallback)
    assert.equal(selected.record.resident, work.receipt.resident)
    assert.equal(selected.record.home, work.receipt.home)
    assert.deepEqual(selected.events, [])
    const changed = read()
    changed.record.route.pop()
    changed.record.shift.start = 0
    assert.deepEqual(read(), selected)
    assert.deepEqual({ closed, input, seen }, before)
    const delivered = chooseRoutine(closed, input, seen)
    assert.equal(delivered.ok, true)
    assert.deepEqual(delivered.next.routines, [delivered.receipt])
    assert.notEqual(delivered.receipt.door, work.receipt.door)
    assert.notEqual(delivered.receipt.socket, work.receipt.socket)
    assert.deepEqual(readChooseRoutine(copy(delivered.next), input, seen), selected)
    assert.deepEqual(chooseRoutine(copy(delivered.next), input, seen).events, [])
  }
})
