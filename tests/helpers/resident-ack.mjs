import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {EventEmitter} from 'node:events'
import {Scene} from 'three'
import {saveWorld,restoreWorld} from '../../Elsewhere/src/index.js'
import {StreetNetwork,streetTiles} from '../../Elsewhere/src/traffic-network.js'
import {advanceCalendar} from '../../src/world-depth/clock/contract.js'
import {chooseRoutine} from '../../src/world-depth/life/contract.js'
import {intentChooseRoutine} from '../../src/world-depth/life/client/intent.js'
import {releaseChooseRoutine} from '../../src/world-depth/life/client/release.js'
import {StreetActors} from '../../src/street-actors.js'

// Reproduce the admitted step used to issue the next morning's commute.
// Leave the sleeping cohort's own clock and its pre-acceptance save alone.
function atAcceptance(clock,gameMs){
  if(clock.gameMs===gameMs)return clock
  const {actor,payer,owner,epoch,mode,target,role,planKey,revision}=clock
  const tick=clock.tick+(gameMs-clock.gameMs)/100
  const payload={tick,gameMs,phase:'step',mode,events:[],paused:false}
  const step=advanceCalendar(clock,payload,{actor,payer,owner,epoch,authority:'host',
    binding:{schema:1,planKey,role,entity:target},phase:'commit',admitted:tick-clock.tick,allowSkip:false,
    command:{id:'calendar-'+(revision+1),world:planKey,actor,payer,kind:'advanceCalendar',target,
      revision,tick:clock.tick,payload}})
  assert.equal(step.ok,true,step.reason)
  assert.equal(step.next.gameMs,gameMs)
  assert.equal(step.next.tick,tick)
  return step.next
}

