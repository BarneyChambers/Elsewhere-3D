import assert from 'node:assert/strict'
import {EventEmitter} from 'node:events'
import {releaseChooseRoutine} from '../../src/world-depth/life/client/release.js'

// The subscriber owns its listener and transient position buffer. StreetActors
// owns scene membership, and the cohort owns the fitted rig and its disposal.
export function residentRelease(street,local,read,people,digest,progress){
  const owners=people.map(()=>releaseChooseRoutine())
  const identities=people.map(({entry:e})=>[e.mount,e.avatar.body,e.avatar.pose.skeleton])
  const live=[],handles=[],deliveries=[],diversions=[]
  let cut,resumed,stale=0,ignored=0
  function open(i,state,ctx,result){
    const {authority,actor,payer,owner,phase,binding,generation}=ctx
    const scope={authority,actor,payer,owner,phase,binding,generation,lastReceipt:result.receipt}
    const channel=new EventEmitter(),point=new Float64Array(3)
    let listener,updates=0,latest,closed=0
    const session={
      actors:street,human:local(i),
      subscribe(fn){
        assert.equal(listener,undefined)
        listener=fn
        channel.on('accepted',fn)
        return ()=>channel.off('accepted',fn)
      },
      update(value){
        assert.equal(closed,0)
        point.set(value.pose.at)
        latest=value
        updates++
      },
      dispose(){
        assert.equal(channel.listenerCount('accepted'),0)
        assert.equal(++closed,1)
        point.buffer.transfer(0)
      }
    }
    const before=read(i)
    if(progress&&i===0&&!live[i]){
      const mismatch={...scope,lastReceipt:state.routines.find(r=>r.resident!==binding.entity)}
      const refused=releaseChooseRoutine(state,null,mismatch,session,owners[i])
      assert.equal(refused.reason,'receipt_mismatch')
      assert.equal(listener,undefined)
    }
    const attached=releaseChooseRoutine(result.next,null,scope,session,owners[i])
    assert.equal(attached.ok,true,attached.reason)
    assert.equal(attached.receipt.revision,result.receipt.revision)
    assert.equal(attached.receipt.resident,binding.entity)
    assert.deepEqual(owners[i].attach(result.next,null,scope,session),attached)
    assert.equal(channel.listenerCount('accepted'),1)
    assert.equal(updates,0)
    assert.deepEqual(read(i),before)
    const handle={
      publish(snapshot,repeated){
        const count=updates
        assert(channel.emit('accepted',snapshot))
        assert.equal(updates,count+Number(!repeated))
        assert.deepEqual(Array.from(point),latest.pose.at)
        return latest
      },
      retired(snapshot){
        assert.equal(closed,1)
        assert.equal(point.byteLength,0)
        assert.equal(channel.emit('accepted',snapshot),false)
        const count=updates
        assert.equal(listener(snapshot),null)
        assert.equal(count,updates)
        stale++
      }
    }
    handles.push(handle)
    live[i]=handle
  }
  function publish(i,state,ctx,result,first){
    const {entry}=local(i)
    const {receipt:r,next}=result
    const previous=read(i),current=entry.routine
    if(!live[i])open(i,state,ctx,result)
    // Reassign the visitor's live slot to the worker on promotion. Even a
    // previously queued notification must no longer reach either old session.
    if(r.commandId.endsWith('-near/0')){
      const worker=owners[0],visitor=owners[19]
      assert(worker.exit())
      owners[0]=visitor
      owners[19]=worker
      const old=[live[0],live[19]]
      live[19]=null
      open(0,state,ctx,result)
      const before=read(19)
      for(const retired of old)retired.retired(next)
      assert.deepEqual(read(0),previous)
      assert.deepEqual(read(19),before)
    }
    const repeated=state===next&&r.activity==='recover'
    if(first&&!repeated)assert.notEqual(current?.revision,r.revision)
    const message=live[i].publish(next,repeated)
    assert.deepEqual(message.receipt,r)
    assert.deepEqual(message.events,[])
    assert.deepEqual(entry.routine,r)
    assert.equal(street.routines.get(entry.id).entry,entry)
    const [mount,body,skeleton]=identities[i]
    assert.equal(entry.mount,mount)
    assert.equal(entry.avatar.body,body)
    assert.equal(entry.avatar.pose.skeleton,skeleton)
    assert.equal(mount.parent,street.routineView.scene)
    assert.equal(mount.parent.children.length,20)
    const observed=read(i)
    assert.equal(observed.visible,message.pose.visible)
    if(observed.visible)assert.deepEqual(observed.root,message.pose.at)
    if(repeated){
      assert.deepEqual(observed,previous)
      ignored++
    }else{
      deliveries.push([i,r.commandId,r.revision,r.activity,first,observed.visible,observed.root,observed.bones])
      if(r.activity==='recover'){
        assert(r.redirected)
        assert.equal(r.place,r.fallback)
        if(i===0){
          assert(first)
          assert.equal(current.activity,'work')
          assert.equal(current.place,r.destination)
          assert(!next.places.find(p=>p.id===r.destination).open)
          assert.notDeepEqual(previous.root,observed.root)
          assert(!mount.parent.children.some(p=>p.visible&&p.position.toArray().every((v,j)=>v===previous.root[j])))
          assert(![...street.routines.values()].some(slot=>slot.entry.routine.place===r.destination))
        }
        diversions.push({id:r.commandId,first,from:previous.root,to:observed.root,place:r.place})
      }
      if(r.commandId===progress?.pending.command.id){
        assert.equal(i,0)
        assert(first)
        assert.deepEqual(current,state.routines.find(p=>p.resident===entry.id))
        assert.equal(current.activity,'rest')
        assert.equal(digest(result),progress.calculated)
        assert.equal(r.revision,state.revision+1)
        assert.equal(next.history.filter(row=>row.receipt.commandId===r.commandId).length,1)
        assert.equal(result.events.length,1)
        resumed={id:r.commandId,history:digest(state.history),last:digest(current),revision:r.revision}
      }
    }
    if(i===0||i===19||r.activity==='recover'){
      assert.equal(live[i].publish(next,true),message)
      assert.deepEqual(read(i),observed)
      ignored++
    }
    return {message,observed}
  }
  function interrupt(state,pending,result){
    const last=local(0).entry.routine
    assert.equal(last.activity,'rest')
    assert.deepEqual(last,state.history[last.revision-1].receipt)
    assert.equal(state.history.length,160)
    assert.equal(result.next.history.length,state.history.length+1)
    assert(!state.history.some(h=>h.receipt.commandId===pending.command.id))
    const before=read(0)
    live[0].publish(state,true)
    assert.deepEqual(read(0),before)
    cut={id:pending.command.id,history:digest(state.history),last:digest(last),revision:state.revision}
  }
  function close(){
    for(const owner of owners)owner.exit()
  }
  function finish(state,report){
    const before=people.map((_,i)=>read(i))
    for(const owner of owners){
      assert(owner.exit())
      assert.equal(owner.exit(),false)
    }
    for(const handle of handles)handle.retired(state)
    assert.deepEqual(people.map((_,i)=>read(i)),before)
    assert.equal(street.routines.size,20)
    assert.equal(handles.length,22)
    assert.equal(deliveries.length,report.commands+(progress?20:0))
    assert.equal(new Set(deliveries.map(row=>row[1])).size,deliveries.length)
    assert.equal(diversions.length,progress?2:0)
    assert.equal(deliveries.filter(row=>row[1]===progress?.pending.command.id).length,Number(!!progress))
    const counts=people.map((_,i)=>deliveries.filter(row=>row[0]===i).length)
    report.release={updates:deliveries.length,first:deliveries.filter(row=>row[4]).length,
      counts,trace:digest(deliveries),closed:handles.length,stale,ignored,diversions,cut,resumed}
  }
  return {publish,interrupt,finish,close}
}
