import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld} from '../Elsewhere/src/world.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {requiredRoles} from '../Elsewhere/src/world-depth/reg/contract.js'
import {restoreWorld} from '../Elsewhere/src/saves.js'
import {gameFormat} from '../src/saves.js'
import {resolveRole} from '../Elsewhere/src/world-depth/id/contract.js'
import {coastalCeiling} from '../Elsewhere/src/geography.js'
import {reservePublicAccess} from '../src/world-depth/reg/client/access.js'
import {Land} from '../src/tiles.js'
import {Game} from '../src/game.js'
import {dist,heading,sub,tile} from '../src/geo.js'
import {input} from './fixture.mjs'
import {homeRegions,homeRegionRequest} from '../src/world-depth/reg/client/home.js'
import {viewWorldKey} from '../Elsewhere/app/view-link.js'
import {checkDistricts} from '../src/world-depth/id/client/check-districts.js'
import {homeCensus} from '../src/world-depth/reg/client/census.js'
import {MapControls} from '../src/map-controls.js'
import {FieldMap} from '../src/map.js'
import {saveLocal} from '../src/run-session.js'
import {Generator} from '../src/files.js'
import {validateSurvivor,validateLocalCheckpoint} from '../src/survivor-save.js'
import {districtPlaces} from '../src/world-depth/id/client/district-walk.js'
import approaches from './fixtures/district-stops.json' with {type:'json'}
import {commitPublicAccess} from '../src/world-depth/reg/client/access.js'
import {districtBarriers} from '../src/world-depth/id/client/visited.js'
import {MessageChannel,Worker} from 'node:worker_threads'
import {setTimeout as delay} from 'node:timers/promises'
import {SharedState} from '../src/shared-state.js'
import {prepareCheckpoint} from '../tools/checkpoint-codec.mjs'
import {districtDirections} from '../src/world-depth/reg/client/directions.js'
import {walkStep,walkingRoute} from '../src/walking-route.js'
const pair={game:gameFormat,atlas:GENERATOR_ID,pin:GENERATOR_ID,generator:GENERATOR_ID}
const options={cacheScale:.25}
const copy=x=>JSON.parse(JSON.stringify(x))

// Survey independently of either consumer, in the requested sector order.
function survey(world,state,request,reverse){
  const {seed}=world
  const native=new Map()
  const make=(p,sectors)=>{
    const game=new Game({seed,p:p.slice(),centre:world.home.p,town:world.home.name,yaw:0},
        {mode:'explore',nonce:0,testKit:false})
    game.integrateRing(sectors)
    return game
  }
  let sectors
  const context={world,seed,pair,coastalCeiling,resolveRole(...args){
    const result=resolveRole(...args)
    assert.ok(result.ok,result.reason)
    native.set(result.receipt.role,result.receipt)
    return result
  }}
  function load(w,site,tiles){
    if(reverse)tiles.reverse()
    const land=new Land(w)
    sectors=tiles.map(([i,j])=>land.generate(i,j,0,'explore','coarse',0))
    return make(site.p,sectors)
  }
  // Lose the last resolved row before anyone can see the proposal.
  // Re-enter the same owner with a pristine save and a fresh native ring.
  let count=0
  const before=copy([state,request])
  const lost=reservePublicAccess(state,request,{...context,resolveRole(...args){
    const actual=resolveRole(...args)
    if(actual.ok&&++count===requiredRoles.length)throw Error('No publication')
    return actual
  }},load)
  assert.equal(count,requiredRoles.length)
  assert.equal(lost.reason,'invalid_resolver')
  assert.equal(lost.next,state)
  assert.deepEqual(lost.events,[])
  assert.deepEqual([state,request],before)
  assert.equal(native.size,0)
  const result=reservePublicAccess(state,request,context,load)
  assert.ok(result.ok,result.reason)
  return {r:result.receipt,native,sectors}
}

