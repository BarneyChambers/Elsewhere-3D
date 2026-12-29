import assert from 'node:assert/strict'
import test from 'node:test'
import {viewWorldKey} from '../Elsewhere/app/view-link.js'
import {worldIdentity} from '../Elsewhere/src/world-contract.js'
import {CoopSession} from '../src/coop-session.js'
import {applyRoute,journeyChange,plannedTicket} from '../src/itinerary.js'
import {encodeFrame} from '../src/server-frame.js'
import {SharedState,restoreState} from '../src/shared-state.js'
import {WorldEngine} from '../tools/world-engine.mjs'
import {beside,config,dawn,party,platform,service} from './crew-party.mjs'
import {flat} from './fixture.mjs'

const trip={source:platform.id,id:service.id,line:service.line}
const ticket={...service,origin:'physical-station',from:platform.name,
  boarding:{schema:1,id:platform.id,p:platform.p,planKey:viewWorldKey(config.seed)}}
const landing={p:[744,8],centre:[733,21],town:'Winter',yaw:0,trip:ticket}
const marker=[814,8]

function room(){
  const sockets=[]
  const session=new CoopSession({origin:'https://example.invalid',hello:{seed:config.seed,build:'fixture'},change(){},socket(){
    const socket={readyState:1,sent:[],
      send(text){this.sent.push(JSON.parse(text))},
      receive(m){this.onmessage({data:JSON.stringify(m)})},
      close(){this.readyState=2}}
    sockets.push(socket)
    return socket
  }})
  function enter(socket,token='fixture-seat'){
    socket.onopen()
    socket.receive({type:'welcome',role:'host',game:config,durable:true,dedicated:true,room:'a'.repeat(32),token,
      worldId:worldIdentity(config),planKey:viewWorldKey(config.seed)})
    if(!session.requested)session.load()
    socket.receive({type:'ready'})
    assert.equal(session.simReady,true)
  }
  session.connect()
  enter(sockets[0])
  return {session,sockets,enter}
}

async function lost(t,{paid=true,edit=()=>{},token,dropFirst=false,trimFirst=false,invalid=false}={}){
  t.mock.timers.enable({apis:['setTimeout']})
  const shared=new SharedState(config)
  const actor=dawn(party(0,{room:shared})),g=dawn(party())
  for(const survivor of [actor,g])beside(survivor,{p:platform.p})
  g.marker=marker
  applyRoute(g,{mode:'transit',legs:[
    {role:'walk',p:[[0,0],platform.p]},
    {role:'ride',from:{fixture:platform.id},to:{id:service.id},line:service.line,p:[platform.p,service.p]},
    {role:'walk',p:[landing.p,marker]}]})
  const {session,sockets,enter}=room()
  const engine=new WorldEngine(config,{terrain:{async ask(op,{i,j}){
    if(op==='board')return structuredClone(landing)
    assert.equal(op,'tile')
    return flat(i,j)
  }}})
  engine.games.set('host',actor)
  try{
    session.attach(g)
    const hint={ticket,change:journeyChange(g,platform,ticket)}
    const response=session.regroup(null,trip,hint)
    const packet=sockets[0].sent.at(-1)
    assert.deepEqual(packet,{type:'regroup',point:null,trip})
    if(paid){
      assert.deepEqual((await engine.board('host',packet.trip)).p,landing.p)
      const checkpoint=shared.checkpointGroup()
      const saved=restoreState(config,checkpoint.personal.host,checkpoint.shared)
      assert.deepEqual(saved.p,landing.p)
      assert.equal(saved.stats.journeys,1)
      assert.equal(saved.tickets[0].origin,ticket.origin)
    }
    await t.mock.timers.tick(30000)
    assert.equal(await response,null)
    await t.mock.timers.tick(800)
    assert.equal(sockets.length,2)
    const next=sockets[1]
    enter(next,token)
    assert.deepEqual(next.sent.map(m=>m.type),['resume','load','active'])
    sockets[0].receive({type:'destination',point:landing.p})
    const context={}
    const data=JSON.parse(encodeFrame(actor,context).raw)
    const send=frame=>next.receive({type:'frame',tick:frame.seq,seq:0,held:0,actionAck:0,peer:null,net:{},data:frame})
    edit(data,g)
    if(trimFirst)delete data.tickets
    if(!dropFirst)send(data)
    if(invalid){
      assert.equal(session.state,'closed')
      assert.match(session.problem,/Could not apply the server update/)
      assert.equal(sockets.flatMap(s=>s.sent).filter(m=>m.type==='regroup').length,1)
      return {g,actor}
    }
    if(dropFirst||trimFirst){
      for(let seq=2;seq<=17;seq++){
        assert.equal(g.routePlan.cursor,0)
        send(JSON.parse(encodeFrame(actor,context).raw))
      }
    }
    assert.equal(session.state,'online',session.problem)
    const delta=JSON.parse(encodeFrame(actor,context).raw)
    assert.equal(delta.arrival,undefined)
    send(delta)
    assert.equal(session.state,'online',session.problem)
    assert.equal(sockets.flatMap(s=>s.sent).filter(m=>m.type==='regroup').length,1)
    return {g,actor}
  }finally{
    session.finish()
    engine.close()
  }
}

