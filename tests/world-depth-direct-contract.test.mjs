import test from 'node:test'
import assert from 'node:assert/strict'
import {viewWorldKey} from '../Elsewhere/app/view-link.js'
import {World} from '../Elsewhere/src/world.js'
import {seedToken,fromSeedToken} from '../Elsewhere/src/world-depth/seed.js'
import {liveExample} from './survey-replay.mjs'
import original from '../src/world-depth/direct/examples.json' with {type:'json'}
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {activateScene} from '../src/world-depth/direct/contract.js'
import {stationBinding,saveStation} from '../src/world-depth/id/client/station.js'
import {readResolveRole} from '../Elsewhere/src/world-depth/id/owner/read.js'
import {resolveRole as lookup} from '../Elsewhere/src/world-depth/resolve.js'
import {validateLocalCheckpoint} from '../src/survivor-save.js'
import {gameFormat} from '../src/saves.js'
import {monorailSchedule,trainPosition} from '../src/monorail.js'
import {add,dist,heading,sub,tile} from '../src/geo.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {startTrainTrip,advanceTrainTrip,leaveTrainTrip} from '../src/train-trip.js'
import {changeLevel,departures,arrival,canTravel} from '../src/transit.js'
import {chooseSpawn} from '../src/spawn.js'
import {saveWorld,restoreWorld} from '../Elsewhere/src/saves.js'

const archive=liveExample(original)
const pair={game:gameFormat,atlas:GENERATOR_ID,pin:GENERATOR_ID,generator:GENERATOR_ID}
const xyz=(p,y)=>[p[0],y,p[1]]
const copy=x=>JSON.parse(JSON.stringify(x))
const compare=(a,b)=>a.id<b.id?-1:a.id>b.id?1:0
const initial=28860000

function bindings(world,reverse) {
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
  for(const receipt of [direct,alias]) {
    const {schema,planKey,role,entity,level,slot}=receipt
    const state={planKey}
    const input={schema,planKey,role,entity,level,slot}
    const before=copy({state,input,plan})
    const physical=lookup(plan,role)
    assert.ok(physical)
    assert.deepEqual(lookup(copy(before.plan),role),physical)
    const read=readResolveRole(state,input,{world,plan,pair,lookup})
    assert.deepEqual(read,{ok:true,next:state,events:[],reason:null,receipt})
    assert.deepEqual({state,input,plan},before)
    const reopened=copy(before)
    const retry=readResolveRole(reopened.state,reopened.input,{world,plan:reopened.plan,pair,lookup})
    assert.deepEqual(retry,read)
  }
  return {station,lift,direct,alias,guide,train,plan}
}

function projected({schema,planKey,role,canonicalRole,entity,siteId,slot,level,at}) {
  return {schema,planKey,role,canonicalRole,entity,siteId,slot,level,at}
}

