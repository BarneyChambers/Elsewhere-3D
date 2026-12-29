import assert from 'node:assert/strict'
import {chooseRoutine} from '../../src/world-depth/life/contract.js'
import {intentChooseRoutine} from '../../src/world-depth/life/client/intent.js'
import {secondaryChooseRoutine} from '../../src/world-depth/life/client/secondary.js'

// Use the exact first consumer value. Pass neither a manufactured pose nor a
// callback in place of the renderer. The normal presenter runs after this check.
export function residentReferral(street,local,frame,people,digest){
  const deliveries=[],rejections=[]
  let cut=null,resumed=null
  function stateOf(i){
    const {entry}=local(i)
    return digest([frame(people[i]),entry.routine,street.routines.size])
  }
  function rejected(i,state,result,ctx,primary,reason,field,human=local(i)){
    const before=stateOf(i)
    const decision=secondaryChooseRoutine(state,result,ctx,primary,street,human)
    assert.equal(decision.ok,false)
    assert.equal(decision.reason,reason)
    assert.equal(decision.receipt.field,field)
    assert.deepEqual(decision.events,[])
    assert.equal(decision.next,state)
    assert.equal(stateOf(i),before)
    rejections.push({reason,field,retained:before})
  }
  function deliver(i,state,result,primary){
    const ctx=primary.presentation
    const human=local(i)
    const {entry}=human
    const prior=entry.routine?.revision
    const received=secondaryChooseRoutine(state,result,ctx,primary,street,human)
    assert.equal(received.ok,true,[ctx.command.id,received.reason,received.receipt.field].join(' '))
    assert.deepEqual(received.events,[])
    assert.deepEqual(received.receipt,primary.receipt)
    assert.deepEqual(entry.routine,primary.receipt)
    for(const [key,value] of Object.entries(primary.pose))assert.deepEqual(received.pose[key],value)
    assert.equal(street.routines.get(entry.id).entry,entry)
    const observed=frame(people[i])
    assert.equal(observed.visible,received.pose.visible)
    if(observed.visible)assert.deepEqual(observed.root,received.pose.at)
    const fresh=prior!==received.receipt.revision
    const row={id:ctx.command.id,resident:entry.id,status:primary.status,revision:received.receipt.revision,
      fresh,events:result.events.length,receipt:digest(received.receipt),pose:received.pose,
      bones:observed.bones,look:observed.look}
    deliveries.push(row)
    if(ctx.command.id==='1-far/0'){
      const saved=result.next
      const input=ctx.command.payload
      const reused=intentChooseRoutine(saved,input,ctx)
      const duplicate=secondaryChooseRoutine(saved,
        // Only an authentic event-free owner retry can accompany a reused intent.
        chooseRoutine(saved,input,ctx),reused.presentation,reused,street,human)
      assert.equal(reused.status,'reused')
      assert.deepEqual(duplicate,received)
      assert.deepEqual(frame(people[i]),observed)
      assert.equal(saved.history.filter(r=>r.receipt.commandId===row.id).length,1)
      resumed={result:digest(result),id:row.id,revision:row.revision,status:reused.status,
        events:duplicate.events.length,retained:digest(state.routines.find(r=>r.resident===entry.id))}
    }
    return {received,observed}
  }
  function interrupt(state,result,pending){
    const waiting=intentChooseRoutine(state,pending.command.payload,pending,pending)
    assert.equal(waiting.status,'waiting')
    assert.equal(waiting.dispatch,false)
    rejected(0,state,result,pending,waiting,'invalid_intent','primary.status')
    const last=state.routines.find(r=>r.resident===pending.binding.entity)
    assert.deepEqual(last,local(0).entry.routine)
    assert(!state.history.some(row=>row.receipt.commandId===pending.command.id))
    cut={id:pending.command.id,result:digest(result),retained:digest(last),revision:state.revision}
  }
  function refused(i,state,result,ctx){
    const primary=intentChooseRoutine(state,ctx.command.payload,ctx)
    assert.equal(primary.reason,'incompatible_role')
    rejected(i,state,result,ctx,primary,primary.reason,primary.receipt.field)
  }
  function remount(state,result,ctx,replacement){
    const primary=intentChooseRoutine(state,ctx.command.payload,ctx)
    const old=local(0)
    assert.equal(primary.status,'reused')
    rejected(0,state,result,ctx,primary,'stale_rig','context.human.entry')
    assert.equal(street.routines.size,19)
    const human={...old,entry:replacement.entry}
    const after=secondaryChooseRoutine(state,result,ctx,primary,street,human)
    assert.equal(after.ok,true)
    assert.deepEqual(after.events,[])
    assert.deepEqual(after.receipt,old.entry.routine)
    assert.equal(street.routines.size,20)
    assert.equal(street.routines.get(human.entry.id).entry,human.entry)
    assert.equal(replacement.look,people[0].look)
    assert.notEqual(human.entry.avatar,old.entry.avatar)
    assert.equal(human.entry.mount.visible,true)
    assert.deepEqual(human.entry.mount.position.toArray(),after.pose.at)
    const first=frame(replacement)
    assert.equal(first.bones,frame(people[0]).bones)
    const repeated=secondaryChooseRoutine(state,result,ctx,primary,street,human)
    assert.deepEqual(repeated,after)
    assert.deepEqual(frame(replacement),first)
    assert.equal(street.routines.size,20)
    assert.equal(street.releaseRoutine(human.entry),true)
    assert.equal(street.routines.size,19)
    return {id:human.entry.id,receipt:digest(after.receipt),bones:first.bones,look:first.look}
  }
  function finish(report,replaced){
    const fresh=deliveries.filter(r=>r.fresh)
    const updates=deliveries.filter(r=>r.status==='acknowledged')
    assert.equal(updates.length,report.commands)
    assert.equal(new Set(updates.map(row=>row.id)).size,report.commands)
    assert.equal(new Set(deliveries.map(row=>row.resident)).size,20)
    for(const activity of ['travel','work','return','rest'])assert(fresh.some(r=>r.pose.activity===activity))
    if(report.day===2)assert(fresh.some(r=>r.pose.activity==='recover'))
    const summary={forwarded:deliveries.length,fresh:fresh.length,trace:digest(deliveries),
      refused:rejections.map(row=>row.reason),remounted:replaced.id}
    report.referral={summary,deliveries,replaced,rejections,cut,resumed}
  }
  return {deliver,interrupt,refused,remount,finish}
}
