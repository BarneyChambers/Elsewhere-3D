import test from 'node:test'
import assert from 'node:assert/strict'
import examples from '../src/world-depth/save/examples.json' with {type:'json'}
import {resumeRestoreLedger as resume} from '../src/world-depth/save/owner/resume.js'
import {eventsRestoreLedger as events} from '../src/world-depth/save/owner/events.js'
import {allocationRestoreLedger as allocate} from '../src/world-depth/save/owner/allocation.js'

const same=assert.deepEqual
const copy=value=>JSON.parse(JSON.stringify(value))
const active=state=>state.slots[state.active]

function journey(row,foreign){
  const {state,input,follow,context,expected,invalid}=row
  const original=copy([row,foreign])
  const seven=resume(state,input,context)
  assert.ok(seven.ok)
  same(seven.next,{...expected.changes,migrations:state.migrations})
  same(seven.receipt,expected.receipt)
  const feed=events(state,input,context)
  same(feed.next,seven.next)
  same(feed.receipt,seven.receipt)
  const {world,baseDigest,lead}=input
  const fact={version:1,type:'save.checkpoint',world,baseDigest,lead,cause:input.receipts[0],
    from:6,revision:7,appended:1}
  same(feed.events,[fact])
  const choices=[{id:'gap',priority:2,input:expected.gap.input},{id:'next',priority:1,input}]
  const selected=events(state,choices,context)
  same(events(state,choices.toReversed(),context),selected)
  assert.equal(selected.selected,'next')
  same(selected.events,[fact])
  const restored=copy(selected.next),repeat=events(restored,choices.toReversed(),context)
  assert.equal(repeat.next,restored)
  same(repeat.receipt,seven.receipt)
  same(repeat.events,[])

  // The inactive slot reached storage, but the marker did not. Reopen
  // the slots and pending calculation independently with fresh context.
  const staged=resume(seven.next,follow,context,undefined,'stage')
  assert.ok(staged.ok)
  same(staged.events,[])
  const cold=copy(staged.next),pending=copy(staged.pending)
  same(pending.committed,seven.receipt)
  same(pending.input,follow)
  same(active(cold),active(seven.next))
  same(active(cold).receipts,input.receipts)
  assert.equal(cold.slots[1-cold.active].seq,8)
  const uninterrupted=resume(seven.next,follow,context)
  for(const restore of [resume,events,allocate]){
    const prior=restore(cold,input,context)
    assert.ok(prior.ok)
    assert.equal(prior.next,cold)
    same(prior.events,[])
    same(prior.receipt,seven.receipt)
    for(const [bad,reason,field] of [
      [expected.gap.input,expected.gap.reason,expected.gap.field],
      [foreign.input,'foreign_world','input.world'],
      [invalid.input,invalid.result.reason,invalid.result.receipt.field]
    ]){
      const refused=restore(cold,bad,context)
      same([refused.ok,refused.reason,refused.receipt.field,refused.events],[false,reason,field,[]])
      assert.equal(refused.next,cold)
      same(cold,staged.next)
    }
    const eight=restore(cold,pending.input,copy(context))
    assert.ok(eight.ok)
    same(eight.next,uninterrupted.next)
    same(eight.receipt,uninterrupted.receipt)
    same(active(eight.next).receipts,[...input.receipts,...follow.receipts])
    same(eight.events,restore===events?[{...fact,cause:follow.receipts[0],from:7,revision:8}]:[])
    const reopened=copy(eight.next),retry=restore(reopened,follow,context)
    assert.ok(retry.ok)
    assert.equal(retry.next,reopened)
    same(retry.receipt,eight.receipt)
    same(retry.events,[])
  }

  const bytes=Buffer.byteLength(JSON.stringify(input.changes[0]))
  const scope=allocate.acquire()
  try{
    same(scope.usage(),{handles:1,records:0,bytes:0})
    const a=scope.restore(state,input,context),b=scope.restore(copy(state),copy(input),context)
    same(a.next,seven.next)
    same(b.next,seven.next)
    assert.equal(active(a.next).changes[0],active(b.next).changes[0])
    assert.ok(Object.isFrozen(active(b.next).changes[0]))
    same(scope.usage(),{handles:1,records:1,bytes})
  }finally{scope.release()}
  scope.release()
  assert.equal(scope.restore(state,input,context),null)
  same(scope.usage(),{handles:0,records:0,bytes:0})
  same([cold,pending],[staged.next,staged.pending])
  same([row,foreign],original)
  return {seed:row.seed,bytes,after:scope.usage(),active:active(cold).seq,receipt:pending.committed,
    fact:feed.events[0],continued:uninterrupted.receipt}
}

test('save owners preserve the old marker on interruption and release each reopened reader',()=>{
  const [a,b]=examples.cases
  same([a.seed,b.seed],['0','00'])
  const first=journey(a,b),second=journey(b,a)
  assert.notEqual(first.fact.world,second.fact.world)
  same(journey(b,a),second)
  same(journey(a,b),first)
})
