import {isDeepStrictEqual} from 'node:util'
import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld} from '../Elsewhere/src/world.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {compileRegions,requiredRoles} from '../Elsewhere/src/world-depth/reg/contract.js'
import {restoreWorld} from '../Elsewhere/src/saves.js'
import {DatabaseSync} from 'node:sqlite'
import {gameFormat,Records,runId} from '../src/saves.js'
import {resolveRole} from '../Elsewhere/src/world-depth/id/contract.js'
import {coastalCeiling} from '../Elsewhere/src/geography.js'
import {reservePublicAccess} from '../src/world-depth/reg/client/access.js'
import {Land} from '../src/tiles.js'
import {Game} from '../src/game.js'
import {dist,heading,sub,tile} from '../src/geo.js'
import {input} from './fixture.mjs'
import {circuit} from './fixtures/district-circuit.mjs'
import {homeRegions,homeRegionRequest,requestRoute,recoverRoute} from '../src/world-depth/reg/client/home.js'
import {viewWorldKey} from '../Elsewhere/app/view-link.js'
import {checkDistricts} from '../src/world-depth/id/client/check-districts.js'
import {homeCensus} from '../src/world-depth/reg/client/census.js'
import {MapControls} from '../src/map-controls.js'
import {FieldMap} from '../src/map.js'
import {readCheckpoint,saveLocal} from '../src/run-session.js'
import {Generator} from '../src/files.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {districtPlaces,districtNote,districtWalk} from '../src/world-depth/id/client/district-walk.js'
import {liveExample} from './survey-replay.mjs'
import priorApproaches from './fixtures/district-stops.json' with {type:'json'}
import {commitPublicAccess} from '../src/world-depth/reg/client/access.js'
import {CoopSession} from '../src/coop-session.js'
import {roomVisits} from '../src/world-depth/id/owner/room-visits.js'
import {checkRoomVisits} from '../src/world-depth/id/client/room-map.js'
import {districtBarriers,sameDistrictBarriers,sameDistrictAccess} from '../src/world-depth/id/client/visited.js'
import {MessageChannel,Worker} from 'node:worker_threads'
import {setTimeout as delay} from 'node:timers/promises'
import {SharedState} from '../src/shared-state.js'
import {prepareCheckpoint} from '../tools/checkpoint-codec.mjs'
import {syncCompileRegions} from '../src/world-depth/reg/client/sync.js'
import {intentCompileRegions} from '../src/world-depth/reg/client/intent.js'
import {districtDirections} from '../src/world-depth/reg/client/directions.js'
import {walkStep,walkingRoute} from '../src/walking-route.js'
const approaches=liveExample(priorApproaches)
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
  const result=reservePublicAccess(state,request,context,load)
  assert.ok(result.ok,result.reason)
  return {r:result.receipt,result,native,sectors}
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
 const boxes=[],attempts=[],saved=new Map(),hold=new Set()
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
     for(const request of packet.requests)saved.set(request.seq,{token:packet.token,snapshot})
     if(packet.requests.some(q=>hold.delete(q.seq)))return
     if(!isDeepStrictEqual(start.personal.host.districtStops,snapshot.personal.host.districtStops))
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
   return await act({read,post,result,until,attempts,commit,saved,hold,frames:()=>frames})
 }finally{writer.close();await worker.terminate()}
}

