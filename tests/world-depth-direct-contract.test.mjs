import test from 'node:test'
import assert from 'node:assert/strict'
import {viewWorldKey} from '../Elsewhere/app/view-link.js'
import {World} from '../Elsewhere/src/world.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {activateScene} from '../src/world-depth/direct/contract.js'
import {stationBinding,saveStation} from '../src/world-depth/id/client/station.js'
import {validateLocalCheckpoint} from '../src/survivor-save.js'
import {gameFormat} from '../src/saves.js'
import {monorailSchedule,trainPosition} from '../src/monorail.js'
import {add,dist,heading,sub,tile} from '../src/geo.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {changeLevel,departures,arrival} from '../src/transit.js'
import {chooseSpawn} from '../src/spawn.js'
import {saveWorld,restoreWorld} from '../Elsewhere/src/saves.js'

const pair={game:gameFormat,atlas:GENERATOR_ID,pin:GENERATOR_ID,generator:GENERATOR_ID}
const xyz=(p,y)=>[p[0],y,p[1]]
const copy=x=>JSON.parse(JSON.stringify(x))
const compare=(a,b)=>a.id<b.id?-1:a.id>b.id?1:0
const initial=28860000
function bindings(world,reverse){
  const line=world.cityLevels().slice()
  if(reverse)line.reverse()
  const guide=line.filter(f=>f.transit?.kind==='guideway').sort(compare)[0]
  const train=trainPosition(monorailSchedule(guide),0)
  assert(train.stopped)
  const station=line.find(f=>f.id===train.from.id&&f.transit?.kind==='station')
  const lift=line.filter(f=>f.stationId===station.id&&f.transit?.kind==='lift'&&
    f.transit.levels.some(x=>x.level===station.stratum.level)).sort(compare)[0]
  const direct=stationBinding(world,station,line,'atlas').receipt
  const alias=stationBinding(world,lift,line,'atlas').receipt
  assert.equal(alias.canonicalRole,direct.role)
  assert.equal(alias.entity,direct.entity)
  assert.notEqual(alias.progressKey,direct.progressKey)
  const plan={version:1,key:direct.planKey,seed:world.seed,bindings:saveStation(alias).bindings}
  if(reverse)plan.bindings.reverse()
  return {station,lift,direct,alias,guide,train,plan}
}

function projected({schema,planKey,role,canonicalRole,entity,siteId,slot,level,at}){
  return {schema,planKey,role,canonicalRole,entity,siteId,slot,level,at}
}
function observedCall(scene,access){
  const {plan,direct,alias,guide}=scene
  const {approach,cast,terrain,visible,safe}=access
  const planKey=plan.key,actor=cast[0]+'/host'
  const state={schema:1,planKey,actor,payer:actor,owner:actor,epoch:0,revision:0,tick:0,
    gameMs:28800000,active:[],recent:[],history:[]}
  function offer(receipt,variant){
    const input={variant,trigger:receipt.role,cast,window:{startMs:initial,endMs:initial+30000},
      exclusionM:75,cooldownMs:10000,cancel:'release'}
    return {input,binding:projected(receipt),terrain,allowedTerrain:['platform'],visible,safe,
      kind:'lead',vehicles:[guide.id]}
  }
  const offers=[offer(alias,'help-out'),offer(direct,'meet')]
  const input=offers[1].input
  const command={id:'meet',actor,payer:actor,world:planKey,kind:'activateScene',target:direct.siteId,
    revision:0,tick:600,action:'activate',payload:input}
  const clock={planKey,tick:600,gameMs:initial,phase:'step'}
  const reached={siteId:direct.siteId,entity:direct.entity,level:direct.level,at:direct.at}
  const survey={pair,plan,access:{planKey,from:approach.to,reached:[reached]}}
  const context={authority:'host',actor,payer:actor,owner:actor,epoch:0,phase:'commit',clock,command,
    approach,offers,busy:[],closed:[],survey}
  return {state,input,context}
}
function denied({state,input,context},reason,field){
  const before=copy({state,input,context})
  const result=activateScene(state,input,context)
  assert.equal(result.next,state)
  assert.deepEqual(result,{ok:false,next:state,events:[],reason,receipt:{field}})
  assert.deepEqual({state,input,context},before)
  return reason
}