let importId=0
async function openWorker(){
  const bridge={postMessage:q=>self.onmessage({data:structuredClone(q)}),terminate(){}}
  globalThis.self={postMessage:q=>{
    bridge.onmessage({data:structuredClone(q)})
  }}
  await import('../src/worker.js?local='+ ++importId)
  const generator=new Generator({prepare:async()=>'',create:()=>bridge})
  await generator.init()
  return generator
}
function field(g,generator){
  const nodes={}
  for(const id of ['mapGroup','mapPlace','mapSelection','mapPosition','mapDistrict','mapPinPlace','mapPreview','mapNote','mapUpdates','routestatus','fieldmode','fieldfloor']){
    nodes[id]={value:'',setAttribute(k,v){this[k]=v}}
  }
  globalThis.document={getElementById:id=>nodes[id]}
  const m=Object.create(FieldMap.prototype)
  Object.assign(m,{g,app:{game:g,world:generator,panelId:'map',map:m},center:g.p.slice(),mode:'walk',routeTicket:0,w:400,k:1})
  const controls=m.controls=new MapControls(m)
  m.draw=()=>controls.refresh({},[])
  controls.bind({},()=>{})
  nodes.mapGroup.value='districts'
  function select(){return nodes.mapGroup.onchange()}
  return {m,nodes,select,controls}
}
function go(g,p,route=false){
  const limit=120+Math.ceil(dist(g.p,p)*60)
  for(let tick=0;tick<limit&&dist(g.p,p)>.18;tick++){
    g.camYaw=heading(sub(p,g.p))
    g.walk({...input,w:true,slow:dist(g.p,p)<1},1/60)
    if(route&&!(tick%8)){
      g.updateGuidance()
      assert.ok(!g.directions?.blocked)
    }
    assert.ok(!g.waitingTerrain&&!g.swimming&&!g.air)
  }
  for(let tick=0;tick<24;tick++)g.walk(input,1/60)
  assert.ok(dist(g.p,p)<.33)
}
function follow(g){
  assert.equal(g.routePlan.ground,'district')
  assert.equal(g.routePlan.mode,'walk')
  const metres=g.routePlan.metres,pin=g.marker
  g.updateGuidance()
  assert.ok(!g.directions?.blocked)
  assert.ok(!g.directions?.text?.includes('Pennant'))
  for(const p of g.route.slice(1))go(g,p,true)
  g.updateGuidance()
  assert.equal(g.marker,null)
  assert.equal(g.route,null)
  return {metres,miss:dist(g.p,pin)}
}
const round=(settings,raw)=>{
  const {rows,sharedText}=prepareCheckpoint(settings,raw.personal,raw.shared)
  return {personal:Object.fromEntries(Object.entries(rows).map(([k,r])=>[k,JSON.parse(r.text)])),
          shared:JSON.parse(sharedText)}
}
async function room(settings,start,act){
 const {port1:writer,port2:saves}=new MessageChannel()
 const worker=new Worker(new URL('../tools/simulation.mjs',import.meta.url),{
   workerData:{settings,shared:start.shared,saves},transferList:[saves],env:{NODE_ENV:'production'}})
 let fault,frames=0
 const boxes=[],attempts=[]
 worker.on('error',e=>{fault=e})
 worker.on('message',e=>{
   if(e.op==='failure'||e.op==='invalid')fault=Error(e.op)
   if(e.op==='emit'){
     if(e.message.type==='error')fault=Error(e.message.message)
     boxes.push(e.message)
   }
   if(e.op==='frame')frames++
 })
 const commit=(token,ok)=>worker.postMessage({op:'committed',token,ok})
 writer.on('message',packet=>{
   try{
     const snapshot=round(settings,packet)
     if(!start.personal.host.districtStops&&snapshot.personal.host.districtStops)
       attempts.push({token:packet.token,snapshot})
     else commit(packet.token,true)
   }catch(e){fault=e}
 })
 const until=async ready=>{
   const end=Date.now()+50000
   while(!ready()){
     if(fault)throw fault
     if(Date.now()>end)throw Error('No response to '+ready+', messages '+JSON.stringify(boxes).slice(-240))
     await delay(20)
   }
   return ready()
 }
 const post=(op,data={},epoch=1)=>worker.postMessage({op,role:'host',epoch,...data})
 const result=(seq,type='districts')=>boxes.find(m=>m.seq===seq&&m.type===type)
 const read=async(seq,remember=false)=>{
   post('districts',{seq,remember})
   return until(()=>result(seq,remember?'districtOffer':'districts')||result(seq))
 }
 try{
   post('load',{profile:{name:'Walker',outfit:'hiker'},personal:start.personal.host,shared:start.shared})
   assert.equal((await until(()=>boxes.find(m=>m.type==='ready'))).districtVersion,1)
   post('active')
   await until(()=>frames>0)
   return await act({read,post,result,until,attempts,commit,frames:()=>frames})
 }finally{writer.close();await worker.terminate()}
}

