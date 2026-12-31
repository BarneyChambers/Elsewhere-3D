import test from 'node:test'
import assert from 'node:assert/strict'
import {setResidency} from '../src/world-depth/stream/owner/index.js'
import {bindSetResidency} from '../src/world-depth/stream/client/bind.js'
import {presentSetResidency} from '../src/world-depth/stream/client/present.js'
import {unavailableSetResidency} from '../src/world-depth/stream/client/unavailable.js'
import recovery from '../evidence/A/A-STREAM.B05/vector.json' with {type:'json'}
import vector from '../evidence/A/A-STREAM.B02/vector.json' with {type:'json'}

function send(state, input, context) {
  const data = setResidency(state, input, context)
  const reply = {id:state.revision, generation:input.epoch, role:null,
    schema:1, planKey:state.planKey, data:structuredClone(data)}
  return {...context, role:null, requestId:reply.id, generation:reply.generation, reply}
}

test('A-STREAM.B02 keeps live collision on loss and binds the replacement before disposal', () => {
  let {state, input} = vector
  let original
  for (const [index, step] of vector.steps.entries()) {
    const request = {...input, ...step.change}
    const context = {...vector.context, ...step.request, id:'step-' + index, expectedRevision:state.revision}
    const envelope = send(state, request, context)
    original ??= {input:request, context}
    const saved = structuredClone(state)
    const result = presentSetResidency(state, request, envelope)
    if (step.reason) {
      assert.equal(result.reason, step.reason)
      assert.equal(result.presentation, undefined)
      assert.deepEqual(result.events, [])
      assert.deepEqual(result.receipt.discard, step.discard)
      assert.equal(result.next, state)
      for (const name of vector.unchanged) assert.deepEqual(state[name], saved[name])
      continue
    }
    const p = result.presentation
    assert.equal(result.ok, true, result.reason)
    assert.deepEqual([p.view,p.collision,p.control,p.resources,p.cacheBytes,result.events.map(e => e.type)],step.expected)
    if (p.status === 'pending') assert.deepEqual(p.bundle.bounds, vector.input.bounds)
    if (p.bundle) {
      p.bundle.bounds[0]--
      assert.deepEqual(result.next.stream.active.bounds, envelope.reply.data.next.stream.active.bounds)
    }
    state = result.next
    input = request
  }
  const retry = bindSetResidency(state, original.input, send(state, original.input, original.context))
  assert.equal(retry.receipt.status, 'resident')
  assert.equal(retry.bindings.collision, null)
  assert.equal(retry.bindings.control, false)
  assert.deepEqual(retry.events, [])
})

test('A-STREAM.B02 refuses a changed peer control decision and enforces host grants', () => {
  const {state, input} = vector
  const context = {...vector.context, ...vector.steps[0].request, id:'open', expectedRevision:0}
  const envelope = send(state, input, context)
  envelope.reply.data.next.stream.control = false
  assert.equal(bindSetResidency(state, input, envelope).reason, 'result_mismatch')
  const restricted = {...state, streamAccess:{pair:context.pair, mode:'explore', grants:[]}}
  const result = bindSetResidency(restricted, input, send(state, input, context))
  assert.equal(result.reason, 'permission_denied')
  assert.equal(result.bindings, undefined)
  assert.deepEqual(result.receipt.discard, ['local'])
  assert.equal(result.next, restricted)
})

test('A-STREAM.B05 clears a refused departure and keeps the other observer on retry', () => {
  const open = {...vector.context, ...vector.steps[0].request, id:'open', expectedRevision:0}
  const state = setResidency(vector.state, vector.input, open).next
  const before = structuredClone(state)
  const input = {...vector.input, ...recovery.input}
  const context = {...vector.context, ...recovery.context}
  const failed = unavailableSetResidency(state, input, send(state, input, context))
  assert.equal(failed.reason, recovery.expected.reason)
  assert.equal(failed.receipt.field, recovery.expected.field)
  assert.deepEqual(failed.view, recovery.expected.view)
  assert.equal(failed.next, state)
  assert.deepEqual(failed.events, [])
  for (const field of recovery.unchanged) assert.deepEqual(state[field], before[field])
  const retry = {...context, phase:failed.view.action, id:recovery.retry.id}
  const retained = unavailableSetResidency(state, input, send(state, input, retry))
  assert.equal(retained.view.success, true)
  assert.equal(retained.view.action, null)
  for (const key of ['id', 'status', 'revision', 'resources']) {
    assert.equal(retained.receipt[key], recovery.retry[key])
  }
  assert.equal(retained.bindings.collision, recovery.retry.collision)
  assert.deepEqual(retained.events, [])
  const change = {...input, epoch:6}
  const incoming = {...context, phase:'request', id:'incoming', expectedRevision:2}
  const pending = unavailableSetResidency(retained.next, change, send(retained.next, change, incoming))
  assert.equal(pending.bindings.control, true)
  assert.equal(pending.view.success, false)
  const replay = unavailableSetResidency(retained.next, input, send(retained.next, input, retry))
  assert.equal(replay.view.success, false)
})

test('A-STREAM.B05 excludes delayed, forged and incomplete frames from success', () => {
  const {input, state} = vector
  const ready = {...vector.context, ...vector.steps[0].request, id:'open', expectedRevision:0}
  const missing = {...ready, frame:false}
  const result = unavailableSetResidency(state, input, send(state, input, missing))
  assert.equal(result.view.success, false)
  assert.equal(result.bindings.control, false)
  for (const [key, value, action] of [['schema',2,'reload_matching_world'],
    ['id',10,'request_fresh_reply'], ['data',null,'request_fresh_reply']]) {
    const envelope = send(state, input, ready)
    envelope.reply[key] = value
    const failed = unavailableSetResidency(state, input, envelope)
    assert.deepEqual(failed.view, {locked:false, preview:null, success:false, action})
    assert.deepEqual(failed.events, [])
    assert.equal(failed.next, state)
  }
})