function checkSites(packet){
  const noProof=copy(packet)
  delete noProof.context.survey
  denied(noProof,'missing_survey','context.survey')
  const moved=copy(packet)
  moved.context.offers[1].binding.at[0]+=1
  denied(moved,'binding_conflict','context.offers[1].binding.at')
  const unknown=copy(packet)
  unknown.context.survey.plan.bindings=unknown.context.survey.plan.bindings.filter(row=>!row.aliasOf)
  denied(unknown,'missing_required_role','context.offers[0].binding.role')
  const previous=copy(packet)
  previous.context.survey.access.from[0]+=1
  denied(previous,'stale_approach','context.survey.access.from')
  const closed=copy(packet)
  closed.context.survey.access.reached=[]
  denied(closed,'unreachable_endpoint','context.offers[1].binding.siteId')
  for(const key of ['level','entity','siteId','at']){
    const stale=copy(packet),endpoint=stale.context.survey.access.reached[0]
    if(key==='at')endpoint.at[1]++
    else endpoint[key]+=1
    denied(stale,'unreachable_endpoint','context.offers[1].binding.siteId')
  }
  const wrongPair=copy(packet)
  wrongPair.context.survey.pair.pin+='-stale'
  denied(wrongPair,'version_conflict','context.survey.pair')
}

// Approach the generated lift on foot, use its doors, and take a ticket
// from the loaded platform. The two offers reserve one physical platform.
function visit(world,reverse,saved){
  const scene=bindings(world,reverse)
  const {station,guide,train,lift,direct,alias}=scene
  const target=station.transit.entry
  const point=add(target,lift.transit.u,4)
  const start={...chooseSpawn(world,4,point),seed:world.seed}
  const reopened=saved&&new Game(start,{mode:'explore',nonce:4,testKit:false,
    saved:validateLocalCheckpoint(copy(saved),world.seed)})
  const g=new Game(start,{mode:'explore',nonce:4,testKit:false})
  const land=new Land(world),keys=new Set()
  const up=lift.transit.levels.find(level=>level.level===direct.level)
  for(const p of [start.p,target,lift.p[0],up.p]){
    const ij=p.map(tile),key=ij.join(':')
    if(!keys.has(key)){
      keys.add(key)
      const sector=land.generate(...ij,0)
      if(reopened)reopened.integrate(structuredClone(sector))
      g.integrate(sector)
    }
  }
  g.readyAtSpawn(false,true)
  const from=xyz(g.p,g.y)
  const path=[]
  const sight=g.space.cast(g.p,g.y+1.23,target,g.space.height(target)+1.29,.04)
  while(dist(g.p,target)>.1&&path.length<240){
    g.camYaw=heading(sub(target,g.p))
    g.walk({w:true,a:false,s:false,d:false},1/60)
    assert(!g.air&&!g.swimming&&g.space.get(g.p)&&!g.space.solid(g.p,g.y,.33))
    path.push(xyz(g.p,g.y))
  }
  assert(path.length&&dist(g.p,target)<=.1)
  const approach={from,to:xyz(g.p,g.y)}
  g.updateContext()
  const visible=sight>=.99&&g.prompt?.action==='transit'&&g.prompt.item.id===lift.id
  assert(visible,'street portal is visible and offers transit')
  const fixture=g.prompt.item
  assert.equal(fixture.level,0)
  const stopBeforeLift=copy(g.snapshot())
  const enter=changeLevel(g,fixture,direct.level)
  const safe=enter&&dist(g.p,up.p)<.01&&g.y===up.y&&!g.space.solid(g.p,g.y,.33)
  assert(safe,'generated platform landing is clear')
  const terrain=world.cityLevels().find(f=>f.transit?.kind==='platform'&&f.transit.station===direct.siteId)
    .tags.public_transport
  const panels=[]
  g.onPanel=(name,item)=>panels.push({name,item})
  g.interact()
  assert.equal(panels.length,1)
  assert.equal(panels[0].name,'departures')
  const landing=panels[0].item
  assert.equal(landing.id,lift.id)
  assert.equal(landing.level,direct.level)
  const board=departures(world,landing)
  assert.equal(board.id,direct.siteId)
  const trip=board.trips.find(t=>t.id===train.to.id)
  assert.equal(trip.line,guide.id)
  assert.equal(trip.origin,direct.siteId)
  assert.deepEqual(trip.boarding.roleClaim.receipt,alias)
  assert.deepEqual(arrival(world,trip),train.to.entry)
  assert(trip.metres>0)
  assert(g.partner?.id&&g.partner.health>0&&!g.partner.ride)
  const cast=[g.partner.id]
  const packet=observedCall(scene,{approach,cast,terrain,visible,safe})
  const route={seed:world.seed,name:station.transit.name,planKey:direct.planKey,at:direct.at,
    street:fixture.id,station:direct.role,cast,vehicle:guide.id,approach,steps:path.length,sight,
    arrival:xyz(g.p,g.y),terrain,landing:landing.level,trip:trip.id,metres:trip.metres}
  if(reopened){
    reopened.readyAtSpawn(true)
    reopened.updateContext()
    assert.deepEqual(reopened.p,saved.p)
    assert.equal(reopened.partner.id,cast[0])
    assert.equal(reopened.prompt.action,'transit')
    const gate=reopened.prompt.item
    assert.equal(gate.id,fixture.id)
    assert.equal(gate.level,0)
    assert(changeLevel(reopened,gate,direct.level))
    assert.deepEqual(xyz(reopened.p,reopened.y),route.arrival)
    reopened.updateContext()
    const same=departures(world,reopened.prompt.item).trips.find(t=>t.id===trip.id)
    assert.deepEqual(same,trip)
    assert.deepEqual(arrival(world,same),train.to.entry)
  }
  // Retain the current floor until after the offer is inspected. Losing
  // this sector invalidates the clearance even with the same saved ticket.
  function close(){
    assert(changeLevel(g,landing,0))
    g.updateContext()
    const door=g.prompt.item
    assert.equal(door.id,fixture.id)
    assert(g.space.get(up.p))
    const before=xyz(g.p,g.y)
    g.unload(g.space.get(up.p).key)
    assert(!g.space.get(up.p))
    const blocked=!changeLevel(g,door,direct.level)
    assert(blocked)
    assert.deepEqual(xyz(g.p,g.y),before)
    return blocked?[station.id]:[]
  }
  return {packet,route,close,stopBeforeLift}
}