// Feed the actual simulation its checkpoint. Only the writer acknowledgement
// and the message transport are local. No client selects an address.
async function roomMarker(player,expected){
  const settings={seed:player.seed,mode:player.mode,nonce:player.nonce,generator:GENERATOR_ID}
  const shared=new SharedState(settings)
  player.seatId='host'
  shared.bind('host',player)
  const start=round(settings,shared.captureGroup())
  assert.deepEqual(start.shared.structures.at(-1),player.structures.at(-1))
  const saved=await room(settings,start,async({post,until,attempts,result,commit,read})=>{
    post('districts',{seq:1,remember:true,barriers:[]})
    assert.equal((await until(()=>result(1,'districtOffer')||result(1))).type,'districtOffer')
    post('districtCommit',{seq:1})
    const failed=await until(()=>attempts[0])
    assert.equal(result(1),undefined)
    commit(failed.token,false)
    assert.equal((await until(()=>result(1))).book,null)
    assert.deepEqual((await read(2)).book.rows,[])
    assert.equal((await read(3,true)).type,'districtOffer')
    post('districtCommit',{seq:3})
    const accepted=await until(()=>attempts[1])
    assert.equal(result(3),undefined)
    commit(accepted.token,true)
    const answer=await until(()=>result(3))
    assert.deepEqual(answer.book,accepted.snapshot.personal.host.districtStops)
    assert.equal(accepted.snapshot.shared.districtStops,undefined)
    assert.deepEqual(answer.guide,expected)
    assert.equal(answer.book.rows.length,1)
    assert.equal(attempts.length,2)
    return accepted.snapshot
  })
  return room(settings,saved,async({read,attempts})=>{
    const restored=await read(1),retry=await read(2,true)
    assert.deepEqual(restored.book,saved.personal.host.districtStops)
    assert.deepEqual(retry.book,restored.book)
    assert.deepEqual(restored.guide,expected)
    assert.deepEqual(retry.guide,expected)
    assert.equal(attempts.length,0)
    assert.ok(!JSON.stringify(retry).match(/siteId|entity|receipt|bindings|barriers/))
    return {role:retry.here,book:restored.book,retries:attempts.length}
  })
}

// Exercise the game consumer of the two independent native route records.
// The capital covers a wider area. Its expansion annotations are different,
// but all 28 plots, every parent and the public approach must match.
function samePlots(receipt,record){
  for(const key of ['planKey','county','language','region','extensions','cells','addresses','access','width','returnCell'])
    assert.deepEqual(receipt[key],record[key],key)
}