test('a lost paid arrival restores the actual town and next walk on the same seat exactly once',async t=>{
  const {g,actor}=await lost(t)
  assert.deepEqual(g.p,landing.p)
  assert.equal(g.town,landing.town)
  assert.deepEqual(g.centre,landing.centre)
  assert.equal(g.routePlan.cursor,2)
  assert.deepEqual(g.route,[landing.p,marker])
  assert.equal(plannedTicket(g,platform,ticket),false)
  assert.equal(g.clock,actor.clock)
  assert.equal(g.stats.journeys,1)
  assert.equal(g.tickets.length,1)
  assert.equal(g.partner.passbook.rides.length,1)
})

test('an interrupted uncommitted trip stays available at the departure station',async t=>{
  const {g}=await lost(t,{paid:false})
  assert.notEqual(g.town,landing.town)
  assert.equal(g.routePlan.cursor,0)
  assert.equal(plannedTicket(g,platform,ticket),true)
  assert.equal(g.stats.journeys||0,0)
})

for(const [reason,options] of [
  ['a different seat',{token:'replacement-seat'}],
  ['an unrelated ticket',{edit:f=>{f.tickets[0].origin='different-station'}}],
  ['a mismatched landing',{edit:f=>{f.p=[50,30]}}],
  ['an old server without landing metadata',{edit:f=>{delete f.arrival}}]
])test('a lost arrival does not advance the route on '+reason,async t=>{
  const {g}=await lost(t,options)
  assert.notEqual(g.town,landing.town)
  assert.equal(g.routePlan.cursor,0)
  assert.equal(plannedTicket(g,platform,ticket),true)
})

test('a confirmed fare does not replace directions selected while reconnecting',async t=>{
  const newPin=[900,41]
  const {g}=await lost(t,{edit(frame,g){
    g.marker=newPin
    applyRoute(g,{mode:'walk',p:[landing.p,newPin]})
  }})
  assert.equal(g.town,landing.town)
  assert.deepEqual(g.centre,landing.centre)
  assert.equal(g.marker,newPin)
  assert.deepEqual(g.route,[landing.p,newPin])
})

for(const [reason,options] of [
  ['the streamed first frame was dropped',{dropFirst:true}],
  ['the first snapshot deferred receipts',{trimFirst:true}]
])test('the next full snapshot restores the journey if '+reason,async t=>{
  const {g}=await lost(t,options)
  assert.equal(g.town,landing.town)
  assert.deepEqual(g.centre,landing.centre)
  assert.equal(g.routePlan.cursor,2)
  assert.equal(g.stats.journeys,1)
})

for(const [reason,options] of [
  ['a missing boarding time',{edit:f=>{delete f.tickets[0].at}}],
  ['a missing boarding position',{edit:f=>{delete f.tickets[0].p}}],
  ['a malformed boarding position',{edit:f=>{f.tickets[0].p=['near',0]}}],
  ['a negative time charge',{edit:f=>{f.tickets[0].minutes=-1}}]
])test('the reconnect frame is refused before mutation for '+reason,async t=>{
  const {g}=await lost(t,{...options,invalid:true})
  assert.deepEqual(g.p,platform.p)
  assert.notEqual(g.town,landing.town)
  assert.equal(g.routePlan.cursor,0)
  assert.equal(g.stats.journeys||0,0)
  assert.equal(g.tickets?.length||0,0)
})
