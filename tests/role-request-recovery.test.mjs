import assert from 'node:assert/strict'
import test from 'node:test'
import {Generator} from '../src/files.js'
import {World} from '../Elsewhere/src/world.js'
import {arrival,departures} from '../src/transit.js'
import {flat} from './fixture.mjs'
import {beside,config,dawn,party,platform,service} from './crew-party.mjs'
import {WorldEngine} from '../tools/world-engine.mjs'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {viewWorldKey} from '../Elsewhere/app/view-link.js'

const seed='00',key=viewWorldKey(seed)
const selection={id:'station',p:[0,0]}
const reason='binding_conflict'
const reset='This trip is no longer available. Reopen departures at the station.'
const view=(action='refresh_selection')=>({preview:null,success:false,locked:false,action})
const rejected=p=>p.then(()=>assert.fail('expected an error'),error=>error)
const tuples=[
  ['binding_conflict','refresh_selection'],['version_conflict','reload_matching_world'],
  ['missing_required_role','reload_manifest'],['duplicate_binding','reload_manifest'],
  ['alias_cycle','reload_manifest'],['missing_provider','reconnect_provider'],
  ['stale_reply','request_fresh_reply'],['invalid_reply','request_fresh_reply']
]

// Only delivery is controlled. Exercise the actual waiting/pending maps,
// handshake correlation, promise settlement and public request methods.
function browser(){
  const sent=[]
  const transport={postMessage:q=>sent.push(q),terminate(){}}
  const client=new Generator({create:()=>transport})
  return {sent,waiting:client.waiting,close:()=>client.close(),
    ask:(op,args)=>client.ask(op,args),reply:msg=>transport.onmessage({data:msg})}
}
function room(){
  const engine=new WorldEngine({seed,nonce:0,mode:'explore'})
  const {terrain}=engine,worker=terrain.worker,sent=[]
  worker.postMessage=q=>sent.push(q)
  return {sent,waiting:terrain.pending,close:()=>engine.close(),
    ask:(op,args)=>terrain.ask(op,args),reply:msg=>worker.emit('message',msg)}
}
function plain(error,message){
  assert(error instanceof Error)
  assert.equal(error.message,message)
  assert.equal(Object.hasOwn(error,'view'),false)
  assert.equal(Object.hasOwn(error,'code'),false)
}
function recovery(error,code,expected){
  assert(error instanceof Error)
  assert.equal(error.code,code)
  assert.deepEqual(error.view,expected)
  assert.notEqual(error.view,expected)
  assert(Object.isFrozen(error.view))
}

async function exercise(host){
  const session=host?room():browser()
  const {waiting,ask,reply,sent}=session
  const operation=host?'board':'departures'
  const params={seed,fixture:selection,ticket:{id:'destination',line:'line'}}
  const failure=(msg={},op=operation)=>{
    const result=rejected(ask(op,op==='start'?{seed,nonce:1,point:[0,0]}:params))
    const {id}=sent.at(-1)
    reply({id,error:reason,...msg})
    assert.equal(waiting.has(id),false)
    return result
  }
  try{
    const first=ask(operation,params),pending=sent.at(-1)
    const other=rejected(ask(operation,params)),current=sent.at(-1)
    assert.equal(waiting.size,2)
    reply({id:current.id+30,error:reason,view:view()})
    assert.equal(waiting.size,2)
    const advisory=view()
    reply({id:current.id,error:reason,view:advisory})
    const retained=await other
    reply({id:current.id,error:reason,view:view()})
    assert.deepEqual([...waiting.keys()],[pending.id])
    const data=host?null:{trips:[]}
    reply({id:pending.id,seed,planKey:key,generator:GENERATOR_ID,data})
    assert.deepEqual(await first,data)
    recovery(retained,reason,advisory)
    advisory.action='reload_manifest'
    assert.equal(retained.view.action,'refresh_selection')
    assert.equal(waiting.size,0)
    for(const [error,action] of tuples){
      const hint=view(action)
      const response=await failure({error,view:hint})
      recovery(response,error,hint)
      assert.equal(response.message,error)
    }
    const expired=await failure({error:reset,view:view()},'board')
    assert.equal(expired.message,reset)
    recovery(expired,reason,view())
    if(!host){
      plain(await failure({error:reset,view:view()}),reset)
      recovery(await failure({view:view()},'details'),reason,view())
    }
    plain(await failure({view:view()},'start'),reason)
    plain(await failure(),reason)
    for(const bad of [
      {view:view('reload_matching_world')},{view:view('unknown')},
      {view:{...view(),preview:{}}},{view:{...view(),locked:true}},{view:{...view(),success:true}},
      {view:{...view(),extra:true}},{view:null},{view:[]},{view:'refresh_selection'},
      {view:{action:'refresh_selection'}},{view:Object.create(view())},
      {view:{...view(),action:['refresh_selection']}},
      {view:view(),seed:'0'},{view:view(),planKey:viewWorldKey('0')},
      {view:view(),generator:'other'},{view:view(),extra:'unrelated'},
      {error:'unexpected',view:view()},{error:'constructor',view:view()},
      {error:'__proto__',view:view()},{error:'binding_conflict ',view:view()}
    ])plain(await failure(bad),bad.error??reason)
    let reads=0
    const getter=Object.defineProperty(view(),'action',{get(){reads++;throw Error('unexpected accessor')}})
    plain(await failure({view:getter}),reason)
    assert.equal(reads,0)
    assert.equal(waiting.size,0)
    const old=rejected(ask(operation,params)),prior=sent.at(-1)
    if(!host){
      const start=ask('start',{seed:'0',nonce:1})
      const spawn={seed:'0',generator:GENERATOR_ID,p:[0,0],centre:[0,0],town:'Field',yaw:0}
      reply({id:sent.at(-1).id,seed:'0',planKey:viewWorldKey('0'),generator:GENERATOR_ID,data:spawn})
      assert.deepEqual(await start,spawn)
      reply({id:prior.id,error:reason,view:view()})
      plain(await old,reason)
    }else{
      reply({id:prior.id,error:reason,view:view()})
      recovery(await old,reason,view())
    }
    assert.equal(waiting.size,0)
  }finally{
    session.close()
    assert.equal(waiting.size,0)
  }
}
test('the browser preserves matching station advice without affecting another request',()=>exercise(false))
test('the room preserves matching station advice without affecting another request',()=>exercise(true))