async function changedEntrance(world,r,sectors,worker){
  const {seed}=world
  // A04 and A06 agree on the original addresses. Only the fields used
  // by the real destination reader are shared between the two journeys.
  const next=approaches[seed]
  samePlots(r,next.prior)
  const start={seed,p:r.access.path[0].slice(),centre:world.home.p,town:world.home.name,yaw:0}
  const g=new Game(start,{mode:'explore',nonce:0,testKit:false})
  g.integrateRing(sectors)
  g.readyAtSpawn(true)
  assert.ok(g.give('wall'))
  g.camYaw=heading(sub(r.access.path[1],g.p))
  assert.ok(g.use('wall'))
  assert.deepEqual(g.structures.at(-1),next.wall)
  const barriers=districtBarriers(g),request=homeRegionRequest(world)
  const context={world,seed,pair,resolveRole,coastalCeiling,eligibility:next.context.eligibility}
  const denied=commitPublicAccess(next.state,request,{...context,eligibility:next.invalidContext.eligibility},()=>g)
  assert.equal(denied.reason,'no_eligible_settlement')
  assert.equal(denied.next,next.state)
  const result=commitPublicAccess(next.state,request,context,()=>g)
  assert.ok(result.ok,result.reason)
  const actual=result.receipt
  samePlots(actual,next.result)
  const previous=homeRegions(world,'host'),adjusted=homeRegions(world,'host',barriers)
  assert.ok(adjusted.ok,adjusted.reason)
  assert.equal(homeRegions(world,'host'),previous)
  const rows=[]
  for(const [i,[role,fn,cell,settlement]] of actual.addresses.entries()){
    const row=adjusted.reservations.find(v=>v.destination.role===role),d=row.destination
    const [x,z]=actual.cells[cell]
    assert.deepEqual([d.role,d.countyFunction,d.cell,d.settlement],[role,fn,cell,settlement])
    assert.deepEqual(d.at,[x,next.heights[i],z])
    assert.ok(row.reservationEligible&&!row.travelEligible)
    rows.push({role,at:d.at})
  }
  assert.equal(rows.length,requiredRoles.length)
  const old=previous.reservations[0].destination,stops={planKey:r.planKey,rows:[{role:old.role,at:old.at}]}
  const requestAt={seed,stops,barriers,foot:rows[0].at}
  const asked=await worker.ask('districts',requestAt)
  assert.deepEqual(asked,districtDirections(world,requestAt,'host'))
  assert.deepEqual(asked.known,[])
  assert.equal(asked.here,rows[0].role)
  assert.equal(asked.guide.rows[0].travelEligible,false)
  assert.deepEqual(await worker.ask('districts',{seed,stops,foot:null}),districtDirections(world,{stops,foot:null},'host'))
  assert.equal(districtDirections(world,{...requestAt,barriers:[[]]},'host'),null)

  // Travel from the real blocked entrance to the replacement public road
  // and then follow the owner's actual path to the first new reservation.
  const to=actual.access.path[0]
  const cross=(space,p,q,y)=>walkStep(space,p,q,y,.58)
  const detour=walkingRoute(g.space,g.p,g.y,to,(p,y)=>dist(p,to)<.62&&cross(g.space,p,to,y)!==undefined,8000,cross)
  assert.ok(detour.points)
  for(const p of [...detour.points.slice(1),...actual.access.path])go(g,p)
  for(const index of adjusted.reservations[0].route.slice().reverse().slice(1))go(g,actual.cells[index].slice(0,2))
  const {m,nodes,select,controls}=field(g,worker)
  await select()
  const before=await worker.ask('save',{progress:g.snapshot()})
  let writes=0
  m.app.records={put:async state=>{
    validateLocalCheckpoint(state)
    if(++writes===1)throw Error('Before visit marker')
    return {saved:true,checkpoint:true,catalogue:true}
  }}
  g.onSave=()=>saveLocal(m.app,g)
  await controls.act('district')
  assert.match(nodes.mapUpdates.textContent,/retry saving/)
  assert.equal(m.app.saved,undefined)
  const prior=await restoreWorld(before,options)
  assert.equal(prior.progress.districtStops,undefined)
  assert.deepEqual(prior.progress.structures.at(-1),next.wall)
  const pending=g.districtStops
  await controls.act('district')
  assert.equal(g.districtStops,pending)
  assert.equal(writes,2)
  assert.equal(pending.rows.length,1)
  assert.equal(pending.rows[0].role,rows[0].role)
  const saved=await worker.ask('save',{progress:m.app.saved})
  const {progress}=await restoreWorld(saved,options)
  assert.deepEqual(progress.districtStops,pending)
  const again=new Game({...start,p:progress.p},{mode:'explore',nonce:0,testKit:false,saved:progress})
  again.integrateRing(sectors.slice().reverse())
  again.readyAtSpawn(true)
  assert.equal(districtPlaces(again).length,0)
  const reopened=field(again,worker)
  await reopened.select()
  assert.equal(reopened.controls.places.length,1,reopened.nodes.mapUpdates.textContent)
  assert.ok(districtPlaces(again)[0].name.startsWith(rows[0].role))

  // Pending checks own the map until the same worker replies. They must
  // not be cancelled by Walk here, Route or Pin while a row is selected.
  const back=adjusted.reservations[0].route[1]
  go(again,actual.cells[back].slice(0,2))
  const pendingCheck=reopened.controls.findDistrict(false),priorPin=again.marker
  reopened.controls.act('place')
  reopened.controls.act('pin')
  await reopened.m.navigate()
  assert.ok(reopened.controls.request)
  assert.equal(again.marker,priorPin)
  await pendingCheck
  assert.equal(reopened.controls.places.length,1)
  await reopened.m.navigate()
  assert.equal(again.routePlan?.districtRole,rows[0].role)
  const snap=again.snapshot()
  assert.ok(snap.marker&&!snap.route&&!snap.navigation)
  const text=await worker.ask('save',{progress:snap})
  const restored=validateSurvivor((await restoreWorld(text,options)).progress,seed)
  const walker=new Game({...start,p:restored.p},{mode:'explore',nonce:0,testKit:false,saved:restored})
  walker.integrateRing(sectors)
  walker.readyAtSpawn(true)
  const map=field(walker,worker)
  await map.select()
  assert.ok(map.controls.selectedPlace()?.name.startsWith(rows[0].role))
  assert.match(map.nodes.mapUpdates.textContent,/6 m wide/)
  await map.m.navigate()
  assert.equal(walker.routePlan?.districtRole,rows[0].role)
  const walked=follow(walker)

  // The real room takes collision data from its own actor. A client
  // asking to ignore those barriers cannot change the result.
  const player=new Game({...start,p:prior.progress.p},{mode:'explore',nonce:0,testKit:false,saved:prior.progress})
  player.integrateRing(sectors)
  player.readyAtSpawn(true)
  const cold=await roomMarker(player,asked.guide)
  assert.equal(cold.role,rows[0].role)
  return {actual,rows,record:progress.districtStops,guide:asked.guide,attempts:writes,cold,
    walked,detour:detour.points.length,miss:dist(g.p,[rows[0].at[0],rows[0].at[2]])}
}

