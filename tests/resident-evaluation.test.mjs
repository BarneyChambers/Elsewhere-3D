import test from 'node:test'
import {eligibleChooseRoutine as choose} from '../src/world-depth/life/owner/eligible.js'
import assert from 'node:assert/strict'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {evaluateChooseRoutine as evaluate} from '../src/world-depth/life/owner/evaluate.js'
import {schemaChooseRoutine} from '../src/world-depth/life/owner/schema.js'
import example from '../src/world-depth/life/examples.json' with {type: 'json'}

function admitted(seed) {
  const {state, input, context} = structuredClone(example)
  const planKey = JSON.stringify([GENERATOR_ID, seed, 'world', 1])
  const mode = 'explore', generation = 7
  Object.assign(state, {planKey, mode, generation})
  Object.assign(context, {mode, generation})
  Object.assign(context.binding, {planKey, generation})
  Object.assign(context.clock, {planKey, mode, policy: 'exploration'})
  context.command.world = planKey
  return {state, input, context}
}

function unchanged({state, input, context}, reason, field) {
  const saved = JSON.stringify({state, input, context})
  const result = evaluate(state, input, context)
  assert.deepEqual(result, {ok: false, reason, receipt: {field}, next: state, events: []})
  assert.equal(result.next, state)
  assert.equal(JSON.stringify({state, input, context}), saved)
}

test('a departure interrupted before publication replays once in the admitted world', () => {
  const departures = new Map()
  for (const seed of ['0', '00', '00', '0']) {
    const {state, input, context} = admitted(seed)
    const initial = JSON.stringify({state, input, context})
    const preview = evaluate(state, input, {...context, phase: 'inspect'})
    assert.equal(preview.ok, true)
    assert.equal(preview.next, state)
    assert.deepEqual(preview.events, [])
    const decision = evaluate(state, input, context)
    assert.equal(decision.ok, true, decision.reason)
    assert.deepEqual(decision, schemaChooseRoutine(state, input, context))
    assert.equal(decision.events.length, 1)
    assert.equal(decision.next.revision, state.revision + 1)
    assert.equal(JSON.stringify({state, input, context}), initial)
    assert.notEqual(decision.next.places[0], state.places[0])
    assert.ok(Object.isFrozen(decision.next.places[0]))
    assert.ok(!Object.isFrozen(state.places[0]))
    const cold = JSON.parse(initial)
    assert.deepEqual(evaluate(cold.state, cold.input, cold.context), decision)
    const restored = JSON.parse(JSON.stringify(decision.next))
    const retry = evaluate(restored, cold.input, cold.context)
    assert.equal(retry.next, restored)
    assert.deepEqual(retry.events, [])
    assert.deepEqual(retry.receipt, decision.receipt)
    unchanged({state: restored, input, context: {...context, weather: 'storm'}},
      'id_conflict', 'context.command.id')
    if (departures.has(seed)) assert.deepEqual(decision, departures.get(seed))
    departures.set(seed, decision)
  }
  assert.notEqual(departures.get('0').events[0].id, departures.get('00').events[0].id)
})

test('stale generations, retained time and guest authority cannot move a resident', () => {
  for (const seed of ['0', '00']) {
    const a = admitted(seed)
    const {context} = a
    unchanged({...a, context: {...context, generation: 6}}, 'stale_generation', 'context.generation')
    unchanged({...a, context: {...context, binding: {...context.binding, generation: 8}}},
      'stale_generation', 'context.binding.generation')
    unchanged({...a, context: {...context, authority: 'guest'}}, 'guest', 'context.authority')
    unchanged({...a, context: {...context, clock: {...context.clock, policy: 'retained'}}},
      'wrong_mode', 'context.clock.policy')
    const next = {...a.state, planKey: JSON.stringify(['foreign', seed, 'world', 1])}
    unchanged({...a, state: next}, 'wrong_world', 'state.planKey')
  }
})

test('a resident snapshot never executes resident data accessors', () => {
  const {state, input, context} = admitted('0')
  let reads = 0
  Object.defineProperty(state.residents[0], 'memory', {enumerable: true, get() { reads++; return [] }})
  const result = evaluate(state, input, context)
  assert.equal(reads, 0)
  assert.equal(result.next, state)
  assert.equal(result.reason, 'invalid_state')
  assert.deepEqual(result.events, [])
})

test('only a current host binding can place a resident, even after a duplicated route reply', () => {
  for (const seed of ['0', '00']) {
    const {state, input, context} = admitted(seed)
    const wrong = admitted(seed === '0' ? '00' : '0').context.binding
    const stale = {...context.binding, generation: context.generation - 1}
    const blocked = [wrong, stale, {...context.binding, player: true}]
    const noMatch = choose(state, input, {...context, binding: blocked})
    assert.equal(noMatch.reason, 'no_eligible_binding')
    assert.equal(noMatch.next, state)
    assert.deepEqual(noMatch.events, [])
    assert.equal(choose(state, input, {...context, authority: 'guest'}).reason, 'guest')
    const options = {...context, binding: [...blocked, context.binding]}
    const snapshot = JSON.stringify({state, input, options})
    const admittedWalk = choose(state, input, options)
    assert.equal(admittedWalk.ok, true, admittedWalk.reason)
    assert.deepEqual(admittedWalk, schemaChooseRoutine(state, input, context))
    assert.equal(JSON.stringify({state, input, options}), snapshot)
    const loaded = JSON.parse(JSON.stringify(admittedWalk.next))
    const repeated = choose(loaded, input, options)
    assert.equal(repeated.next, loaded)
    assert.deepEqual(repeated.events, [])
    assert.deepEqual(repeated.receipt, admittedWalk.receipt)
  }
})