// Both production requesters receive the same refusal from real station code.
// The host regenerates its timetable. The local player submits the saved ticket.
test('a moved station stays recoverable and a retry keeps its own world key',async()=>{
  for(const seed of ['0','00']){
    const w=new World(seed,{cacheScale:.06})
    const levels=w.cityLevels()
    const stop=levels.find(f=>f.transit?.kind==='station')
    const lift=levels.find(f=>f.transit?.kind==='lift'&&f.stationId===stop.id)
    const fixture={id:lift.id,p:lift.p[0].slice()}
    const [ticket]=departures(w,fixture).trips
    const moved=structuredClone(ticket)
    moved.boarding.p[0]++
    const browserClient=browser()
    const engine=new WorldEngine({seed,nonce:0,mode:'explore'})
    try{
      const local=rejected(browserClient.ask('board',{seed,trip:moved,nonce:0}))
      assert.throws(()=>arrival(w,moved),error=>{
        assert.equal(error.message,reset)
        browserClient.reply({id:browserClient.sent.at(-1).id,error:error.message,view:error.view})
        return true
      })
      recovery(await local,reason,view())
      const selection={id:ticket.id,line:ticket.line}
      const board=fixture=>engine.terrain.ask('board',{fixture,ticket:selection})
      recovery(await rejected(board(moved.boarding)),reason,view())
      const accepted=await board(ticket.boarding)
      assert.deepEqual(accepted.trip,ticket)
      assert.deepEqual(accepted.p,arrival(w,ticket))
      assert.equal(accepted.trip.boarding.planKey,viewWorldKey(seed))
      assert.equal(engine.terrain.pending.size,0)
    }finally{
      browserClient.close()
      engine.close()
    }
  }
})

const budget=25000
const flush=()=>new Promise(resolve=>setImmediate(resolve))
const send=(worker,{id,seed,planKey,generator},data)=>
  worker.emit('message',{id,seed,planKey,generator,data:structuredClone(data)})
const replyTile=(worker,q)=>send(worker,q,flat(q.i,q.j))
function boardingRoom(t){
  t.mock.timers.enable({apis:['setTimeout']})
  const engine=new WorldEngine(config)
  const {terrain}=engine,{worker,pending}=terrain
  const g=dawn(party())
  beside(g,{p:platform.p})
  engine.games.set('host',g)
  const state=()=>structuredClone({p:g.p,time:g.clock,food:g.food,water:g.water,
    stats:g.stats,rides:g.partner.passbook?.rides})
  const before=state()
  const request={source:platform.id,id:service.id,line:service.line}
  // Beyond the passbook radius from the timetable position. Only a confirmed
  // landing may credit this ride, even when an old reply resurfaces.
  const p=[service.p[0]+64,service.p[1]]
  const location={p,centre:p,town:'Winter',yaw:0,trip:service}
  const boarding=[],tiles=[]
  worker.postMessage=q=>{
    if(q.op==='board')boarding.push(q)
    else{
      assert.equal(q.op,'tile')
      tiles.push(q)
      if(tiles.length>1)replyTile(worker,q)
    }
  }
  const board=()=>engine.board('host',request)
  const left=()=>{
    assert.deepEqual(state(),before)
    assert.equal(engine.loading.size,0)
  }
  return {engine,terrain,worker,pending,g,state,before,request,location,p,board,boarding,tiles,left}
}