async function play(seed,reverse){
  const world=createWorld(seed,options),state={planKey:viewWorldKey(seed),revision:0},request=homeRegionRequest(world)
  const {r,native,sectors}=survey(world,state,request,reverse)
  const census=homeCensus(world),book=homeRegions(world),host=homeRegions(world,'host')
  assert.ok(book.ok,book.reason)
  assert.deepEqual(book,host)
  assert.equal(book,homeRegions(world))
  assert.equal(book.region,census.region)
  assert.equal(book.language,census.language)
  assert.ok(!('reservations'in census))
  assert.equal(book.reservations.length,requiredRoles.length)
  for(const row of book.reservations){
    const {role,at,surface,siteId}=row.destination
    assert.equal(surface,'ground')
    assert.deepEqual(at,native.get(role).at)
    assert.equal(siteId,native.get(role).siteId)
    assert.equal(row.destination.settlement,world.home.id)
    assert.equal(row.reservationEligible,true)
    assert.equal(row.travelEligible,false)
    assert.equal(row.route[0],row.destination.cell)
    assert.equal(row.route.at(-1),row.returnCell)
    const path=row.route.map(i=>r.cells[i].slice(0,2)).concat(r.access.path.slice(0,-1).reverse())
    const [[x,z],[u,v]]=path
    const heading=u>x?'east':u<x?'west':v>z?'south':'north'
    const metres=path.slice(1).reduce((d,p,i)=>d+dist(path[i],p),0)
    assert.deepEqual(row.returnHint,{heading,metres,road:!!r.access.road})
    assert.ok(Object.isFrozen(row.destination.at))
  }
  const empty={planKey:state.planKey,rows:[]}
  for(const authority of ['worker','host'])assert.deepEqual(checkDistricts(world,{stops:empty,foot:null},authority),{here:null,known:[]})
  assert.equal(homeRegions(world,'visitor').reason,'invalid_consumer')
  world.worldPlan={key:'other',seed,version:1}
  assert.equal(homeRegions(world).reason,'version_conflict')
  delete world.worldPlan
  const nonce=98153,land=new Land(world)
  const capital=land.generate(...world.home.p.map(tile),0,'explore','coarse',nonce)
  assert.equal(capital.census.planKey,state.planKey)
  assert.equal(capital.census.region,census.region)
  assert.equal(capital.census.language,census.language)
  const worker=await openWorker()
  try{
    const reopened=await changedEntrance(world,r,sectors,worker)
    return {seed,reverse,...reopened}
  }finally{worker.close()}
}

async function exercise(cases){
  const restore=['self','document'].map(name=>{
    const descriptor=Object.getOwnPropertyDescriptor(globalThis,name)
    return ()=>descriptor?Object.defineProperty(globalThis,name,descriptor):delete globalThis[name]
  })
  try{
    const results=[]
    for(const [seed,reverse] of cases)results.push(await play(seed,reverse))
    return results
  }finally{
    for(const reset of restore)reset()
  }
}

test('Districts verify the public plot and return to a changed entrance only after a confirmed visit',async()=>{
  const visits=await exercise([['0',false],['00',true]])
  assert.notEqual(visits[0].guide.planKey,visits[1].guide.planKey)
})
