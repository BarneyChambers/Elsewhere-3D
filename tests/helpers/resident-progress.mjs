import assert from 'node:assert/strict'
import {chooseRoutine} from '../../src/world-depth/life/contract.js'
import {progressChooseRoutine} from '../../src/world-depth/life/client/progress.js'

const idle={ok:false,status:'idle',events:[],reason:null,view:null,cosmetic:false}
const pending={...idle,status:'pending'}
const superseded={...idle,status:'superseded',reason:'superseded',receipt:{field:'request'}}
const hidden={...idle,status:'rejected',reason:'hidden',receipt:{field:'visibility'}}
const copy=structuredClone

// Compare the progress projections with the existing visibility oracle. Keep
// all actual scene updates on the normal StreetActors and fitted avatar path.
export function residentProgress(street,local,read,people,digest,progress){
  const humans=people.map(({entry:e},i)=>({...local(i),access:{planKey:e.planKey,resident:e.id,
    generation:e.generation,ownerId:null,local:{},owner:{}}}))
  const fits=people.map(({entry:e})=>[e.mount,e.avatar.body,e.avatar.pose.skeleton,e.mixer])
  const last=[],rows=people.map(()=>[]),promotions=[],diversions=[],replays=[],denials=[]
  const counts={idle:0,pending:0,resolved:0,rejected:0,superseded:0}
  let cut,resumed,unloaded=0
  function ask(i,state,request,reply,reader,paint){
    const result=progressChooseRoutine(humans[i],state,request,reply,reader,paint)
    assert(Object.hasOwn(counts,result.status))
    counts[result.status]++
    assert.deepEqual(result.events,[])
    return result
  }
  function denial(i,state,ctx,owner){
    const access=humans[i].access
    const before=read(i),history=digest(state)
    const response={context:copy(ctx),result:owner}
    assert.equal(owner.next,state)
    const correct={...hidden,reason:'incompatible_role',receipt:{field:'input.purpose'},action:{kind:'choose_visit'}}
    for(let attempt=0;attempt<2;attempt++){
      assert.deepEqual(ask(i,state,ctx,response,access.owner),correct)
      assert.deepEqual(ask(i,state,ctx,response,access.local),hidden)
      assert.deepEqual(ask(i,state,ctx,response,{}),hidden)
    }
    assert.deepEqual(read(i),before)
    assert.equal(digest(state),history)
    denials.push([ctx.command.id,correct.reason,correct.receipt.field,correct.action.kind])
  }
  function preview(i,state,ctx,result,clock){
    const {entry,access}=humans[i]
    if(access.ownerId===null)access.ownerId=state.owner
    assert.equal(access.ownerId,state.owner)
    const before=read(i),prior=entry.routine
    const answer={context:copy(ctx),result}
    const due={frame:clock.tick+4,previous:clock.tick,interval:4}
    const held={...due,frame:clock.tick+3}
    const request=(reply,reader,paint=held)=>ask(i,state,ctx,reply,reader,paint)
    assert.deepEqual(ask(i,state,null,null,access.local),idle)
    assert.deepEqual(request(null,access.local),pending)
    if(i===1&&!entry.routine&&street.routines.size===1){
      const {mount,avatar,mixer}=humans[0].entry
      const swapped={...humans[i],entry:{...entry,mount,avatar,mixer}}
      assert.equal(street.requestRoutine(swapped,state,ctx),false)
      assert.equal(street.presentRoutine(swapped,state,result,ctx).reason,'stale_rig')
      assert.equal(street.routines.size,1)
    }
    const outgoing=copy(ctx)
    assert.equal(street.requestRoutine(humans[i],state,outgoing),true)
    outgoing.command.payload.route=[]
    outgoing.clock.gameMs++
    // The host kept the dispatched command. Neither the caller's later edit
    // nor the incoming envelope gets to select the active request.
    const view=(reply,reader,paint=held)=>street.routineProgress(humans[i],state,reply,reader,paint)
    assert.deepEqual(view(null,access.local),pending)
    assert.deepEqual(view({context:outgoing,result},access.local),superseded)
    const owner=request(answer,access.owner,due)
    const shared=request(answer,undefined,due)
    const place=request(answer,access.local)
    assert.deepEqual(view(answer,access.local),place)
    assert.deepEqual(view(answer,access.owner,due),owner)
    assert.deepEqual(view(answer,copy(access.owner),due),shared)
    assert.equal(owner.status,'resolved')
    assert.equal(owner.cosmetic,false)
    assert.equal(owner.view.receipt.revision,result.receipt.revision)
    assert.equal(place.cosmetic,false)
    assert.equal(shared.cosmetic,false)
    const sample=request(answer,access.local,due)
    assert.deepEqual(sample,{...place,cosmetic:ctx.tier==='near'})
    if(ctx.tier==='far')assert.deepEqual(place,hidden)
    else assert.equal(place.status,'resolved')
    if(i===0||i===19){
      for(const impostor of [copy(access.owner),copy(access.local),humans[(i+1)%20].access.local,
                             {owner:state.owner,authority:'host'}]){
        assert.deepEqual(request(answer,impostor,due),shared)
      }
      for(const budget of [{...due,interval:0},{...due,previous:due.frame+1},{...due,frame:-1}]){
        assert.deepEqual(request(answer,access.local,budget),place)
      }
      const stale={...ctx,generation:ctx.generation-1}
      assert.deepEqual(ask(i,state,stale,answer,access.owner),superseded)
      const other={...ctx,binding:{...ctx.binding,entity:humans[(i+1)%20].entry.id}}
      assert.deepEqual(ask(i,state,other,answer,access.owner),superseded)
      for(const context of [stale,other,{...ctx,clock:{...ctx.clock,gameMs:ctx.clock.gameMs+100}},
        {...ctx,command:{...ctx.command,payload:{...ctx.command.payload,route:[]}}}]){
        assert.deepEqual(request({context,result},access.owner),superseded)
      }
      const forged={...result,receipt:{...result.receipt,resident:humans[(i+1)%20].entry.id}}
      assert.deepEqual(request({context:ctx,result:forged},access.local),hidden)
    }
    const earlier=last[i]
    if(earlier&&earlier.context.command.id!==ctx.command.id){
      assert.deepEqual(request(earlier,access.owner),superseded)
      if(ctx.command.id.endsWith('-near/'+i)){
        assert.equal(earlier.context.tier,'far')
        assert.equal(street.requestRoutine(humans[i],state,earlier.context),false)
        assert.deepEqual(view(answer,access.local),place)
        assert.equal(earlier.context.clock.gameMs,ctx.clock.gameMs)
        for(const order of [[earlier,answer],[answer,earlier]]){
          const statuses=[]
          let eligible
          for(const reply of order){
            const response=request(reply,access.local)
            assert.deepEqual(view(reply,access.local),response)
            statuses.push(response.status)
            if(reply===earlier)assert.deepEqual(response,superseded)
            else eligible=response
          }
          assert.deepEqual(eligible,place)
          promotions.push([entry.id,statuses,place.view.placement.x,place.view.placement.z])
        }
      }
    }
    if(ctx.command.id===progress?.pending.command.id){
      assert.deepEqual(ctx,progress.pending)
      assert.equal(state.revision,160)
      assert.equal(result.receipt.revision,161)
      assert.equal(prior.activity,'rest')
      assert.equal(digest(result),progress.calculated)
      assert.equal(result.events.length,1)
      assert.equal(result.next.history.filter(row=>row.receipt.commandId===ctx.command.id).length,1)
      resumed={id:ctx.command.id,history:digest(state.history),last:digest(prior),
        clock:progress.clock.tick,requested:ctx.clock.gameMs,calculated:digest(result)}
      assert.equal(clock.gameMs,ctx.clock.gameMs)
    }
    assert.deepEqual(read(i),before)
    assert.equal(entry.routine,prior)
    return {answer,owner,local:place,shared,before,earlier}
  }
  function installed(i,value,seen){
    const {entry:e,access}=humans[i]
    const {answer,owner,local:place,shared,before,earlier}=value
    const {result,context}=answer
    const {receipt:r,next}=result
    const [mount,body,skeleton,mixer]=fits[i]
    assert.equal(street.routines.get(e.id).entry,e)
    assert.equal(e.mount,mount)
    assert.equal(e.avatar.body,body)
    assert.equal(e.avatar.pose.skeleton,skeleton)
    assert.equal(e.mixer,mixer)
    assert.equal(mount.parent,street.routineView.scene)
    assert.equal(mount.parent.children.length,20)
    assert.deepEqual(e.routine,r)
    assert.equal(mount.visible,place.status==='resolved')
    if(place.ok){
      const {x,z,clip,heading}=place.view.placement
      assert.deepEqual([seen.root[0],seen.root[2]],[x,z])
      assert.equal(mount.rotation.y,heading)
      assert(mixer.clipAction(e.clips[clip]).isRunning())
      if(r.activity==='recover'&&result.events.length){
        assert.equal(r.place,r.fallback)
        assert.equal(r.redirected,true)
        assert.notDeepEqual(seen.root,before.root)
        assert(!mount.parent.children.some(p=>p.visible&&p.position.toArray().every((v,j)=>v===before.root[j])))
        assert(![...street.routines.values()].some(slot=>slot.entry.routine.place===r.destination))
        diversions.push({id:r.commandId,from:before.root,to:seen.root,place:r.place})
      }
    }
    if(earlier&&earlier.context.command.id!==r.commandId){
      assert.deepEqual(ask(i,next,context,earlier,access.local),superseded)
      assert.deepEqual(ask(i,next,earlier.context,earlier,access.owner),superseded)
    }
    assert.deepEqual(read(i),seen)
    rows[i].push({id:r.commandId,owner,local:place,shared,actor:digest(seen),published:result.events.length})
    last[i]=answer
  }
  function replay(state){
    const {context}=last[0]
    const before=read(0)
    const result=chooseRoutine(state,context.command.payload,context)
    assert.equal(result.next,state)
    assert.deepEqual(result.events,[])
    assert(result.receipt.revision<state.revision)
    const delivery=ask(0,state,context,{context:copy(context),result},humans[0].access.owner)
    assert.deepEqual(delivery,rows[0].at(-1).owner)
    assert.deepEqual(read(0),before)
    replays.push([result.receipt.revision,state.revision])
  }
  function interrupt(state,clock,ctx,proposal){
    const {entry,access}=humans[0],before=read(0)
    assert.equal(state.history.length,160)
    assert.equal(entry.routine.activity,'rest')
    assert.deepEqual(ask(0,state,ctx,null,access.local),pending)
    assert.deepEqual(ask(0,state,ctx,last[0],access.owner),superseded)
    assert.deepEqual(read(0),before)
    assert(!state.history.some(row=>row.receipt.commandId===ctx.command.id))
    assert.equal(street.requestRoutine(humans[0],state,ctx),true)
    assert.deepEqual(street.routineProgress(humans[0],state,last[0],access.owner),superseded)
    assert.deepEqual(street.routineProgress(humans[0],state,null,access.local),pending)
    cut={id:ctx.command.id,history:digest(state.history),last:digest(entry.routine),
      clock:clock.tick,requested:ctx.clock.gameMs,calculated:digest(proposal)}
  }
  function retired(i,state){
    const human=humans[i]
    const {access}=human
    const {context}=last[i]
    const result=chooseRoutine(state,context.command.payload,context)
    assert.deepEqual(street.routineProgress(human,state,null,access.owner),idle)
    for(const reader of [access.local,access.owner,undefined]){
      assert.deepEqual(street.routineProgress(human,state,{context,result},reader),superseded)
    }
    assert.equal(street.requestRoutine(human,state,context),false)
    assert.equal(street.routineOwners.has(human.entry),false)
  }
  function finish(state,report){
    assert.equal(street.routines.size,0)
    let retainedRequestViews=0
    for(const [i,{entry,access}] of humans.entries()){
      assert.equal(entry.mount.parent,null)
      assert.equal(entry.mount.visible,false)
      retired(i,state)
      // The runtime clears its request at unload. A queued completion must
      // not resurrect the old projection even with its original reader.
      assert.deepEqual(ask(i,state,null,last[i],access.local),superseded)
      assert.deepEqual(ask(i,state,null,null,access.owner),idle)
      // Observation only. Deliberately keeping an active request is not the
      // unload protocol. Measure how much the host must invalidate itself.
      const {context}=last[i]
      const result=chooseRoutine(state,context.command.payload,context)
      assert.equal(result.next,state)
      assert.deepEqual(result.events,[])
      if(ask(i,state,context,{context,result},access.local).ok)retainedRequestViews++
      assert.equal(entry.mount.parent,null)
      unloaded++
      const frames=report.visibility.people[i].frames
      assert.equal(frames.length,rows[i].length)
      for(const [j,row] of rows[i].entries()){
        const frame=frames[j]
        assert.equal(frame.id,row.id)
        assert.equal(frame.pose,row.actor)
        for(const key of ['owner','shared','local']){
          const projection=frame.views[key]
          if(projection.ok)assert.deepEqual(row[key],{ok:true,status:'resolved',events:[],reason:null,view:projection,cosmetic:false})
          else assert.deepEqual(row[key],hidden)
        }
      }
    }
    assert(Object.values(counts).every(value=>value>0))
    assert.equal(promotions.length,40)
    assert.equal(diversions.length,progress?2:0)
    assert.equal(denials.length,1)
    const flat=rows.flat()
    assert.equal(flat.filter(row=>row.published).length,report.commands)
    report.progressProof={counts,cut,resumed,unloaded,retainedRequestViews,diversions,denials,promotions:promotions.length,
      orders:promotions.slice(0,2),replays,visibleHeld:flat.filter(row=>row.local.ok).length,
      trace:digest(rows),access:digest(report.visibility.summary),people:rows.map(list=>list.length)}
  }
  return {denial,preview,installed,replay,interrupt,retired,finish}
}
