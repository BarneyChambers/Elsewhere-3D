import test from 'node:test'
import assert from 'node:assert/strict'
import {postLedger} from '../src/world-depth/cash/contract.js'
import {releasePostLedger as release} from '../src/world-depth/cash/client/release.js'
import {focusPostLedger as focus} from '../src/world-depth/cash/client/focus.js'
import fixture from '../src/world-depth/cash/examples.json' with {type:'json'}

const {state,input,context,commit,reward}=fixture
const {input:lock,context:host}=commit
const copy=structuredClone
const ack=(s,i,c)=>copy({pair:c.pair,identity:c.identity,result:postLedger(s,i,c)})
const reserve=ack(state,input,context)
const held=reserve.result.next
const settle=ack(held,lock,host)
const paid=settle.result.next
const list={parent:'till',selected:'parcel',items:[{id:'parcel',label:'Parcel'},{id:'fee'}]}
const moved={...list,items:[{id:'fee'},{id:'parcel',location:'Shelf 9',label:'Paquet'}]}
const purse=s=>[s.accounts[0].posted,s.accounts[0].available]
function refused(result,prior,reason) {
  assert.equal(result.ok,false)
  assert.equal(result.reason,reason)
  assert.equal(result.next,prior)
  assert.deepEqual(result.events,[])
  assert(!result.send&&!result.pending)
}

test('the newest attached receipt alone can update, even during registration, teardown and delivery',()=>{
  const slot=release(),signals=[],updates=[],off=[],closed=[]
  function attach(s,i,c,p) {
    const n=signals.length
    return slot.attach(s,i,c,p,notify=>{
      signals.push(notify)
      assert.equal(notify(),false)
      return ()=>{
        off.push(n)
        assert.equal(notify(),false)
        assert.equal(slot.exit(),false)
      }
    },view=>{
      assert.equal(signals[n](),false)
      updates.push([n,view.request,view.status,view.payer.posted,view.payer.available])
    },()=>closed.push(n))
  }
  const first=attach(state,input,context,reserve)
  assert.deepEqual(purse(first.next),[40,28])
  assert.deepEqual(first.events,[])
  const last=attach(held,lock,host,settle)
  assert.deepEqual(purse(last.next),[28,28])
  last.view.payer.posted=3000
  refused(attach(held,{...lock,quantity:-1},host,undefined),held,'invalid_quantity')
  assert.deepEqual([signals[0](),signals[1](),signals[1](),slot.exit()],[false,true,false,false])
  assert.deepEqual(updates,[[1,input.request,'settled',28,28]])
  assert(attach(paid,lock,host,undefined).ok)
  assert(slot.exit())
  assert.equal(signals[2](),false)
  assert.deepEqual(off,[0,1,2])
  assert.deepEqual(closed,off)
  assert.equal(updates.length,1)
})

test('failed registration and cleanup leave no second live subscription',()=>{
  const slot=release(),signals=[]
  let released=0,updates=0
  const attach=subscribe=>slot.attach(state,input,context,reserve,subscribe,()=>updates++,()=>released++)
  assert(attach(fn=>{signals.push(fn);return ()=>{throw Error('offline')}}).ok)
  refused(attach(fn=>{signals.push(fn)}),state,'invalid_subscription')
  assert.equal(released,1)
  assert.throws(()=>attach(fn=>{signals.push(fn);throw Error('subscribe')}),/subscribe/)
  assert.equal(released,2)
  let detached=0
  assert.throws(()=>attach(fn=>{signals.push(fn);return ()=>detached++}),/offline/)
  assert.equal(released,4)
  assert.equal(detached,1)
  assert.equal(slot.exit(),false)
  assert.deepEqual(signals.map(fn=>fn()),[false,false,false,false])
  assert.equal(updates,0)
  assert(attach(fn=>{signals.push(fn);return ()=>detached++}).ok)
  assert(signals.at(-1)())
  assert.equal(released,5)
  assert.equal(updates,1)
})

test('a received or recovered hold can post once, reverse, or cancel without overwriting a later restock',()=>{
  const before=copy([state,held,paid])
  const response=release(state,input,context,reserve)
  assert.deepEqual(response.next,held)
  refused(release(state,input,context),state,'awaiting_ack')
  const retry=ack(paid,lock,host)
  assert.deepEqual(retry.result.events,[])
  const result=release(held,lock,host,retry)
  assert.deepEqual(result.next,paid)
  assert.notEqual(result.next,retry.result.next)
  assert.deepEqual(result.events,[])
  assert.equal(release(paid,lock,host).next,paid)
  refused(release(held,{...lock,amount:4},host),held,'request_conflict')
  refused(release(held,{...lock,quantity:-1},host),held,'invalid_quantity')
  const full=copy(state)
  full.accounts[0].capacity=0
  refused(release(full,input,context),full,'storage_full')
  const restocked=copy(paid)
  restocked.accounts[1].stock.push({item:'parcel',quantity:1})
  restocked.revision++
  refused(release(restocked,lock,host,settle),restocked,'result_conflict')
  assert.equal(release(restocked,lock,host).next,restocked)
  const reverse=fixture.reverse.input,c={...host,expectedRevision:paid.revision}
  const undo=release(paid,reverse,c,ack(paid,reverse,c))
  assert.deepEqual(undo.next.accounts,state.accounts)
  assert.equal(undo.view.status,'reversed')
  assert.equal(release(undo.next,lock,host).view.status,'reversed')
  const cancel={...lock,state:'cancel'},offline={...host,access:false}
  const cancelled=release(held,cancel,offline,ack(held,cancel,offline))
  assert.equal(cancelled.view.status,'cancelled')
  assert.deepEqual(cancelled.next.accounts,state.accounts)
  assert.deepEqual([state,held,paid],before)
})

