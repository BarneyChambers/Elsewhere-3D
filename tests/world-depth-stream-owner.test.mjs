import test from 'node:test'
import assert from 'node:assert/strict'
import * as owner from '../src/world-depth/stream/owner/index.js'
import examples from '../src/world-depth/stream/examples.json' with {type:'json'}
import vectors from './stream/owner.json' with {type:'json'}
import allocation from '../evidence/A/A-STREAM.A11/vector.json' with {type:'json'}

const {setResidency} = owner
const copy = value => JSON.parse(JSON.stringify(value))

test('A-STREAM.A14 exposes only setResidency and replays the full exchange through the public entry', () => {
  assert.deepEqual(Object.keys(owner), ['setResidency'])
  assert.equal(setResidency.length, 3)
  for (const {state, input, context, expected} of [examples.positive, examples.invalid]) {
    const original = copy([state, input, context])
    const result = setResidency(state, input, context)
    assert.deepEqual(result, expected)
    assert.deepEqual([state, input, context], original)
    if (!result.ok) {
      assert.equal(result.next, state)
      assert.equal(result.next.stream.active.collision, 'local')
      assert.deepEqual(result.receipt.discard, ['next'])
      continue
    }
    const saved = copy(result.next)
    const retry = setResidency(saved, input, context)
    assert.equal(retry.next, saved)
    assert.deepEqual(retry.receipt, expected.receipt)
    assert.deepEqual(retry.events, [])
    let current = saved
    for (const step of examples.consumer) {
      const request = {...input, ...step.input}
      const command = {pair:context.pair, seed:context.seed, payer:context.payer,
        target:context.target, ...step.context}
      const change = setResidency(current, request, command)
      assert.deepEqual(change.receipt, step.receipt)
      assert.deepEqual(change.events.map(e => [e.type, e.handle]), step.effects)
      assert.deepEqual(change.next.stream.visit, step.visit)
      assert.equal(change.next.stream.active?.collision ?? null, step.collision)
      current = copy(change.next)
    }
    assert.equal(current.stream.resources, 0)
  }
})

// The archived cases keep their original inputs and expected outputs.
// A02 and A05 predate the limits report, and A02 also predates advice.
const all = [...vectors, allocation].sort((a, b) => a.ticket < b.ticket ? -1 : 1)
for (const [index, row] of all.entries()) {
  test('A-STREAM.A14 replays ' + row.ticket + ' through setResidency', () => {
    const code = 'A' + String(index + 1).padStart(2, '0')
    assert.equal(row.ticket, 'A-STREAM.' + code)
    const output = row.expected.record || code === 'A11' ? 'preview' :
      code === 'A10' ? 'feed' : code === 'A13' ? 'upgrade' : 'effects'
    const run = ({state, input, context, candidates}) =>
      setResidency(state, input, context, {output, candidates})
    const before = copy(row)
    const result = run(row)
    assert.equal(result.ok, true, result.reason)
    if (code === 'A11') {
      assert.deepEqual(result.limits.delta, row.expected.delta)
      const accepted = setResidency(row.state, row.input, row.context).next
      const {id, handle, expectedRevision, epoch, reason, discard} = row.late
      const late = run({state:accepted, input:{...row.input, epoch},
        context:{...row.context, id, handle, expectedRevision}})
      assert.equal(late.reason, reason)
      assert.deepEqual(late.receipt.discard, discard)
      assert.equal(late.next, accepted)
    } else {
      for (const [key, value] of Object.entries(row.expected)) assert.deepEqual(result[key], value)
      const refusal = run(row.invalid)
      assert.equal(refusal.next, row.invalid.state)
      assert.deepEqual(refusal.events, [])
      assert.equal(refusal.ok, false)
      assert.equal(refusal.reason, row.invalid.expected.reason)
      for (const [key, value] of Object.entries(row.invalid.expected.receipt)) {
        assert.deepEqual(refusal.receipt[key], value)
      }
    }
    assert.deepEqual(row, before)
  })
}

test('A-STREAM.A14 reopens a checkpoint without authorising a competing command', () => {
  const {state, input, context, expected} = vectors.find(v => v.ticket === 'A-STREAM.A09')
  const checkpoint = setResidency(state, input, context, {output:'checkpoint'})
  assert.equal(checkpoint.receipt.pending, true)
  assert.deepEqual(checkpoint.events, [])
  const saved = copy(checkpoint.next)
  const competing = setResidency(saved, input, {...context, id:'other'})
  assert.equal(competing.reason, 'command_conflict')
  assert.equal(competing.next, saved)
  assert.deepEqual(setResidency(saved), expected)
  const denied = copy(saved)
  denied.streamAccess.grants.length = 0
  assert.equal(setResidency(denied).reason, 'permission_denied')
  for (const output of ['preview', 'feed', 'upgrade']) {
    const attempt = setResidency(denied, input, context, {output})
    assert.equal(attempt.ok, false)
    assert.equal(attempt.next, denied)
    assert.deepEqual(attempt.events, [])
  }
})
