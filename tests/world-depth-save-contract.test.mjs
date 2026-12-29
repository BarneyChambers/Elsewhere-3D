import test from 'node:test'
import assert from 'node:assert/strict'
import examples from '../src/world-depth/save/examples.json' with { type: 'json' }
import { restoreLedger } from '../src/world-depth/save/contract.js'
import { exportProblem } from '../src/run-session.js'

const copy = value => JSON.parse(JSON.stringify(value))
const units = seed => Array.from({length:seed.length}, (_,i) => seed.charCodeAt(i))

function refused(state,input,context,reason,receipt) {
  const before = copy({state,input,context})
  const result = restoreLedger(state,input,context)
  assert.deepEqual(result,{ok:false,next:before.state,events:[],reason,receipt})
  assert.equal(result.next,state)
  assert.deepEqual({state,input,context},before)
  assert.deepEqual(restoreLedger(copy(state),copy(input),copy(context)),result)
}

function exchange(row) {
  const {state,input,context,expected,follow,invalid} = row
  const original = JSON.stringify(row)
  const world = JSON.stringify([context.generator,row.seed,'world',1])
  assert.equal(input.world,world)
  assert.equal(context.binding.planKey,world)
  assert.deepEqual(units(JSON.parse(input.world)[1]),row.units)
  assert.equal(state.slots[0].shared.count,0)
  assert.equal(state.slots[0].progress.visits,0)
  assert.equal(state.slots[0].seq,6)
  assert.equal(state.slots[1],null)
  assert.deepEqual(invalid.input,{...input,schema:2})
  const bad = restoreLedger(state,invalid.input,context)
  assert.deepEqual(bad,{...invalid.result,next:state})
  for (const mutation of expected.mutations) {
    const [scope,key] = mutation.path
    assert.equal(scope,'input')
    refused(state,{...input,[key]:mutation.value},context,mutation.reason,
      {field:mutation.field,...examples.recovery})
  }
  const first = restoreLedger(state,input,context)
  assert.deepEqual(first,{ok:true,next:{...state,...expected.changes},events:expected.events,
    reason:null,receipt:expected.receipt})
  assert.ok(Object.isFrozen(first.next.slots[1].shared))
  assert.ok(Object.isFrozen(first.next.slots[1].changes[0]))
  assert.deepEqual(first.next.slots[0],state.slots[0])
  assert.deepEqual(copy(first),first)
  const reopened = JSON.parse(original)
  assert.deepEqual(restoreLedger(reopened.state,reopened.input,reopened.context),first)
  const checkpoint = JSON.stringify(first.next)
  const retry = restoreLedger(JSON.parse(checkpoint),input,context)
  assert.deepEqual(retry,first)
  assert.equal(retry.next.slots[1].receipts.length,expected.receiptCount)
  const gap = expected.gap
  refused(first.next,gap.input,context,gap.reason,{field:gap.field,...examples.recovery,
    resume:'resume_from_checkpoint',accepted:7})
  const pending = restoreLedger(JSON.parse(checkpoint),follow,context)
  assert.equal(pending.ok,true)
  assert.deepEqual(pending.events,[])
  assert.equal(pending.next.active,0)
  assert.deepEqual(pending.next.slots[1],first.next.slots[1])
  const staged = JSON.parse(checkpoint)
  staged.slots[0] = copy(pending.next.slots[0])
  for (const snapshot of [JSON.parse(checkpoint),copy(staged)]) {
    const read = restoreLedger(snapshot,input,context)
    assert.deepEqual(read,{...first,next:snapshot})
    assert.equal(read.next.active,1)
    assert.equal(read.next.slots[1].seq,7)
    assert.deepEqual(read.next.slots[1].receipts,['change-7'])
    const resumed = restoreLedger(copy(snapshot),follow,context)
    assert.deepEqual(resumed,pending)
    assert.deepEqual(resumed.next.slots[0].changes,[...input.changes,...follow.changes])
    assert.deepEqual(resumed.next.slots[0].receipts,['change-7','change-8'])
    assert.deepEqual(resumed.next.slots[0].shared,first.next.slots[1].shared)
    assert.deepEqual(resumed.next.slots[0].progress,{...context.base.progress,visits:1})
    assert.deepEqual(resumed.receipt,{...expected.receipt,seq:8,last:'change-8',count:2})
    assert.deepEqual(restoreLedger(copy(resumed.next),input,context),{...first,next:resumed.next})
    assert.deepEqual(restoreLedger(copy(resumed.next),follow,context),resumed)
  }
  assert.equal(JSON.stringify(row),original)
  return first
}

test('the existing export warning preserves the matching-generator recovery route', () => {
  assert.equal(exportProblem(examples.compatibility.input),examples.compatibility.expected)
})