function reserve(packet){
  const {state,input,context}=packet
  const before=copy(packet)
  const offer=activateScene(state,input,{...context,phase:'inspect'})
  assert(offer.ok,offer.reason)
  assert.equal(offer.next,state)
  assert.deepEqual(offer.events,[])
  const other=context.offers[0].input
  const alternate={...context,command:{...context.command,id:'rival',payload:other}}
  const solo=activateScene(state,other,{...alternate,offers:[context.offers[0]]})
  assert(solo.ok,solo.reason)
  assert.equal(solo.receipt.trigger,other.trigger)
  denied({state,input:other,context:alternate},'role_priority','input.trigger')
  const a=activateScene(state,input,context)
  assert.deepEqual(activateScene(state,input,{...context,offers:[...context.offers].reverse()}),a)
  assert.deepEqual(a.receipt,offer.receipt)
  assert.deepEqual(a.events.map(e=>e.kind),['reserved'])
  assert.deepEqual(a.next.active.map(r=>[r.cast,r.vehicles]),[[input.cast,context.offers[1].vehicles]])
  assert.deepEqual(packet,before)
  return a
}
function terminal(state,input,context,id,action,closed=[]){
  const {survey,...request}=context
  return {...request,offers:[],closed,
    command:{...context.command,id,action,revision:state.revision,payload:input}}
}
function again(state,input,context,id,dt=0){
  const tick=context.clock.tick+dt/100
  return {...context,clock:{...context.clock,gameMs:initial+dt,tick},
    offers:[{...context.offers[1],input}],command:{...context.command,id,payload:input,revision:state.revision,tick}}
}
function replay(state,input,context,receipt){
  const result=activateScene(state,input,context)
  assert(result.ok,result.reason)
  assert.equal(result.next,state)
  assert.deepEqual(result.events,[])
  assert.deepEqual(result.receipt,receipt)
}
async function schedule(seed,reverse){
  const world=new World(seed,{cacheScale:.05})
  const {packet,route,close,stopBeforeLift}=visit(world,reverse)
  checkSites(packet)
  const start=reserve(packet),{input,context}=packet
  const occupied=copy(packet)
  occupied.context.busy=[route.vehicle]
  denied(occupied,'resource_busy','context.busy')
  const other=copy(packet)
  other.context.busy=input.cast
  denied(other,'resource_busy','context.busy')
  const state=copy(start.next),closed=close()
  const rejected=terminal(state,input,context,'complete','complete',closed)
  denied({state,input,context:rejected},'unsafe_completion','context.command.action')
  const ending=terminal(state,input,context,'close','close',closed)
  const released=activateScene(state,input,ending)
  assert(released.ok,released.reason)
  assert.deepEqual([released.next.active,released.next.recent],[[],[]])
  assert.deepEqual(released.events.map(e=>[e.kind,e.cast,e.vehicles]),[['closed',input.cast,[route.vehicle]]])
  replay(released.next,input,ending,released.receipt)

  // The atlas save transports the game snapshot and the DIRECT checkpoint
  // side by side. A restored offer must be resolved against fresh sectors.
  const progress={incident:released.next,survivor:stopBeforeLift}
  const file=await saveWorld(world,{progress})
  const restored=await restoreWorld(file,{cacheScale:.05})
  assert.deepEqual(restored.progress,progress)
  const fresh=visit(restored.world,!reverse,restored.progress.survivor)
  assert.deepEqual(fresh.route,route)
  assert.deepEqual(reserve(fresh.packet),start)
  const prior=restored.progress.incident
  replay(prior,input,fresh.packet.context,start.receipt)
  replay(prior,input,ending,released.receipt)
  // Reassigning the entire restored request must still disagree with its original intent.
  for(const [field,key] of [['payer','payer'],['planKey','world']]){
    const reassigned=copy({state:prior,input,context:ending})
    const replacement=field==='payer'?prior.payer+'/other':viewWorldKey(seed==='0'?'00':'0')
    reassigned.state[field]=replacement
    reassigned.context.command[key]=replacement
    if(field==='payer')reassigned.context.payer=replacement
    else reassigned.context.clock.planKey=replacement
    denied(reassigned,'invalid_history','state.history')
  }
  const live=fresh.packet.context
  const reenter=again(prior,input,live,'reopen')
  const opened=activateScene(prior,input,reenter)
  assert(opened.ok,opened.reason)
  const end=terminal(opened.next,input,live,'decline','decline')
  const declined=activateScene(opened.next,input,end)
  assert(declined.ok,declined.reason)
  assert.equal(declined.next.recent[0].untilMs,initial+input.cooldownMs)
  const next={...input,variant:'escort'}
  const waiting=again(declined.next,next,live,'try',input.cooldownMs-100)
  denied({state:declined.next,input:next,context:waiting},'cooldown','state.recent')
  const later=again(declined.next,next,live,'return',input.cooldownMs)
  const result=activateScene(copy(declined.next),next,later)
  assert(result.ok,result.reason)
  assert.equal(result.receipt.variant,'escort')
  assert.deepEqual(result.next.recent,[])
  assert.equal(result.next.active.length,1)
  assert.deepEqual(result.events.map(e=>[e.kind,e.vehicles,e.cast]),[['reserved',[route.vehicle],input.cast]])
  replay(result.next,next,later,result.receipt)
  replay(result.next,input,context,start.receipt)
  return {packet,report:{route,first:start.receipt,released:released.events,restored:opened.receipt,
    quietUntil:declined.next.recent[0].untilMs,later:result.receipt,receipts:result.next.history.map(row=>row.receipt)}}
}

test('real lift and station compete for one shuttle, release on closure and admit a later visit',async t=>{
  const previous=new Map()
  for(const order of [['0','00'],['00','0']]){
    for(const seed of order){
      const {packet,report}=await schedule(seed,order[0]==='00')
      if(previous.has(seed))assert.deepEqual(report,previous.get(seed).report)
      else previous.set(seed,{packet,report})
      t.diagnostic('DIRECT_NATIVE '+JSON.stringify({order,report}))
    }
  }
  const [{packet:first,report:a},{packet:second,report:b}]=previous.values()
  assert.notEqual(a.route.planKey,b.route.planKey)
  assert.notDeepEqual(a.route.at,b.route.at)
  for(const [local,foreign] of [[first,second],[second,first]]){
    const mixed=copy(local)
    mixed.context.offers[1].binding=foreign.context.offers[1].binding
    denied(mixed,'wrong_world','context.offers[1].binding.planKey')
    mixed.context.offers[1].binding={...mixed.context.offers[1].binding,planKey:local.state.planKey}
    denied(mixed,'binding_conflict','context.offers[1].binding.entity')
    const moved=copy(local)
    moved.context.survey.access=foreign.context.survey.access
    denied(moved,'wrong_world','context.survey.access.planKey')
  }
})