test('a lost boarding and a late shared landing cannot strand or charge the traveller',async t=>{
  const {engine,terrain,worker,pending,g,state,before,request,location,p,
    board,boarding,tiles,left}=boardingRoom(t)
  try{
    const first=board()
    assert.equal(await board(),null)
    assert.equal(boarding.length,1)
    t.mock.timers.tick(budget-1)
    assert(engine.loading.has('host'))
    const neighbour=terrain.ask('board',{fixture:platform,ticket:request})
    t.mock.timers.tick(1)
    const remaining=[...pending.keys()]
    send(worker,boarding[1],null)
    assert.equal(await neighbour,null)
    assert.deepEqual(remaining,[boarding[1].id])
    assert.equal(await first,null)
    left()
    const interrupted=board()
    send(worker,boarding[0],location)
    assert.deepEqual([...pending.keys()],[boarding[2].id])
    // A slow timetable plus a slow sector must share one total budget.
    t.mock.timers.tick(16000)
    send(worker,boarding[2],location)
    await flush()
    assert.equal(tiles.length,1)
    const shared=tiles[0]
    const other=terrain.ask('tile',{i:shared.i,j:shared.j})
    t.mock.timers.tick(budget-16001)
    assert(engine.loading.has('host'))
    t.mock.timers.tick(1)
    await flush()
    left()
    assert.equal(await interrupted,null)
    assert.deepEqual([...pending.keys()],[shared.id])
    t.mock.timers.tick(32000-budget)
    replyTile(worker,shared)
    const sector=await other
    assert.deepEqual(sector.origin,flat(shared.i,shared.j).origin)
    assert.equal(tiles.length,1)
    left()
    const retry=board()
    send(worker,boarding[3],location)
    send(worker,boarding[3],location)
    assert.deepEqual((await retry).p,p)
    assert.equal(boarding.length,4)
    assert.equal(tiles.length,9)
    assert.equal(g.stats.journeys,(before.stats.journeys||0)+1)
    assert.equal(g.stats.transit,(before.stats.transit||0)+service.metres)
    assert.equal(g.clock,before.time+service.minutes)
    assert.equal(g.partner.passbook.rides.length,1)
    assert.equal(g.partner.passbook.rides[0].to,service.name)
    const done=state()
    send(worker,boarding[0],location)
    t.mock.timers.tick(30000)
    assert.equal(await board(),null)
    assert.deepEqual(state(),done)
    assert.equal(engine.loading.size,0)
    assert.equal(pending.size,0)
  }finally{engine.close()}
})

test('a live sector stream keeps its coalesced landing tile past the movement deadline',async t=>{
  const {engine,terrain,worker,pending,p,location,board,boarding,tiles,left}=boardingRoom(t)
  const peer=party()
  beside(peer,{p})
  engine.startStream(peer)
  const stream=engine.streams.get(peer)
  const view={addTile(){},removeTile(){}}
  try{
    stream.advance(view,0)
    assert.equal(tiles.length,1)
    const [shared]=tiles
    const move=board()
    send(worker,boarding[0],location)
    await flush()
    assert.equal(tiles.length,1)
    assert.deepEqual([...pending.keys()],[shared.id])
    t.mock.timers.tick(31000)
    await flush()
    assert.doesNotThrow(()=>stream.advance(view,0))
    left()
    assert.equal(await move,null)
    assert.equal(terrain.error,undefined)
    assert.deepEqual([...pending.keys()],[shared.id])
    replyTile(worker,shared)
    await flush()
    await flush()
    const key=flat(shared.i,shared.j).key
    assert(stream.ready.some(({data})=>data.key===key))
    assert.doesNotThrow(()=>stream.advance(view,0))
    assert(peer.space.sectors.has(key))
    assert.equal(tiles.filter(q=>q.i===shared.i&&q.j===shared.j).length,1)
    left()
  }finally{stream.close();engine.close()}
})

test('a delayed timer cannot authorize an overdue fare on the final landing tile',async t=>{
  const {engine,worker,location,board,boarding,left}=boardingRoom(t)
  let now=0,count=0
  t.mock.method(performance,'now',()=>now)
  worker.postMessage=q=>{
    if(q.op==='board')boarding.push(q)
    else{
      if(++count===9)now=budget
      replyTile(worker,q)
    }
  }
  try{
    const move=board()
    send(worker,boarding[0],location)
    assert.equal(await move,null)
    assert.equal(count,9)
    left()
  }finally{engine.close()}
})

test('an expired fast-travel lookup leaves a shared ordinary spawn alone',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const engine=new WorldEngine({seed,nonce:0,mode:'explore'})
  const {terrain}=engine,{worker,pending}=terrain
  const sent=[]
  worker.postMessage=q=>sent.push(q)
  const g=party(0,{mode:'explore'})
  engine.games.set('host',g)
  try{
    const p=g.p.slice()
    const start=terrain.ask('start',{})
    const move=engine.travel('host',[6,1])
    assert.equal(sent.length,2)
    t.mock.timers.tick(budget)
    const arrival={seed,generator:GENERATOR_ID,p:[6,1],centre:[0,0],town:'Field',yaw:0}
    const remaining=[...pending.keys()]
    send(worker,sent[0],arrival)
    assert.deepEqual(await start,{...arrival,planKey:key})
    assert.deepEqual(remaining,[sent[0].id])
    assert.equal(await move,null)
    send(worker,sent[1],arrival)
    await flush()
    assert.deepEqual(g.p,p)
    assert.equal(engine.loading.size,0)
    assert.equal(pending.size,0)
    assert.equal(sent.length,2)
  }finally{engine.close()}
})