// Keep the first real visit. Walk to a second public plot in a separate
// session, then load that checkpoint in the dedicated simulation.
async function roomChange(world,g,rows,r,sectors){
  const {seed,mode,nonce}=g,settings={seed,mode,nonce,generator:GENERATOR_ID}
  const start={seed,p:g.p.slice(),centre:g.centre,town:g.town,yaw:g.yaw}
  const player=new Game(start,{mode,nonce,saved:g.snapshot()})
  player.integrateRing(sectors)
  player.readyAtSpawn(true)
  const [first,next]=rows
  const route=first.route.slice(1).concat(next.route.slice(0,-1).reverse())
  for(const i of route)go(player,r.cells[i].slice(0,2))
  const {role,at}=next.destination
  assert.ok(dist(player.p,[at[0],at[2]])<.33)
  assert.ok(player.give('wall'))
  const shared=new SharedState(settings)
  player.seatId='host'
  shared.bind('host',player)
  const group=round(settings,shared.captureGroup())
  const kept=group.personal.host.districtStops
  assert.deepEqual(kept.rows.map(row=>row.role),[first.destination.role])
  assert.deepEqual(districtBarriers(group.shared),[])
  await room(settings,group,async({read,post,until,attempts,result,commit,saved,hold})=>{
    assert.equal((await read(1,true)).type,'districtOffer')
    const send=(seq,data)=>post('action',{seq,data:{...data,camYaw:player.camYaw,pitch:0}})
    const act=async(seq,data)=>{
      send(seq,data)
      post('save',{seq})
      const {snapshot:{shared,personal}}=await until(()=>saved.get(seq))
      assert.deepEqual(personal.host.districtStops,kept)
      return districtBarriers(shared)
    }
    assert.equal((await act(1,{cmd:'pack',kind:'use',k:'wall'})).length,1)
    assert.deepEqual(await act(2,{cmd:'interact'}),[])
    post('districtCommit',{seq:1})
    await until(()=>attempts.length||result(1))
    assert.equal(attempts.length,0)
    assert.equal(result(1).book,null)
    assert.deepEqual((await read(2)).book,kept)
    assert.equal((await read(3,true)).type,'districtOffer')
    // A different checkpoint can hold the writer between confirmation
    // and capture. Both ordinary actions precede its acknowledgement.
    hold.add(3)
    post('save',{seq:3})
    const {token}=await until(()=>saved.get(3))
    post('districtCommit',{seq:3})
    send(3,{cmd:'pack',kind:'use',k:'wall'})
    send(4,{cmd:'interact'})
    commit(token,true)
    await until(()=>attempts.length||result(3))
    assert.equal(attempts.length,0)
    assert.equal(result(3).book,null)
    assert.equal((await read(4,true)).type,'districtOffer')
    post('districtCommit',{seq:4})
    const accepted=await until(()=>attempts[0]||result(4))
    assert.ok(accepted.snapshot)
    commit(accepted.token,true)
    const fresh=await until(()=>result(4))
    assert.deepEqual(fresh.book,accepted.snapshot.personal.host.districtStops)
    assert.deepEqual(fresh.book.rows[0],kept.rows[0])
    assert.deepEqual(fresh.book.rows.map(row=>row.role),[first.destination.role,role])
    assert.deepEqual((await read(5,true)).book,fresh.book)
    assert.equal(attempts.length,1)
    const wall=saved.get(1).snapshot.shared.structures[0]
    await delayedSurvey(world,player,wall,role)
    await clientChange(player,wall,fresh)
  })
}

// Hold the actual terrain result before the offer, then hold the writer
// after a different, valid confirmation. Neither delay may resurrect a
// stale map, even when the wall is gone and the player never moved.
async function delayedSurvey(world,g,wall,role){
  const c={g,active:true,role:'host',epoch:1},delayed=Promise.withResolvers()
  const responses=[],pending=Promise.withResolvers(),kept=copy(g.districtStops)
  let writes=0
  const terrain={ask(op,task){
    assert.equal(op,'districts')
    const answer=districtDirections(world,task,'host')
    assert.equal(answer.here,role)
    return delayed.promise.then(()=>answer)
  }}
  const visit=roomVisits({terrain,current:client=>client===c,send:(_,m)=>responses.push(m),
    save(_,book,current){
      writes++
      assert.ok(current())
      assert.deepEqual(book.rows.slice(0,-1),kept.rows)
      assert.equal(book.rows.at(-1).role,role)
      return pending.promise
    }})
  const change=()=>{
    const before=g.navVersion
    g.structures.push(wall)
    g.reindex()
    g.structures.pop()
    g.reindex()
    assert.ok(g.navVersion>before)
    assert.deepEqual(districtBarriers(g),[])
  }
  const ask=seq=>visit(c,{op:'districts',seq,epoch:1,remember:true})
  const confirm=seq=>visit(c,{op:'districtCommit',seq,epoch:1})
  const first=ask(1)
  change()
  delayed.resolve()
  await first
  await confirm(1)
  assert.deepEqual(responses,[{type:'districts',seq:1,book:null,here:null}])
  assert.equal(writes,0)
  const second=ask(2)
  g.reindex(false)
  await second
  assert.equal(responses.at(-1).type,'districtOffer')
  const saving=confirm(2)
  await confirm(2)
  assert.equal(writes,1)
  change()
  pending.resolve(true)
  await saving
  assert.deepEqual(responses.at(-1),{type:'districts',seq:2,book:null,here:null})
  assert.deepEqual(g.districtStops,kept)
  await ask(3)
  assert.equal(responses.at(-1).type,'districtOffer')
  const issued=responses.length
  c.epoch++
  await confirm(3)
  assert.equal(responses.length,issued)
  assert.equal(writes,1)
}