test('the same producer bytes replay independently in either world order', () => {
  const bytes = JSON.stringify(examples.cases)
  const forward = JSON.parse(bytes).map(exchange)
  const reverse = JSON.parse(bytes).reverse().map(exchange).reverse()
  assert.deepEqual(reverse,forward)
  const [a,b] = forward.map(result => result.next.slots[1])
  assert.notEqual(a.world,b.world)
  assert.notEqual(a.shared.entity,b.shared.entity)
  assert.notEqual(a.shared.siteId,b.shared.siteId)
  assert.notEqual(a.progress.companion,b.progress.companion)
  assert.equal(JSON.stringify(examples.cases),bytes)
})

test('corruption, exhausted capacity and conflicting changes preserve the checkpoint', () => {
  for (const row of copy(examples.cases)) {
    const {state,input,context,follow} = row
    const saved = restoreLedger(state,input,context).next
    const corrupt = copy(saved)
    corrupt.slots[1].shared.count = 2
    refused(corrupt,follow,context,'corrupt_snapshot',
      {field:'state.slots.1',recovery:'inspect_retained_copy',slot:0})
    const inactive = copy(saved)
    inactive.slots[0].progress.visits = 1
    refused(inactive,follow,context,'slot_conflict',
      {field:'state.slots.0',recovery:'inspect_retained_copy'})
    refused(saved,follow,{...context,available:0},'storage_full',
      {field:'context.available',recovery:'retry_original'})
    const changed = copy(input)
    changed.changes[0].amount = 2
    refused(saved,changed,context,'id_conflict',
      {field:'input.changes.0.id',recovery:'preserve_original'})
    refused(state,{...input,receipts:[]},context,'receipt_count',
      {field:'input.changes',recovery:'preserve_original'})
    const foreign = copy(input)
    foreign.changes[0].target = examples.cases.find(other => other.seed !== row.seed).context.binding.entity
    refused(state,foreign,context,'invalid_change',
      {field:'input.changes.0.target',recovery:'preserve_original'})
    const overflow = copy(input)
    overflow.changes[0].amount = 4294967295
    const full = restoreLedger(state,overflow,context)
    assert.equal(full.ok,true)
    const extra = copy(follow)
    extra.changes[0].kind = 'cargo.add'
    extra.changes[0].subject = context.base.shared.cargo
    refused(full.next,extra,context,'count_overflow',
      {field:'input.changes.0.amount',recovery:'preserve_original'})
  }
})

test('an explicit copy keeps its migration history and leaves the source untouched', () => {
  const [row] = copy(examples.cases)
  const {state,input,context} = row
  const source = JSON.stringify(state)
  const migrated = copy(state)
  const entry = {copy:'fixture-copy',from:JSON.stringify(['fixture-previous',row.seed,'world',1]),
    to:input.world,sourceDigest:examples.testIdentity.baseDigest,targetDigest:input.baseDigest}
  migrated.migrations.push(entry)
  const result = restoreLedger(migrated,input,context)
  assert.equal(result.ok,true)
  assert.deepEqual(result.next.migrations,[entry])
  assert.deepEqual(restoreLedger(copy(result.next),input,context),result)
  assert.equal(JSON.stringify(state),source)
  const damaged = copy(migrated)
  damaged.migrations[0].targetDigest = entry.sourceDigest
  refused(damaged,input,context,'invalid_checkpoint',
    {field:'state.migrations',recovery:'preserve_original'})
})

import { commitRestoreLedger } from '../src/world-depth/save/owner/commit.js'

for (const row of examples.cases) test('only switching the save marker publishes change eight on '+row.seed, () => {
  const {state,input,context,follow} = copy(row)
  const original = copy(state)
  const publish = (snapshot,change) =>
    commitRestoreLedger(snapshot,change,context,{permitted:true,mode:'restore'})
  const first = publish(state,input)
  assert.deepEqual(first,restoreLedger(state,input,context))
  assert.equal(first.next.slots[first.next.active].seq,7)
  const saved = copy(first.next)
  const second = publish(saved,follow)
  assert.deepEqual(second,restoreLedger(saved,follow,context))
  const interrupted = copy(second.next)
  interrupted.active = saved.active
  const acknowledged = publish(interrupted,input)
  assert.equal(acknowledged.next,interrupted)
  assert.deepEqual(acknowledged.receipt,first.receipt)
  assert.deepEqual(acknowledged.events,[])
  const recovered = publish(interrupted,follow)
  assert.deepEqual(recovered,second)
  assert.deepEqual(recovered.next.slots[recovered.next.active].receipts,['change-7','change-8'])
  const loaded = copy(recovered.next)
  const delayed = publish(loaded,input)
  assert.equal(delayed.next,loaded)
  assert.deepEqual(delayed.receipt,first.receipt)
  const batch = commitRestoreLedger(loaded,[input,follow],context,{batch:true,permitted:true})
  assert.equal(batch.ok,false)
  assert.equal(batch.next,loaded)
  assert.deepEqual(batch.events,[])
  assert.deepEqual(loaded,second.next)
  assert.deepEqual(saved,first.next)
  assert.deepEqual(state,original)
})