// The save contains the host's accepted command, not an already delivered
// notification. Never mutate the live test scene or borrow its rig on reopen.
export async function residentAck({world,state,clock,proposal,pending,fit,local,digest}){
  const prior=local(0),lastShown=prior.entry.routine
  const {next,receipt,events}=proposal
  const {id,payload}=pending.command
  assert.equal(state.revision,160)
  assert.equal(lastShown.activity,'rest')
  assert.deepEqual(lastShown,state.history[lastShown.revision-1].receipt)
  assert.equal(next.revision,state.revision+1)
  assert.deepEqual(next.history.slice(0,-1),state.history)
  assert.equal(receipt.commandId,id)
  assert.equal(receipt.tier,'far')
  assert.equal(receipt.activity,'travel')
  assert.equal(events.length,1)
  assert.equal(events[0].cause,id)
  const ack=intentChooseRoutine(state,payload,pending,pending,proposal)
  assert.equal(ack.status,'acknowledged')
  assert.equal(ack.dispatch,false)
  assert.deepEqual(ack.events,[])
  assert.deepEqual(ack.receipt,receipt)
  const before=digest([state,clock,proposal,pending,lastShown])
  const acceptedClock=atAcceptance(clock,pending.clock.gameMs)
  const saved=await saveWorld(world,{progress:{state:next,clock:acceptedClock,
    request:ack.presentation,lastReceipt:ack.receipt,lastShown,event:events[0]}})
  assert.equal(prior.entry.routine,lastShown)
  assert(!state.history.some(row=>row.receipt.commandId===id))
  const restored=await restoreWorld(saved,{cacheScale:.08})
  const progress=restored.progress
  const {state:accepted,request,lastReceipt}=progress
  assert.notEqual(restored.world,world)
  assert.equal(restored.world.seed,world.seed)
  assert.equal(restored.world.generatorId,world.generatorId)
  assert.deepEqual(progress.clock,acceptedClock)
  assert.equal(progress.clock.gameMs,lastReceipt.gameMs)
  assert.deepEqual(accepted,next)
  assert.deepEqual(request,pending)
  assert.deepEqual(progress.event,events[0])
  assert.deepEqual(progress.lastShown,lastShown)
  assert.deepEqual(lastReceipt,accepted.history.at(-1).receipt)
  assert.deepEqual(lastReceipt,receipt)
  assert.equal(accepted.history.filter(row=>row.receipt.commandId===id).length,1)
  const replay=()=>chooseRoutine(accepted,request.command.payload,request)
  const result=replay()
  assert(result.ok)
  assert.equal(result.next,accepted)
  assert.deepEqual(result.receipt,lastReceipt)
  assert.deepEqual(result.events,[])
  const reused=intentChooseRoutine(accepted,request.command.payload,request,request)
  assert.equal(reused.status,'reused')
  assert.equal(reused.dispatch,false)
  assert.deepEqual(reused.events,[])
  assert.deepEqual(reused.receipt,lastReceipt)
  assert.deepEqual(reused.presentation,request)

  // Regenerate the small patch under the saved travel edge in the reopened
  // world. The old graph supplies a survey point only, never the new lane.
  const focus=prior.network.edges.get(receipt.edge).from.p
  const network=new StreetNetwork()
  for(const {id,patch} of streetTiles(restored.world,focus))network.attach(id,patch)
  const edge=network.edges.get(lastReceipt.edge)
  assert(edge?.walk)
  assert.equal(edge.from.id,lastReceipt.from)
  assert.equal(edge.to.id,lastReceipt.to)
  const scene=new Scene(),street=new StreetActors({scene,origin:[0,0],quality:2},[])
  const owner=releaseChooseRoutine(),bus=new EventEmitter()
  const fitted=fit(accepted,0,scene)
  try{
    const {entry}=fitted
    assert.notEqual(entry.avatar,prior.entry.avatar)
    assert.equal(entry.id,prior.entry.id)
    assert.equal(fitted.look,digest(prior.entry.avatar.person))
    const access={resident:entry.id,planKey:entry.planKey,generation:entry.generation,
      ownerId:accepted.owner,owner:{},local:{}}
    const human={entry,world:restored.world,network,access}
    assert.equal(street.requestRoutine(human,accepted,request),true)
    assert.equal(street.routineProgress(human,accepted,null,access.owner).status,'pending')
    const packet={context:request,result}
    let listener,disposed=0
    const published=[]
    const session={
      actors:street,human,
      subscribe(fn){
        assert.equal(listener,undefined)
        listener=fn
        bus.on('accepted',fn)
        return ()=>bus.off('accepted',fn)
      },
      update(view){
        assert.deepEqual(view.events,[])
        assert.deepEqual(view.receipt,lastReceipt)
        assert.equal(view.pose.visible,false)
        assert.equal(view.pose.clip,'walk')
        const projection=street.routineProgress(human,accepted,packet,access.owner)
        assert.equal(projection.status,'resolved')
        assert.equal(projection.cosmetic,false)
        assert.deepEqual(projection.events,[])
        const {revision,resident,activity,redirected,shift}=lastReceipt
        assert.deepEqual(projection.view.receipt,{revision,resident,activity,redirected,shift})
        published.push(projection.view.receipt)
      },
      dispose(){
        assert.equal(bus.listenerCount('accepted'),0)
        assert.equal(++disposed,1)
      }
    }
    const {authority,actor,payer,phase,binding,generation}=request
    const scope={authority,actor,payer,owner:request.owner,phase,binding,generation,lastReceipt}
    const bad=releaseChooseRoutine(accepted,null,{...scope,lastReceipt:progress.lastShown},session,owner)
    assert.equal(bad.reason,'receipt_mismatch')
    assert.equal(bad.receipt.field,'context.lastReceipt')
    assert.equal(bad.next,accepted)
    assert.deepEqual(bad.events,[])
    assert.equal(bus.listenerCount('accepted'),0)
    const attached=releaseChooseRoutine(accepted,null,scope,session,owner)
    assert.equal(attached.ok,true,attached.reason)
    assert.equal(attached.receipt.revision,accepted.revision)
    assert.equal(bus.listenerCount('accepted'),1)
    assert.equal(street.routines.size,0)
    assert.equal(published.length,0)
    assert(bus.emit('accepted',accepted))
    assert.equal(published.length,1)
    const installed=street.routines.get(entry.id)
    assert.equal(installed.entry,entry)
    assert.deepEqual(entry.routine,lastReceipt)
    assert.equal(scene.children.length,1)
    assert.equal(entry.mount.parent,scene)
    assert.equal(entry.mount.visible,false)
    assert.equal(entry.avatar.pose.skeleton.bones.length,53)
    const retry=replay()
    assert.equal(retry.next,accepted)
    assert.deepEqual(retry.receipt,lastReceipt)
    assert.deepEqual(retry.events,[])
    assert(bus.emit('accepted',structuredClone(retry.next)))
    assert.equal(published.length,1)
    assert.equal(street.routines.size,1)
    assert.equal(street.routines.get(entry.id),installed)
    assert.equal(owner.exit(),true)
    assert.equal(owner.exit(),false)
    assert.equal(listener(accepted),null)
    assert.equal(bus.emit('accepted',accepted),false)
    assert.equal(published.length,1)
    assert.equal(disposed,1)
    assert.equal(street.releaseRoutine(entry),true)
    assert.equal(street.routines.size,0)
    assert.equal(scene.children.length,0)
    assert.equal(street.routineProgress(human,accepted,packet,access.owner).status,'superseded')
    assert.equal(await saveWorld(restored.world,{progress}),saved)
    assert.equal(digest([state,clock,proposal,pending,prior.entry.routine]),before)
    return {id,save:createHash('sha256').update(saved).digest('hex'),event:progress.event.id,
      previous:digest(lastShown),receipt:digest(lastReceipt),
      revision:accepted.revision,tick:progress.clock.tick,history:accepted.history.length,
      ownerEvents:events.length,redispatched:reused.dispatch,replayed:retry.events.length,
      published:published.length,listeners:bus.listenerCount('accepted'),disposed,remaining:street.routines.size}
  }finally{
    try{owner.exit()}finally{try{street.reset()}finally{fitted.close()}}
  }
}