async function clientChange(g,wall,fresh){
  const session=new CoopSession({}),sent=[]
  session.dedicated=true
  session.attach(g)
  session.simReady=true
  session.districtVersion=1
  session.ws={readyState:1,send:text=>sent.push(JSON.parse(text).type)}
  g.coopLive=true
  const change=()=>{
    g.structures.push(wall)
    g.reindex()
    g.structures.pop()
    g.reindex()
  }
  let open=true
  const ask=remember=>checkRoomVisits(session,g,remember,()=>open)
  const stable=ask(false)
  g.reindex(false)
  session.districtRequest.finish(fresh)
  assert.match(await stable,/Checked/)
  const closed=ask(true)
  open=false
  session.districtRequest.confirm()
  await closed
  assert.equal(districtPlaces(g).length,2)
  open=true
  const stale=ask(true)
  change()
  session.districtRequest.confirm()
  assert.match(await stale,/Could not confirm/)
  const late=ask(false)
  change()
  session.districtRequest.finish(fresh)
  assert.match(await late,/Could not confirm/)
  assert.deepEqual(districtPlaces(g),[])
  assert.deepEqual(sent,Array(4).fill('districts'))
  session.detach()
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

// Regional publication is synchronous. Keep the actual complete pre-wall
// survey rather than seeding the test with a stand-in for a previous read.
function interruptSurvey(world,prior,g,request,context,state){
  const previous=prior.reservations[0]
  const input=state
  assert.equal(input.lastReceipt,previous)
  const before=copy([input,request,prior,g.districtStops])
  const partial=[]
  const lost=commitPublicAccess(input,request,{...context,resolveRole(...args){
    const read=context.resolveRole(...args)
    if(read.ok){
      partial.push(read.receipt)
      if(partial.length===Math.floor(requiredRoles.length/2))throw Error('Lost resolver')
    }
    return read
  }},()=>g)
  assert.equal(partial.length,Math.floor(requiredRoles.length/2))
  assert.equal(lost.reason,'invalid_resolver')
  assert.equal(lost.next,input)
  assert.equal(lost.next.lastReceipt,previous)
  assert.deepEqual(lost.events,[])
  assert.deepEqual(lost.receipt,{field:'context.resolveRole'})
  assert.equal(new Set(partial.map(v=>v.role)).size,partial.length)
  assert.ok(partial.some(row=>row.siteId!==prior.reservations.find(
    v=>v.destination.role===row.role).destination.siteId))
  assert.deepEqual([input,request,prior,g.districtStops],before)
  assert.equal(homeRegions(world,'host'),prior)
  return partial
}

// Use the native checkpoint writer and a fresh reader on each reopen.
// SQLite's query-only mode refuses the actual write, leaving its prior bytes.
function profile(db){
  db.exec('CREATE TABLE entries (id TEXT PRIMARY KEY, value TEXT NOT NULL)')
  const read=db.prepare('SELECT value FROM entries WHERE id=?')
  const put=db.prepare('INSERT OR REPLACE INTO entries VALUES (?,?)')
  const storage={getItem:k=>read.get(k)?.value??null,setItem:(k,v)=>put.run(k,v)}
  const records=()=>new Records(undefined,storage)
  return {records:records(),async reopen(g){
    const fresh=records(),[entry]=await fresh.list(runId(g))
    return (await readCheckpoint(fresh,entry)).saved
  }}
}

async function refreshRoomWalk(g,book,guide){
  const session=new CoopSession({})
  session.dedicated=true
  session.attach(g)
  session.simReady=true
  session.districtVersion=1
  g.coopLive=true
  const wall=g.structures.at(-1),other={...wall,y:wall.y+.01}
  const scene={structures:[wall,other,wall]},before=districtBarriers(scene)
  scene.structures=[other,wall,wall]
  assert.equal(sameDistrictBarriers(scene,before),true)
  scene.structures=[other,wall,other]
  assert.equal(sameDistrictBarriers(scene,before),false)
  const answer={here:null,book,guide}
  const refresh=async message=>{
    const request=checkRoomVisits(session,g,false,()=>true)
    session.districtRequest.finish(message)
    return request
  }
  session.ws={readyState:1,send(){}}
  const active=g.routePlan,pin=g.marker
  assert.match(await refresh(answer),/Checked/)
  assert.equal(g.routePlan,active)
  assert.equal(districtPlaces(g).length,1)
  assert.match(await refresh(null),/Could not confirm/)
  assert.equal(g.routePlan,null)
  assert.equal(g.marker,pin)
  assert.deepEqual(districtPlaces(g),[])
  session.detach()
}

// The map's private reservation must survive an interrupted identity read.
// Keep this next to the actual approach, checkpoint and room return below.
function pendingVisit(world,row,g){
  const {role,at}=row.destination,{planKey}=row
  const foot=[g.p[0],g.y,g.p[1]],task={id:71,foot,stops:{planKey,rows:[]}}
  assert.ok(Math.hypot(foot[0]-at[0],foot[2]-at[2])<.33)
  const id='worker/'+task.id+'/'+role
  assert.equal(requestRoute(copy(row),task),null)
  assert.ok(!Object.hasOwn(world,'worldPlan'))
  world.worldPlan=null
  try{
    assert.deepEqual(requestRoute(row,task),{id,status:'waiting',events:[{id,type:'compileRegions'}]})
    assert.deepEqual(requestRoute(row,task),{id,status:'waiting',events:[]})
    assert.equal(requestRoute(row,{...task,id:72}),null)
    assert.equal(districtDirections(world,task),null)
  }finally{delete world.worldPlan}
  const confirmed=districtDirections(world,task)
  assert.equal(confirmed.here,role)
  assert.equal(confirmed.guide.rows[0].travelEligible,false)
  assert.deepEqual(requestRoute(row,task),{id,status:'replayed',events:[]})
  assert.deepEqual(districtDirections(world,task,'host'),confirmed)
  assert.deepEqual(requestRoute(row,task,'host'),{id:'host/71/'+role,status:'replayed',events:[]})
  for(const n of [72,73]){
    const fresh='worker/'+n+'/'+role
    assert.deepEqual(requestRoute(row,{...task,id:n}),
      {id:fresh,status:'acknowledged',events:[{id:fresh,type:'compileRegions'}]})
    if(n===72)assert.deepEqual(districtDirections(world,task),confirmed)
  }
  assert.equal(requestRoute(row,task),null)
  // A lagging seat cannot replay an expired worker request. The host
  // owns a separate sequence even when it uses the same row and number.
  assert.deepEqual(requestRoute(row,task,'host'),{id:'host/71/'+role,status:'replayed',events:[]})
  for(const id of [-1,NaN,0.3,Number.MAX_SAFE_INTEGER+1]){
    assert.equal(requestRoute(row,{...task,id}),null)
  }
  assert.equal(requestRoute(row,task,'visitor'),null)
}

// An intact ring missing its capital is dispatchable. Capture the owner's
// answer before opening the save and resolving the delivery independently.
function refusedVisit(world,{planKey,destination:{role}}){
  const request=homeRegionRequest(world),saved={planKey}
  const offset=2*Math.ceil(world.home.r)+1
  for(const p of request.borders[0])p[0]+=offset
  const context={seed:world.seed,pair,role,request,payer:'worker'}
  const call={kind:'refresh',id:'return/1',expectedRevision:0},ack={kind:'ack',id:call.id}
  const first=intentCompileRegions({saved,pending:null,history:[]},call,context)
  assert.deepEqual(first.events,[{type:'compileRegions',id:call.id}])
  const command=copy(first.next.pending)
  const read=(world,payload)=>compileRegions(saved,payload,{world,seed:world.seed,pair,resolveRole,coastalCeiling})
  const {ok,reason,receipt}=read(world,command.payload)
  assert.equal(reason,'insufficient_space')
  assert.equal(receipt.field,'input.borders')
  const observation={command,outcome:{ok,reason,receipt}}
  return reopened=>{
    assert.notEqual(reopened,world)
    const state=copy(first.next)
    const waiting=intentCompileRegions(state,call,context)
    assert.equal(waiting.receipt.status,'waiting')
    assert.deepEqual(waiting.events,[])
    const deliver=command=>({command,envelope:{schema:1,result:read(reopened,command.payload)}})
    const reply=deliver(state.pending),ctx={...context,observation,reply}
    const crossed=copy(command)
    for(const p of crossed.payload.borders[0])p[1]++
    const foreign=deliver(crossed)
    assert.deepEqual(foreign.envelope,reply.envelope)
    const broken=copy(command.payload)
    broken.borders[0][1][0]+=.5
    const invalid=read(reopened,broken)
    assert.equal(invalid.reason,'invalid_coordinate')
    for(const [override,field] of [[{reply:foreign},'context.reply.command'],
      [{observation:{...observation,command:crossed}},'context.observation.command'],
      [{reply:{...reply,envelope:{schema:1,result:invalid}}},'context.reply.envelope']]){
      const rejected=intentCompileRegions(state,ack,{...ctx,...override})
      assert.equal(rejected.reason,'binding_conflict')
      assert.equal(rejected.receipt.field,field)
      assert.equal(rejected.next,state)
      assert.deepEqual(rejected.events,[])
    }
    const answer=intentCompileRegions(state,ack,ctx)
    assert.equal(answer.receipt.status,'acknowledged')
    assert.deepEqual(answer.receipt.outcome,observation.outcome)
    assert.equal(answer.receipt.travelEligible,false)
    assert.equal(answer.next.saved,state.saved)
    assert.equal(answer.next.pending,null)
    const retry=intentCompileRegions(answer.next,call,{...context,observation})
    assert.equal(retry.receipt.status,'replayed')
    assert.deepEqual(retry.events,[])
    assert.equal(retry.next,answer.next)
    assert.deepEqual(intentCompileRegions(answer.next,ack,ctx),retry)
  }
}

async function changedEntrance(world,r,sectors,worker){
  const db=new DatabaseSync(':memory:')
  try{return await crossing(world,r,sectors,worker,db)}
  finally{db.close()}
}

async function crossing(world,r,sectors,worker,db){
  const {seed}=world
  // A04 and A06 agree on the original addresses. Only the fields used
  // by the real destination reader are shared between the two journeys.
  const next=approaches[seed]
  samePlots(r,next.prior)
  const start={seed,p:r.access.path[0].slice(),centre:world.home.p,town:world.home.name,yaw:0}
  const g=new Game(start,{mode:'explore',nonce:0,testKit:false})
  g.integrateRing(sectors)
  g.readyAtSpawn(true)
  const priorSurvey=homeRegions(world,'host')
  assert.ok(priorSurvey.ok,priorSurvey.reason)
  const desk=profile(db),{m,nodes,select,controls}=field(g,worker)
  m.app.records=desk.records
  g.onSave=()=>saveLocal(m.app,g)
  // Walk the old entrance and remember the genuine visit before placing
  // the wall. The role survives a move, but the remembered foot must change.
  const first=priorSurvey.reservations[0]
  const route=r.access.path.concat(first.route.slice(0,-1).reverse().map(i=>r.cells[i].slice(0,2)))
  for(const p of route.slice(1))go(g,p)
  pendingVisit(world,first,g)
  const checkRefusal=refusedVisit(world,first)
  await select()
  await controls.act('district')
  const recorded=await desk.reopen(g)
  assert.deepEqual(recorded.districtStops,g.districtStops)
  assert.equal(recorded.districtStops.rows[0].role,first.destination.role)
  assert.equal(districtPlaces(g).length,1)
  const oldPlace=districtPlaces(g)[0]
  await roomChange(world,g,priorSurvey.reservations,r,sectors)
  for(const p of route.slice().reverse().slice(1))go(g,p)
  // Finish the sub-step at the precise approach used for the archived wall.
  g.p=g.space.move(g.p,sub(start.p,g.p),g.y,.33,1.74)
  assert.deepEqual(g.p,start.p)
  g.updateContext()
  assert.ok(g.give('wall'))
  assert.deepEqual(districtBarriers(g),[])
  const emptyGround=controls.findDistrict(false)
  assert.ok(controls.request)
  g.camYaw=heading(sub(r.access.path[1],g.p))
  assert.ok(g.use('wall'))
  assert.deepEqual(g.structures.at(-1),next.wall)
  // The old reply describes clear land again, but missed a real change.
  const raised=g.structures.pop()
  g.reindex()
  assert.deepEqual(districtBarriers(g),[])
  await emptyGround
  assert.match(nodes.mapUpdates.textContent,/Could not verify visited districts/)
  assert.deepEqual(districtPlaces(g),[])
  assert.deepEqual(g.districtStops,recorded.districtStops)
  await controls.findDistrict(false)
  assert.equal(districtPlaces(g).length,1)
  g.structures.push(raised)
  g.reindex()
  // A previously selected row can still be held by the map. Neither it
  // nor the list may turn a stale reservation into a fresh route.
  assert.match(districtWalk(g,oldPlace).error,/Check your visited districts/)
  assert.deepEqual(districtPlaces(g),[])
  assert.equal(districtNote(g,oldPlace),'')
  assert.deepEqual(g.districtStops,recorded.districtStops)
  const barriers=districtBarriers(g),request=homeRegionRequest(world)
  const live=g.districtAccess()
  assert.equal(live.state.revision,g.navVersion)
  assert.ok(live.state.revision>0)
  const access={...live,state:{...live.state,lastReceipt:priorSurvey.reservations[0]}}
  const context={world,seed,pair,resolveRole,coastalCeiling,eligibility:access.eligibility}
  const other=commitPublicAccess(access.state,request,{...context,eligibility:next.invalidContext.eligibility},()=>g)
  assert.equal(other.reason,'mode_conflict')
  assert.equal(other.next,access.state)
  const denied=commitPublicAccess(access.state,request,
    {...context,eligibility:{...live.eligibility,permissions:[]}},()=>g)
  assert.equal(denied.reason,'no_eligible_settlement')
  assert.equal(denied.next,access.state)
  const retained=interruptSurvey(world,priorSurvey,g,request,context,access.state)
  const result=commitPublicAccess(access.state,request,context,()=>g)
  assert.ok(result.ok,result.reason)
  const actual=result.receipt
  samePlots(actual,next.result)
  const previous=homeRegions(world,'host'),adjusted=homeRegions(world,'host',barriers,live)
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
  const stops=g.districtStops
  assert.equal(stops.rows[0].role,previous.reservations[0].destination.role)
  const requestAt={seed,stops,barriers,foot:rows[0].at,access:live}
  // Even a fully measured adjustment cannot override a refusal, a stale
  // authority revision or a different active settlement on the same map.
  for(const change of [a=>a.eligibility.permissions.pop(),a=>a.state.revision++,
    a=>{a.eligibility.candidates[0].permitted=false},a=>a.eligibility.mode='survival',
    a=>{a.eligibility.candidates[0].settlement=a.eligibility.permissions[0]='elsewhere'}]){
    const bad=structuredClone(live)
    change(bad)
    assert.equal(districtDirections(world,{...requestAt,access:bad},'host'),null)
  }
  assert.equal(districtDirections(world,{...requestAt,access:undefined},'host'),null)
  const asked=await worker.ask('districts',requestAt)
  assert.deepEqual(asked,districtDirections(world,requestAt,'host'))
  assert.deepEqual(asked.known,[])
  assert.equal(asked.here,rows[0].role)
  assert.equal(asked.guide.rows[0].travelEligible,false)
  assert.deepEqual(await worker.ask('districts',{seed,stops,foot:null}),districtDirections(world,{stops,foot:null},'host'))
  assert.equal(districtDirections(world,{...requestAt,barriers:[[]]},'host'),null)
  assert.equal(previous,priorSurvey)
  assert.equal(adjusted,homeRegions(world,'host',barriers,live))
  for(const row of retained){
    const published=adjusted.reservations.find(v=>v.destination.role===row.role).destination
    assert.equal(published.siteId,row.siteId)
    assert.deepEqual(published.at,row.at)
  }
  assert.deepEqual((await desk.reopen(g)).districtStops,recorded.districtStops)

  // Travel from the real blocked entrance to the replacement public road
  // and then follow the owner's actual path to the first new reservation.
  const detour=reachRoad(g,actual.access.path[0])
  for(const p of actual.access.path.slice(1))go(g,p)
  for(const index of adjusted.reservations[0].route.slice().reverse().slice(1))go(g,actual.cells[index].slice(0,2))
  await select()
  const before=await worker.ask('save',{progress:g.snapshot()})
  const committed=m.app.saved
  assert.deepEqual(committed.districtStops,recorded.districtStops)
  let writes=0
  g.onSave=()=>{writes++;return saveLocal(m.app,g)}
  db.exec('PRAGMA query_only=ON')
  await controls.act('district')
  assert.match(nodes.mapUpdates.textContent,/retry saving/)
  assert.equal(m.app.saved,committed)
  assert.deepEqual(await desk.reopen(g),recorded)
  const prior=await restoreWorld(before,options)
  assert.deepEqual(prior.progress.districtStops,recorded.districtStops)
  assert.deepEqual(prior.progress.structures.at(-1),next.wall)
  const pending=g.districtStops
  assert.notDeepEqual(pending,recorded.districtStops)
  db.exec('PRAGMA query_only=OFF')
  await controls.act('district')
  assert.equal(g.districtStops,pending)
  assert.equal(writes,2)
  assert.equal(pending.rows.length,1)
  assert.equal(pending.rows[0].role,rows[0].role)
  const durable=await desk.reopen(g)
  assert.deepEqual(durable.districtStops,pending)
  assert.ok(durable.savedAt>recorded.savedAt)
  const saved=await worker.ask('save',{progress:durable})
  const {progress,world:reopenedWorld}=await restoreWorld(saved,options)
  checkRefusal(reopenedWorld)
  assert.ok(!Object.hasOwn(progress,'regionIntent'))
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
  const destination=reopened.controls.selectedPlace(),kept=again.marker,visits=again.districtStops
  const permit=again.districtAccess(),approved=again.routePlan
  again.reindex()
  assert.equal(sameDistrictAccess(again,permit),false)
  assert.equal(again.routePlan,approved)
  assert.ok(districtNote(again,destination))
  // A changed collision snapshot retires a walk even with the map closed.
  const wall=again.structures.pop()
  assert.deepEqual(wall,next.wall)
  again.reindex()
  assert.deepEqual([again.route,again.routePlan,again.directions],[null,null,null])
  assert.equal(again.marker,kept)
  assert.equal(again.districtStops,visits)
  again.structures.push(wall)
  again.reindex()
  assert.equal(districtNote(again,destination),'')
  assert.match(districtWalk(again,destination).error,/Check your visited districts/)
  await reopened.m.navigate()
  assert.equal(again.routePlan,null)
  assert.equal(again.marker,kept)
  await reopened.controls.findDistrict(false)
  await reopened.m.navigate()
  assert.equal(again.routePlan?.districtRole,rows[0].role)
  assert.equal(again.districtStops,visits)
  const snap=again.snapshot()
  assert.ok(snap.marker&&!snap.route&&!snap.navigation)
  await refreshRoomWalk(again,visits,asked.guide)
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
  return {actual,adjusted,rows,record:progress.districtStops,guide:asked.guide,attempts:writes,cold,
    walked,detour:detour.points.length,miss:dist(g.p,[rows[0].at[0],rows[0].at[2]])}
}

function reachRoad(g,to){
  const cross=(space,p,q,y)=>walkStep(space,p,q,y,.58)
  const detour=walkingRoute(g.space,g.p,g.y,to,(p,y)=>dist(p,to)<.62&&cross(g.space,p,to,y)!==undefined,8000,cross)
  assert.ok(detour.points)
  for(const p of [...detour.points.slice(1),to])go(g,p)
  return detour
}

// Start from a different native World and Land for each order. Replay
// the actual obstruction on the fresh terrain before comparing the two
// complete surveys, including every path, elevation and public return.
function oppositeOrder(world,reverse,original,sectors,book,reopened){
  const {seed}=world
  const first=bothCircuits(world,original,sectors,book,reopened)
  world=createWorld(seed,options)
  const request=homeRegionRequest(world),base={planKey:viewWorldKey(seed),revision:0}
  const other=survey(world,base,request,!reverse)
  assert.deepEqual(other.sectors.map(s=>s.key),sectors.map(s=>s.key).reverse())
  assert.deepEqual(other.r,original)
  const old=homeRegions(world,'host')
  assert.deepEqual(old.reservations,book.reservations)
  const second=bothCircuits(world,other.r,other.sectors,old,reopened)
  assert.deepEqual(second,first)
  return {order:sectors.map(s=>s.key),opposite:other.sectors.map(s=>s.key),first,second}
}

function bothCircuits(world,r,sectors,book,reopened){
  const {seed}=world,request=homeRegionRequest(world)
  const start=r.access.path[0]
  const g=new Game({seed,p:start.slice(),centre:world.home.p,town:world.home.name,yaw:0},
    {mode:'explore',nonce:0,testKit:false})
  g.integrateRing(sectors)
  g.readyAtSpawn(true)
  const open=circuit(world,g,r,book,go)
  // The same walker completes the last step through native collision.
  g.p=g.space.move(g.p,sub(start,g.p),g.y,.33,1.74)
  assert.deepEqual(g.p,start)
  g.updateContext()
  assert.ok(g.give('wall'))
  g.camYaw=heading(sub(r.access.path[1],g.p))
  assert.ok(g.use('wall'))
  assert.deepEqual(g.structures.at(-1),approaches[seed].wall)
  const grant=g.districtAccess()
  const actual=commitPublicAccess(grant.state,request,
    {world,seed,pair,resolveRole,coastalCeiling,eligibility:grant.eligibility},()=>g)
  assert.ok(actual.ok,actual.reason)
  assert.deepEqual(actual.receipt,reopened.actual)
  const moved=homeRegions(world,'host',districtBarriers(g),grant)
  assert.ok(moved.ok,moved.reason)
  assert.equal(moved.reservations.length,requiredRoles.length)
  assert.deepEqual(moved.reservations,reopened.adjusted.reservations)
  const detour=reachRoad(g,actual.receipt.access.path[0])
  const adjusted=circuit(world,g,actual.receipt,moved,go,{barriers:districtBarriers(g),access:grant})
  assert.ok(sameDistrictAccess(g,grant))
  return {open,adjusted,detour:detour.points.length,revision:grant.state.revision}
}

// Test the host adapter with a real measured result. The full exchange
// stays private. Only the player's signed-off footprint belongs in a save.
function retrySurvey(state,request,seed,result,identity){
  const {role,at}=identity,actor='guest'
  const {planKey,county,language,origin,region,extensions,cells,access,addresses,pitch,expansion}=result.receipt
  const resolution={planKey,schema:1,role,county,language,origin,region,at,
    extensions,cells,access,addresses,pitch:pitch??null,expansion:expansion??null}
  const record={actor,revision:state.revision,request,envelope:{schema:1,result,identity}}
  const source={...state,regionSync:{phase:'resolved',record}}
  const before=copy(source)
  const run=(state,action,acknowledged=null)=>syncCompileRegions(copy(state),{action,record:copy(record)},
    {seed,pair,role,request,resolution,actor,acknowledged})
  const dropped=run(source,'unload')
  assert.deepEqual(dropped.next,before)
  assert.deepEqual(dropped.receipt,{acknowledged:false,pending:true,view:null})
  const resumed=run(dropped.next,'reconnect')
  assert.ok(resumed.ok,resumed.reason)
  assert.equal(resumed.next.regionSync.phase,'published')
  assert.deepEqual(resumed.receipt.view.at,at)
  assert.deepEqual(run(resumed.next,'reload'),resumed)
  const crossed=run(resumed.next,'reconnect',{...record,actor:'host'})
  assert.equal(crossed.reason,'binding_conflict')
  assert.deepEqual(crossed.next,resumed.next)
  assert.deepEqual(crossed.events,[])
  const done=run(resumed.next,'reload',copy(record))
  assert.equal(done.next.regionSync.phase,'acknowledged')
  for(const action of ['unload','reload','reconnect']){
    const again=run(done.next,action)
    assert.deepEqual(again.next,done.next)
    assert.deepEqual(again.events,[])
    assert.equal(again.receipt.acknowledged,true)
    assert.equal(again.receipt.pending,false)
    assert.deepEqual(again.receipt.view,action==='unload'?null:resumed.receipt.view)
  }
  assert.deepEqual(copy(source),before)
}

async function play(seed,reverse){
  const world=createWorld(seed,options),state={planKey:viewWorldKey(seed),revision:0},request=homeRegionRequest(world)
  const {r,result,native,sectors}=survey(world,state,request,reverse)
  const census=homeCensus(world),book=homeRegions(world),host=homeRegions(world,'host')
  assert.ok(book.ok,book.reason)
  assert.deepEqual(book,host)
  assert.equal(book,homeRegions(world))
  assert.equal(book.region,census.region)
  assert.equal(book.language,census.language)
  assert.ok(!('reservations'in census))
  assert.equal(book.reservations.length,requiredRoles.length)
  retrySurvey(state,request,seed,result,native.get(requiredRoles[0]))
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
    const rebuilt=recoverRoute(row,world,'worker','reload')
    assert.ok(rebuilt?.view)
    assert.deepEqual(rebuilt.view.back,path)
    assert.equal(rebuilt.view.metres,metres)
    assert.equal(rebuilt.view.siteId,siteId)
    assert.equal(rebuilt.view.travelEligible,false)
    assert.equal(rebuilt.acknowledged,false)
    assert.deepEqual(recoverRoute(row,world,'guest','reconnect'),rebuilt)
    assert.deepEqual(recoverRoute(row,world,'guest','unload'),{pending:true,acknowledged:false,view:null})
    assert.ok(Object.isFrozen(row.destination.at))
  }
  const empty={planKey:state.planKey,rows:[]}
  for(const authority of ['worker','host'])assert.deepEqual(checkDistricts(world,{stops:empty,foot:null},authority),{here:null,known:[]})
  assert.equal(homeRegions(world,'visitor').reason,'invalid_consumer')
  world.worldPlan={key:'other',seed,version:1}
  assert.equal(homeRegions(world).reason,'version_conflict')
  assert.equal(recoverRoute(book.reservations[0],world,'guest','reconnect'),null)
  delete world.worldPlan
  const nonce=98153,land=new Land(world)
  const capital=land.generate(...world.home.p.map(tile),0,'explore','coarse',nonce)
  assert.equal(capital.census.planKey,state.planKey)
  assert.equal(capital.census.region,census.region)
  assert.equal(capital.census.language,census.language)
  const worker=await openWorker()
  try{
    const reopened=await changedEntrance(world,r,sectors,worker)
    const circuits=oppositeOrder(world,reverse,r,sectors,book,reopened)
    return {seed,reverse,...reopened,circuits}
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

test('Districts verify the public plot and return to a changed entrance only after a confirmed visit',async t=>{
  const visits=await exercise([['0',false],['00',true]])
  assert.notEqual(visits[0].guide.planKey,visits[1].guide.planKey)
  function summary({width,visits,legs,returned}){
    assert.ok(returned)
    return {width,stops:visits.length,functions:new Set(visits.map(v=>v.countyFunction)).size,
      links:legs.length,samples:legs.reduce((n,l)=>n+l.samples,0),
      leastCoast:Math.min(...legs.map(l=>l.coast)),maxOffset:Math.max(...legs.map(l=>l.offset)),returned}
  }
  for(const {seed,circuits:{order,opposite,first,second}} of visits){
    assert.deepEqual(summary(first.open),summary(second.open))
    assert.deepEqual(summary(first.adjusted),summary(second.adjusted))
    t.diagnostic('District walks '+JSON.stringify({seed,order,opposite,
      open:summary(first.open),adjusted:summary(first.adjusted)}))
  }
})
