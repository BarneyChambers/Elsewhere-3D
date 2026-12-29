import assert from 'node:assert/strict'
import {syncChooseRoutine} from '../../src/world-depth/life/client/sync.js'

// Reuse the real district, assigned households, fitted models and saved journey.
// A pending operation must not move a body. The acknowledged revision is
// mounted by the recovery adapter first, before the normal presenter can help.
export function routineRecovery(street,local,frame,digest){
  const mounts=[],previews=[],rejections=[]
  function reopen(ctx,lastReceipt){
    const {authority,actor,payer,owner,phase,generation,binding}=ctx
    return {authority,actor,payer,owner,phase,generation,binding,lastReceipt:structuredClone(lastReceipt)}
  }
  function inspect(i){
    const {entry}=local(i)
    return digest([frame(i),entry.routine,street.routines.size,street.routines.get(entry.id)?.at])
  }
  function pending(i,state,ctx,owner){
    const before=inspect(i)
    const result=syncChooseRoutine(state,ctx.command.payload,ctx,street,local(i))
    const {pose,...resolved}=result
    assert.deepEqual(resolved,owner)
    assert.equal(pose.visible,ctx.tier==='near')
    assert.equal(result.events.length,1)
    assert.equal(inspect(i),before)
    assert(!state.history.some(row=>row.receipt.commandId===ctx.command.id))
    previews.push(ctx.command.id)
  }
  function mount(i,state,ctx,owner,reused,beforeFit){
    const tag=ctx.command.id.split('/')[0]
    const cold=!street.routines.has(ctx.binding.entity)
    // Each identity mounts on both days. Follow the worker and visitor
    // through the full route, including the interrupted transaction.
    if(!cold&&i!==0&&i!==19&&!tag.endsWith('-near'))return
    if(!reused&&(cold||i===0||i===19))pending(i,state,ctx,owner)
    const saved=owner.next
    const human=local(i)
    const {entry}=human
    const count=street.routines.size
    beforeFit?.()
    const recover=reopen(ctx,owner.receipt)
    const restored=syncChooseRoutine(saved,null,recover,street,human)
    assert.equal(restored.ok,true,[tag,restored.reason,restored.receipt.field].join(' '))
    assert.equal(restored.next,saved)
    assert.deepEqual(restored.events,[])
    assert.deepEqual(restored.receipt,owner.receipt)
    assert.deepEqual(entry.routine,owner.receipt)
    assert.equal(street.routines.size,count+Number(cold))
    assert.equal(street.routines.get(entry.id).entry,entry)
    assert.equal(entry.mount.visible,ctx.tier==='near')
    const image=frame(i)
    if(image.visible)assert.deepEqual(image.root,restored.pose.at)
    if(cold||i===0){
      const before=inspect(i)
      const retry=syncChooseRoutine(saved,ctx.command.payload,ctx,street,human)
      assert.equal(retry.next,saved)
      assert.deepEqual(retry.events,[])
      assert.deepEqual(retry.receipt,owner.receipt)
      assert.deepEqual(retry.pose,restored.pose)
      assert.equal(inspect(i),before)
    }
    mounts.push([ctx.command.id,restored.receipt.revision,cold,image.id,image.look,
      restored.receipt.home,restored.receipt.activity,image.bones,image.root])
    return restored.pose
  }
  function refuse(i,state,input,ctx,reason,field,human=local(i)){
    const before=inspect(i)
    const denied=syncChooseRoutine(state,input,ctx,street,human)
    assert.equal(denied.ok,false)
    assert.equal(denied.reason,reason)
    assert.equal(denied.receipt.field,field)
    assert.equal(denied.next,state)
    assert.deepEqual(denied.events,[])
    assert.equal(inspect(i),before)
    rejections.push(reason)
  }
  function summary(){
    const fresh=mounts.filter(row=>row[2])
    assert.equal(fresh.length,20)
    for(const field of [3,4,5])assert.equal(new Set(fresh.map(row=>row[field])).size,20)
    return {fresh:fresh.length,preview:previews.length,installs:mounts.length,
      population:digest(fresh.map(row=>row.slice(3,6))),rows:digest(mounts),rejections}
  }
  return {mount,pending,refuse,summary}
}