test('a resorted selection can retry exactly once and publish only its matching receipt',()=>{
  const before=copy([held,list,moved])
  const start=focus(held,lock,host,list)
  assert.equal(start.next,held)
  assert.deepEqual(start.send,lock)
  assert.equal(start.focus.index,0)
  const pending=copy(start.pending)
  const waiting=focus(held,lock,host,moved,{pending})
  assert.deepEqual(waiting.focus,{id:'parcel',parent:'till',index:1,explanation:null})
  assert.equal(waiting.send,null)
  const retry=focus(held,lock,host,moved,{pending,retry:true})
  assert.deepEqual(retry.send,lock)
  assert.equal(retry.pending.packet.retried,true)
  assert.equal(pending.packet.retried,false)
  const once=focus(held,lock,host,moved,{pending:copy(retry.pending),retry:true})
  assert.equal(once.send,null)
  const result=focus(held,lock,host,moved,{pending:once.pending,packet:ack(paid,lock,host)})
  assert.deepEqual(result.next,paid)
  assert.deepEqual(result.journal.last,settle.result.receipt)
  assert.deepEqual(result.events,[])
  assert.deepEqual([held,list,moved],before)
  const duplicate=focus(paid,lock,host,moved)
  assert.equal(duplicate.next,paid)
  assert.equal(duplicate.journal.receipts.length,1)
  assert(!duplicate.send&&!duplicate.pending)
})

test('removal, reselection or a new context cannot borrow the previous payment',()=>{
  const {pending}=focus(held,lock,host,list)
  const removed={...list,items:[{id:'replacement',label:'Parcel'}]}
  const missing=focus(held,lock,host,removed,{pending,packet:settle})
  refused(missing,held,'selection_removed')
  assert.deepEqual(missing.focus,{id:'till',parent:'till',index:-1,explanation:'selected_item_removed'})
  assert.deepEqual(focus(held,null,null,removed).focus,missing.focus)
  refused(focus(held,lock,host,{...list,selected:'fee'},{pending,retry:true}),held,'selection_conflict')
  refused(focus(held,lock,host,{...list,parent:'drawer'},{pending,packet:settle}),held,'selection_conflict')
  refused(focus(held,lock,host,{...list,selected:'till'},{pending}),held,'parent_selected')
  refused(focus(held,lock,{...host,identity:{...host.identity,slot:1}},list,{pending}),held,'request_conflict')
  refused(focus(held,{...lock,quantity:2},host,list,{pending}),held,'request_conflict')
  refused(focus(held,lock,host,list,{pending:{...pending,packet:{}}}),held,'invalid_pending')
  const forged=copy(settle)
  forged.result.next.accounts[0].available=40
  refused(focus(held,lock,host,moved,{pending,packet:forged}),held,'result_conflict')
  const detached=release(held,pending.packet.input,host,settle)
  assert.deepEqual(detached.next,paid)
  assert.deepEqual(detached.events,[])
})

test('a read-only refresh accepts opaque IDs and refuses ambiguous, partial and accessor rows',()=>{
  const strange={...list,selected:'__proto__',items:[{id:'constructor'},{id:'__proto__'}]}
  assert.equal(focus(held,null,null,strange).focus.index,1)
  const getter={get id(){throw Error('read')}}
  for(const items of [[getter],Array(1),[{id:'till'}],[{id:''}],[{id:'x'},{id:'x'}],[{id:'x',label:{}}]])
    refused(focus(held,lock,host,{...list,items}),held,'invalid_list')
  refused(focus(held,lock,host,list,{get pending(){throw Error('read')}}),held,'invalid_options')
})

test('a non-monetary reward moves the parcel once with no currency lines',()=>{
  const i=reward.input,c={...context,reason:reward.reason,price:0}
  const reservation=release(state,i,c,ack(state,i,c))
  assert.equal(reservation.view.reward,true)
  const s=reservation.next,k={...i,state:'commit'},h={...c,expectedRevision:1}
  const {pending}=focus(s,k,h,list)
  const result=focus(s,k,h,moved,{pending,packet:ack(s,k,h)})
  assert.deepEqual(result.next.accounts,reward.accounts)
  assert.deepEqual(result.receipt.lines,[])
  assert.deepEqual(purse(result.next),[40,40])
  assert.equal(release(result.next,k,h).next,result.next)
})
