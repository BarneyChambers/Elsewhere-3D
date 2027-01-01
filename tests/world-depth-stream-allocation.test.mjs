import test from 'node:test'
import assert from 'node:assert/strict'
import {setResidency} from '../src/world-depth/stream/contract.js'
import {allocationSetResidency} from '../src/world-depth/stream/owner/allocation.js'
import {liveExample} from './survey-replay.mjs'
import archived from '../evidence/A/A-STREAM.A11/vector.json' with {type:'json'}

const vector=liveExample(archived)

test('A-STREAM.A11 releases one immutable preview after each read scope', () => {
  const {state, input, context, expected, late} = structuredClone(vector)
  const scope = allocationSetResidency.createScope()
  let old
  for (let i = 0; i < 2; i++) {
    const lease = scope.acquire()
    assert.equal(scope.acquire(), null)
    if (old) {
      assert.equal(old.release(), false)
      assert.equal(old.read(state, input, context), null)
    }
    const opened = lease.read(state, input, context)
    assert.deepEqual(opened.limits.delta, expected.delta)
    assert.deepEqual(opened.events, [])
    assert.deepEqual(opened, allocationSetResidency(state, input, context))
    assert.equal(lease.read(state, input, context).record, opened.record)
    assert.equal(Object.isFrozen(input.consumers), false)
    assert.throws(() => opened.record.input.consumers.pop(), TypeError)
    const accepted = setResidency(state, input, context).next
    const retain = {pair: context.pair, seed: context.seed, id:'stay', payer:'host',
      target: input.sector, expectedRevision:1, phase:'retain'}
    const current = lease.read(accepted, input, retain)
    assert.equal(current.record.input, opened.record.input)
    assert.equal(current.record.active.collision, 'local')
    const bytes = Buffer.byteLength(JSON.stringify(current.record))
    assert.deepEqual(scope.ledger(), {handles:1, records:1, bytes})
    const before = structuredClone(accepted)
    const refusal = lease.read(accepted, {...input, epoch:late.epoch},
      {...context, id:late.id, handle:late.handle, expectedRevision:late.expectedRevision})
    assert.equal(refusal.reason, late.reason)
    assert.deepEqual(refusal.receipt.discard, late.discard)
    assert.equal(refusal.receipt.field, late.field)
    assert.equal(refusal.next, accepted)
    for (const field of vector.unchanged) assert.deepEqual(accepted[field], before[field])
    assert.deepEqual(scope.ledger(), {handles:1, records:1, bytes})
    const remaining = lease.read(accepted, {...input, consumers:['east']}, retain)
    assert.equal(remaining.record.active, current.record.active)
    assert.equal(remaining.record.visit, current.record.visit)
    assert.equal(remaining.record.input.bounds, current.record.input.bounds)
    assert.equal(remaining.record.proposedVisit.retainedObjects, 1)
    assert.equal(lease.release(), true)
    assert.equal(lease.release(), false)
    assert.deepEqual(scope.ledger(), expected.afterRelease)
    old = lease
  }
})

test('A-STREAM.A11 visit deltas agree with committed occupancy until the final release', () => {
  const {state, input, context, expected} = vector
  const effects = []
  let saved = state
  function step(phase, consumers, extra = {}) {
    const command = {pair:context.pair, seed:context.seed, target:input.sector, payer:'host',
      expectedRevision:saved.revision, phase, id:'step-' + saved.revision, ...extra}
    const request = {...input, consumers}
    const preview = allocationSetResidency(saved, request, command)
    const result = setResidency(saved, request, command)
    assert.equal(result.ok, true, result.reason)
    assert.deepEqual(preview.record.proposedVisit, result.next.stream.visit)
    assert.deepEqual(preview.events, [])
    effects.push(...result.events.map(e => [e.type, e.handle]))
    saved = result.next
    return preview.limits.delta
  }
  assert.deepEqual(step('ready', input.consumers, context), expected.delta)
  assert.equal(step('retain', ['east']).retainedObjects, 0)
  assert.equal(step('retain', [], {interactions:['door']}).cacheBytes, 0)
  assert.equal(step('retain', [], {approaches:['west']}).retainedObjects, 0)
  assert.equal(saved.stream.active.collision, 'local')
  const released = step('release', [])
  assert.equal(released.retainedObjects, -1)
  assert.equal(released.cacheBytes, -input.bytes)
  assert.deepEqual(effects, expected.effects)
  assert.equal(saved.stream.active, null)
})