function observedCall(scene,access) {
  const {plan,direct,alias,guide}=scene
  const {approach,cast,terrain,visible,safe,reached}=access
  const planKey=plan.key,actor=cast[0]+'/host'
  const state={schema:1,planKey,actor,payer:actor,owner:actor,epoch:0,revision:0,tick:0,
    gameMs:28800000,active:[],recent:[],history:[]}
  function offer(receipt,variant) {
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
  assert.deepEqual(reached,{siteId:direct.siteId,entity:direct.entity,level:direct.level,at:direct.at})
  const survey={pair,plan,access:{planKey,from:approach.to,reached:[reached]}}
  const context={authority:'host',actor,payer:actor,owner:actor,epoch:0,phase:'commit',clock,command,
    approach,offers,busy:[],closed:[],survey}
  return {state,input,context}
}

function denied({state,input,context},reason,field) {
  const before=copy({state,input,context})
  const result=activateScene(state,input,context)
  assert.equal(result.next,state)
  assert.deepEqual(result,{ok:false,next:state,events:[],reason,receipt:{field}})
  assert.deepEqual({state,input,context},before)
  return result.reason
}

function checkSites(packet) {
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
  for(const key of ['level','entity','siteId','at']) {
    const stale=copy(packet),endpoint=stale.context.survey.access.reached[0]
    if(key==='at')endpoint.at[1]++
    else endpoint[key]+=1
    denied(stale,'unreachable_endpoint','context.offers[1].binding.siteId')
  }
  const wrongPair=copy(packet)
  wrongPair.context.survey.pair.pin+='-stale'
  denied(wrongPair,'version_conflict','context.survey.pair')
}

// The canonical S1 address is the stopped passenger position. The deck
// is the last walking surface. Free volume alone does not make a floor.
function stationDwell(g,direct,board,trip){
  const [x,y,z]=direct.at,axis=[x,z]
  const sector=g.space.get(axis)
  assert.ok(sector,'Station sector not loaded')
  const foot=g.space.publicFloor(g.p,g.y)
  assert.equal(foot?.kind,'platform')
  assert.equal(foot.y,y)
  assert.equal(g.space.publicFloor(axis,y),undefined)
  assert.equal(board.id,direct.siteId)
  assert.equal(trip.origin,board.id)
  const booked=trip.boarding.roleClaim.receipt
  for(const key of ['planKey','siteId','entity','level','at'])assert.deepEqual(booked[key],direct[key])
  assert.equal(canTravel(g,trip),'')
  const saved=structuredClone(g.snapshot()),platform=[g.p[0],g.y,g.p[1]]
  assert.ok(startTrainTrip(g,board.id,trip))
  let at
  try{
    const ride=g.trainTrip
    assert.equal(ride.route.id,trip.line)
    for(const dt of [0,1]){
      if(dt)advanceTrainTrip(g,dt)
      assert.ok(!ride.waiting&&ride.state.stopped)
      assert.equal(ride.state.speed,0)
      assert.equal(ride.state.from.id,direct.siteId)
      assert.equal(ride.state.to.id,trip.id)
      at=[g.p[0],g.y,g.p[1]]
      assert.deepEqual(at,direct.at)
      assert.equal(g.space.get(g.p),sector)
      assert.ok(!g.space.solid(g.p,g.y,.33,1.74)&&!g.space.water(g.p,g.y))
      assert.deepEqual(g.snapshot(),saved)
    }
  }finally{
    leaveTrainTrip(g)
  }
  assert.deepEqual([g.p[0],g.y,g.p[1]],platform)
  return {siteId:direct.siteId,entity:direct.entity,level:direct.level,at}
}

function stationAccess(g,direct,board,trip){
  const start=xyz(g.p.slice(),g.y)
  const reached=stationDwell(g,direct,board,trip)
  const back=xyz(g.p,g.y)
  assert.deepEqual(back,start)
  assert.equal(g.space.publicFloor(g.p,g.y)?.kind,'platform')
  assert.ok(!g.swimming&&!g.air&&!g.space.solid(g.p,g.y,.33,1.74))
  return {reached,safe:true,outward:{start,at:reached.at},back}
}

function visit(world,reverse,saved) {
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
  for(const p of [start.p,target,lift.p[0],up.p,station.p[0]]) {
    const ij=p.map(tile),key=ij.join(':')
    if(!keys.has(key)) {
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
  while(dist(g.p,target)>.1&&path.length<240) {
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
  assert(enter&&dist(g.p,up.p)<.01&&g.y===up.y&&!g.space.solid(g.p,g.y,.33))
  assert.deepEqual(direct.at,xyz(station.p[0],station.transit.platform))
  assert.equal(up.y,direct.at[1])
  assert(!g.space.water(g.p,g.y)&&!g.swimming&&!g.air)
  const arrivalPoint=xyz(g.p,g.y)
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
  const access=stationAccess(g,direct,board,trip)
  const packet=observedCall(scene,{approach,cast,terrain,visible,safe:access.safe,reached:access.reached})
  const route={seed:world.seed,name:station.transit.name,planKey:direct.planKey,at:direct.at,
    street:fixture.id,station:direct.role,cast,vehicle:guide.id,approach,steps:path.length,sight,
    arrival:arrivalPoint,terrain,landing:landing.level,trip:trip.id,metres:trip.metres}
  const landingOnly=copy(packet)
  landingOnly.context.survey.access.reached[0].at=arrivalPoint
  denied(landingOnly,'unreachable_endpoint','context.offers[1].binding.siteId')
  if(reopened) {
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
    const posted=departures(world,reopened.prompt.item)
    const same=posted.trips.find(t=>t.id===trip.id)
    assert.deepEqual(same,trip)
    assert.deepEqual(arrival(world,same),train.to.entry)
    const recovered=stationAccess(reopened,direct,posted,same)
    assert.deepEqual(recovered.reached,access.reached)
    assert.equal(recovered.safe,access.safe)
  }
  function close() {
    g.updateContext()
    assert.equal(g.prompt.item.id,landing.id)
    assert(changeLevel(g,g.prompt.item,0))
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
  return {packet,route,close,stopBeforeLift,access}
}

function reserve(packet) {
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

function terminal(state,input,context,id,action,closed=[]) {
  const request=copy(context)
  delete request.survey
  return {...request,offers:[],closed,
    command:{...context.command,id,action,revision:state.revision,payload:input}}
}

function again(state,input,context,id,dt=0) {
  const tick=context.clock.tick+dt/100
  return {...context,clock:{...context.clock,gameMs:initial+dt,tick},
    offers:[{...context.offers[1],input}],command:{...context.command,id,payload:input,revision:state.revision,tick}}
}

function replay(state,input,context,receipt) {
  const result=activateScene(state,input,context)
  assert(result.ok,result.reason)
  assert.equal(result.next,state)
  assert.deepEqual(result.events,[])
  assert.deepEqual(result.receipt,receipt)
}

// Separate site spacing from approach distance, explicit exclusion and
// resource conflicts. Each proposal must succeed on its own first.
function spacingExchange(example,kind,metres,expected) {
  const {state,input,context}=copy(example.positive)
  const {sites,approach}=archive.spacing
  const planKey=state.planKey
  const bindings=sites.map((s,i)=>({role:s.role,id:s.entity,siteId:s.siteId,level:0,slot:0,at:[i*metres,0,0]}))
  const plan={version:1,key:planKey,seed:example.seed,bindings}
  const world={seed:example.seed,generatorId:GENERATOR_ID}
  const offers=bindings.map((b,i)=>{
    const request={schema:1,planKey,role:b.role,entity:b.id,level:0,slot:0}
    const result=readResolveRole({planKey},request,{world,pair,plan,lookup})
    assert(result.ok,result.reason)
    assert.deepEqual(result.events,[])
    const binding=projected(result.receipt)
    assert.deepEqual(binding.at,b.at)
    assert.equal(binding.siteId,b.siteId)
    const payload={...input,trigger:b.role,cast:[sites[i].actor],exclusionM:0}
    return {...context.offers[1],input:payload,binding,vehicles:[sites[i].vehicle],kind:i?kind:'lead'}
  })
  const [a,b]=offers
  assert.notEqual(a.binding.siteId,b.binding.siteId)
  assert.notEqual(a.binding.entity,b.binding.entity)
  assert.notEqual(a.input.cast[0],b.input.cast[0])
  assert.notEqual(a.vehicles[0],b.vehicles[0])
  assert.equal(Math.hypot(a.binding.at[0]-b.binding.at[0],a.binding.at[2]-b.binding.at[2]),metres)
  const reached=offers.map(({binding:{siteId,entity,level,at}})=>({siteId,entity,level,at}))
  const survey={pair,plan,access:{planKey,from:approach.to,reached}}
  function packet(prior,offer,competing=[offer]) {
    const command={...context.command,id:offer.binding.role,target:offer.binding.siteId,
      revision:prior.revision,payload:offer.input}
    return {state:prior,input:offer.input,context:{...context,approach,survey,command,offers:competing}}
  }
  function accepted(request,count) {
    const before=copy(request)
    const result=activateScene(request.state,request.input,request.context)
    assert(result.ok,JSON.stringify({kind,metres,reason:result.reason,receipt:result.receipt}))
    assert.equal(result.next.active.length,count)
    assert.equal(result.next.history.length,count)
    assert.equal(result.events.length,1)
    assert.deepEqual(result.events[0].cast,request.input.cast)
    assert.deepEqual(request,before)
    replay(copy(result.next),request.input,request.context,result.receipt)
    return result
  }
  const first=accepted(packet(state,a),1)
  const solo=accepted(packet(state,b),1)
  const second=packet(copy(first.next),b)
  if(expected==='reserved') {
    denied(second,'reserved','state.active')
    denied(copy(second),'reserved','state.active')
    for(const order of [[a,b],[b,a]]) {
      denied(packet(state,b,order),'role_priority','input.trigger')
      assert.deepEqual(accepted(packet(state,a,order),1),first)
    }
  } else {
    assert.equal(expected,'accepted')
    const both=accepted(second,2)
    assert.deepEqual(both.next.active.map(r=>r.siteId),sites.map(s=>s.siteId))
    assert.deepEqual(accepted(packet(state,b,[a,b]),1),solo)
    replay(copy(both.next),a.input,packet(state,a).context,first.receipt)
  }
}

function approachExchange(example,kind,metres,expected) {
  const {state,input,context}=copy(example.positive)
  const offer=context.offers[1]
  offer.kind=kind
  context.offers=[offer]
  const [x,y,z]=offer.binding.at
  context.approach={from:[x+metres+1,y,z],to:[x+metres,y,z]}
  context.survey.access.from=copy(context.approach.to)
  assert.equal(Math.hypot(context.approach.to[0]-x,context.approach.to[2]-z),metres)
  const packet={state,input,context}
  if(expected==='accepted') {
    const result=activateScene(state,input,context)
    assert(result.ok,result.reason)
    assert.equal(result.next.active.length,1)
    assert.equal(result.next.active[0].kind,kind)
    assert.equal(result.events.length,1)
    replay(copy(result.next),input,context,result.receipt)
  } else {
    denied(packet,expected,'context.approach')
    denied(copy(packet),expected,'context.approach')
  }
}

for(const example of archive.cases) {
  for(const row of archive.spacing.cases) {
    test('independent reservations '+example.seed+' '+row.join(' '),()=>spacingExchange(example,...row))
  }
  for(const row of archive.spacing.range) {
    test('approach distance '+example.seed+' '+row.join(' '),()=>approachExchange(example,...row))
  }
}

async function schedule(seed,reverse,foreignSeed) {
  const world=new World(seed,{cacheScale:.05})
  const {packet,route,close,stopBeforeLift,access}=visit(world,reverse)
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
  const progress={incident:released.next,survivor:stopBeforeLift}
  const file=await saveWorld(world,{progress})
  const restored=await restoreWorld(file,{cacheScale:.05})
  assert.deepEqual(restored.progress,progress)
  const fresh=visit(restored.world,!reverse,restored.progress.survivor)
  assert.deepEqual(fresh.route,route)
  assert.deepEqual(fresh.access.reached,access.reached)
  assert.deepEqual(reserve(fresh.packet),start)
  const prior=restored.progress.incident
  replay(prior,input,fresh.packet.context,start.receipt)
  replay(prior,input,ending,released.receipt)
  for(const [field,key] of [['payer','payer'],['planKey','world']]) {
    const reassigned=copy({state:prior,input,context:ending})
    const replacement=field==='payer'?prior.payer+'/other':viewWorldKey(foreignSeed)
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
  const cold=await restoreWorld(await saveWorld(restored.world,{
    progress:{incident:declined.next,survivor:fresh.stopBeforeLift}
  }),{cacheScale:.05})
  const quiet=cold.progress.incident
  assert.deepEqual(quiet,declined.next)
  const back=visit(cold.world,reverse,cold.progress.survivor)
  assert.deepEqual(back.route,route)
  assert.deepEqual(back.access.reached,access.reached)
  const next={...input,variant:'escort'}
  const waiting=again(quiet,next,back.packet.context,'try',input.cooldownMs-100)
  denied({state:quiet,input:next,context:waiting},'cooldown','state.recent')
  const later=again(quiet,next,back.packet.context,'return',input.cooldownMs)
  const result=activateScene(copy(quiet),next,later)
  assert(result.ok,result.reason)
  assert.equal(result.receipt.variant,'escort')
  assert.deepEqual(result.next.recent,[])
  assert.equal(result.next.active.length,1)
  assert.deepEqual(result.events.map(e=>[e.kind,e.vehicles,e.cast]),[['reserved',[route.vehicle],input.cast]])
  replay(result.next,next,later,result.receipt)
  replay(result.next,input,context,start.receipt)
  replay(result.next,input,ending,released.receipt)
  replay(result.next,input,reenter,opened.receipt)
  replay(result.next,input,end,declined.receipt)
  assert.equal(result.next.history.length,5)
  return {packet,access,report:{route,first:start.receipt,released:released.events,restored:opened.receipt,
    quietUntil:declined.next.recent[0].untilMs,later:result.receipt,receipts:result.next.history.map(row=>row.receipt)}}
}

test('real lift and station compete for one shuttle, release on closure and admit a later visit',async t=>{
  const previous=new Map()
  const seeds=archive.cases.map(entry=>entry.seed)
  assert.equal(seeds.length,2)
  assert.notEqual(seeds[0],seeds[1])
  for(const reverse of [false,true]) {
    const order=reverse?seeds.slice().reverse():seeds
    for(const seed of order) {
      const {packet,report,access}=await schedule(seed,reverse,seeds.find(other=>other!==seed))
      const entry=archive.cases.find(row=>row.seed===seed)
      assert.ok(entry)
      const generated=copy(packet)
      if(reverse)generated.context.survey.plan.bindings.reverse()
      assert.deepEqual(generated,entry.positive)
      assert.deepEqual(report,entry.returnTrip)
      assert.deepEqual(access.reached,entry.positive.context.survey.access.reached[0])
      assert.deepEqual(access.outward.at,report.route.at)
      assert.deepEqual(access.outward.start,report.route.arrival)
      assert.deepEqual(access.back,report.route.arrival)
      assert.notDeepEqual(access.outward.start,access.outward.at)
      assert.deepEqual(activateScene(packet.state,packet.input,packet.context),entry.expected)
      assert.equal(entry.followup.variant,report.later.variant)
      if(previous.has(seed)) {
        assert.deepEqual(report,previous.get(seed).report)
        assert.deepEqual(access,previous.get(seed).access)
      } else previous.set(seed,{packet,report,access})
      t.diagnostic('DIRECT_NATIVE '+JSON.stringify({order,report,access}))
    }
  }
  const [{packet:first,report:a},{packet:second,report:b}]=previous.values()
  assert.notEqual(a.route.planKey,b.route.planKey)
  assert.notDeepEqual(a.route.at,b.route.at)
  assert.notDeepEqual(a.route.approach,b.route.approach)
  assert.notEqual(a.route.metres,b.route.metres)
  for(const [local,foreign] of [[first,second],[second,first]]) {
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

function exchange(example) {
  const packet=copy(example.positive)
  const {state,input,context}=packet
  const initialPacket=JSON.stringify(packet)
  assert.equal(String.fromCharCode(...example.seedUnits),context.survey.plan.seed)
  assert.deepEqual(context.survey.access.reached[0].at,example.returnTrip.route.at)
  assert.notDeepEqual(context.survey.access.reached[0].at,example.returnTrip.route.arrival)
  assert.equal(state.revision,0)
  assert.equal(state.tick,0)
  assert.equal(state.epoch,0)
  assert.equal(Object.hasOwn(context.survey.plan.bindings[0],'source'),false)
  const active=reserve(packet)
  assert.deepEqual(active,example.expected)
  assert.equal(JSON.stringify(packet),initialPacket)
  assert.deepEqual(reserve(JSON.parse(initialPacket)),active)
  replay(copy(active.next),copy(input),copy(context),active.receipt)
  assert.deepEqual(example.mutation,{field:'context.offers[1].safe',value:false})
  const unsafe=copy(context)
  unsafe.offers[1].safe=example.mutation.value
  const beforeUnsafe=copy({state,input,unsafe})
  const result=activateScene(state,input,unsafe)
  assert.deepEqual(result,example.invalid)
  assert.equal(result.next,state)
  assert.equal(result.reason,'unsafe_endpoint')
  assert.equal(result.receipt.field,example.mutation.field)
  assert.deepEqual(result.events,[])
  assert.deepEqual({state,input,unsafe},beforeUnsafe)
  assert.deepEqual(activateScene(copy(state),copy(input),copy(unsafe)),result)
  for(const [key,value,reason] of [
    ['kind','background','too_close'],['visible',false,'not_visible'],['allowedTerrain',[],'invalid_terrain']
  ]) {
    const blocked=copy(packet)
    blocked.context.offers[1][key]=value
    denied(blocked,reason,key==='kind'?'context.approach':'context.offers[1].'+key)
  }
  const closed=terminal(active.next,input,context,'close','close',[context.command.target])
  denied({state:active.next,input,context:{...closed,closed:[]}},'destination_open','context.closed')
  const settled=activateScene(active.next,input,closed)
  assert.deepEqual(settled.events,example.returnTrip.released)
  assert.deepEqual(settled.next.active,[])
  assert.deepEqual(settled.next.recent,[])
  assert.equal(settled.next.history.length,2)
  replay(settled.next,input,closed,settled.receipt)
  replay(settled.next,input,context,active.receipt)
  const conflict=copy(closed)
  conflict.command.action='cancel'
  denied({state:settled.next,input,context:conflict},'id_conflict','context.command.id')
  const stale=copy(closed)
  stale.command.id='another'
  denied({state:settled.next,input,context:stale},'stale_revision','context.command.revision')
  stale.command.revision=settled.next.revision
  denied({state:settled.next,input,context:stale},'not_reserved','context.command.target')
  return {state:active.next,input,context:closed}
}

function corruptions(closing) {
  for(const key of ['actor','payer','owner','epoch','world']) {
    const attempt=copy(closing)
    delete attempt.state.history[0].intent[key]
    denied(attempt,'invalid_history','state.history')
  }
  const changed=copy(closing)
  changed.state.active[0].vehicles=[]
  denied(changed,'invalid_history','state.active')
  for(const [key,value,reason,field] of [
    ['owner','another','wrong_owner','context.owner'],
    ['world','another','wrong_world','context.command.world'],
    ['actor','another','wrong_actor','context.command.actor']
  ]) {
    const attempt=copy(closing)
    if(key==='owner')attempt.context.owner=value
    else attempt.context.command[key]=value
    denied(attempt,reason,field)
  }
  const duplicate=copy(closing)
  duplicate.input.cast.push(duplicate.input.cast[0])
  denied(duplicate,'duplicate_cast','input.cast[1]')
  for(const [key,value,reason] of [
    ['exclusionM',-1,'invalid_exclusion'],['exclusionM',65536,'invalid_exclusion'],
    ['cooldownMs',4294967296,'invalid_cooldown'],['cooldownMs',.5,'invalid_cooldown']
  ]) {
    const attempt=copy(closing)
    attempt.input[key]=value
    denied(attempt,reason,'input.'+key)
  }
}

function outcomes(example,cancel) {
  const {state,input,context}=copy(example.positive)
  input.cancel=context.command.payload.cancel=context.offers[1].input.cancel=cancel
  const {next}=activateScene(state,input,context)
  assert.equal(next.active.length,1)
  for(const [action,outcome,cools] of [
    ['decline','declined',true],['preempt','preempted',cancel==='cooldown'],
    ['cancel','cancelled',cancel==='cooldown'],['complete','completed',true],
    ['unload','unloaded',false],['expire','expired',true]
  ]) {
    const settle=copy(terminal(next,input,context,action,action))
    if(action==='unload')settle.clock.phase='unload'
    const expiry=action==='expire'
    if(expiry) {
      denied({state:next,input,context:settle},'not_expired','context.clock.gameMs')
      settle.command.tick+=310
      Object.assign(settle.clock,{tick:settle.command.tick,gameMs:input.window.endMs+1000,phase:'travel'})
    }
    const actual=activateScene(copy(next),input,settle)
    assert.ok(actual.ok,actual.reason)
    assert.equal(actual.receipt.outcome,outcome)
    assert.equal(actual.events.length,1)
    const when=expiry?input.window.endMs:context.clock.gameMs
    assert.equal(actual.events[0].gameMs,when)
    assert.equal(actual.events[0].kind,outcome)
    assert.deepEqual(actual.next.active,[])
    assert.deepEqual(actual.next.recent,cools?[{
      siteId:context.command.target,at:context.offers[1].binding.at,exclusionM:input.exclusionM,
      variant:input.variant,untilMs:when+input.cooldownMs
    }]:[])
    replay(copy(actual.next),input,settle,actual.receipt)
  }
}

test('the saved exchange owns its crew, rejects one changed field and settles exactly once',()=>{
  for(const example of archive.cases) {
    corruptions(exchange(example))
    for(const cancel of ['release','cooldown'])outcomes(example,cancel)
  }
})

test('a committed reservation survives subsequent edits to the submitted request',()=>{
  for(const example of archive.cases) {
    const packet=copy(example.positive)
    const result=reserve(packet)
    const durable=copy(result)
    packet.input.cast[0]+='/changed'
    packet.context.command.payload.window.endMs++
    packet.context.offers[1].vehicles.length=0
    packet.context.offers[1].binding.at[0]++
    assert.deepEqual(result,durable)
    const original=copy(example.positive)
    replay(copy(result.next),original.input,original.context,result.receipt)
    const changed=copy(original)
    changed.state=copy(result.next)
    changed.input.variant=example.followup.variant
    changed.context.command.payload=copy(changed.input)
    changed.context.offers[1].input=copy(changed.input)
    denied(changed,'id_conflict','context.command.id')
  }
})

test('JSON and the seed codec retain zero, combining marks and lone UTF-16 units',()=>{
  for(const units of archive.unitVectors) {
    const seed=String.fromCharCode(...units)
    const token=seedToken(seed)
    const parsed=fromSeedToken(copy(token))
    assert.deepEqual(Array.from({length:parsed.length},(_,i)=>parsed.charCodeAt(i)),units)
  }
})
