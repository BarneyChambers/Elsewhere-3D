import assert from 'node:assert/strict'
import test from 'node:test'
import {WorldEngine} from '../tools/world-engine.mjs'
import {partition} from '../tools/population-grid.mjs'
import {canTalk,speak} from '../src/company.js'
import {infected} from '../src/horde.js'
import {CoopSession} from '../src/coop-session.js'
import {order,tickTicket} from '../src/crew/ticket.js'
import {ticketRules} from '../src/crew/ticket-story.js'
import {confirmedWait,departureProblem,stationWait} from '../src/reunion.js'
import {action,menuAction} from '../src/server-actions.js'
import {makeFrame,encodeFrame,applyFrame,refreshAfterAction} from '../src/server-frame.js'
import {SharedState,restoreState,validateGroup} from '../src/shared-state.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {beside,breakfast,config,party,platform,service,travel,wire} from './crew-party.mjs'
import {advance,flat,world} from './fixture.mjs'
import {house} from './raid-house.mjs'

const ticket=g=>g.partner.passbook.ticket
const intent=(g,key)=>menuAction('contactAction',key,g.partner)
const step=(g,id)=>intent(g,order(ticket(g),id))
const request={source:platform.id,id:service.id,line:service.line}

test('a follower regroups through a reopened door even if the guest owns the only infected',()=>{
  const room=new SharedState({mode:'explore',seed:'Unit',nonce:0})
  const make=role=>{
    const g=world({mode:'explore'},house())
    g.readyAtSpawn();g.seatId=role
    room.bind(role,g)
    return g
  }
  const host=make('host'),guest=make('guest')
  host.p=[0,-12.8]
  assert(speak(host,'join'))
  const a=host.partner
  a.p=[3.14,-14.68];host.p=[-3.32,-19.7]
  host.room=host.space.room(host.p,host.y)
  guest.p=[38,35]
  guest.enemies=[infected('distant',[55,35],472,true)]
  for(let i=0;i<240;i++){
    if(i===120){host.space.open.add('willow/5');host.navVersion++}
    partition([host,guest])
    advance(host,1/60);advance(guest,1/60)
    assert.equal(host.enemies.length,1)
    assert.equal(host.horde.owned.length,0)
    if(i<120)assert(a.p[1]>-16&&!canTalk(host,a))
    assert(!host.space.solid(a.p,a.y,.289,1.65))
  }
  assert(a.p[1]<-16&&canTalk(host,a))
})

test('a private companion pack follows the owner through baselines, early stock deltas and solo export',()=>{
  const room=new SharedState(config)
  const host=breakfast(party(0,{room}))
  room.sync()
  const guest=breakfast(party(0,{room,seat:'guest'}))
  room.sync()
  host.seatId='host';guest.seatId='guest'
  const mine=host.partner.id,theirs=guest.partner.id
  assert.notEqual(mine,theirs)
  assert.equal(host.cache,guest.cache)
  host.cache[mine]={soda:1};guest.cache[theirs]={water:3}
  const connect=(g,own,other)=>{
    const client=party(),tx={},rx={}
    client.serverReplica=true
    return ()=>{
      const frame=wire(makeFrame(g,tx))
      assert(!frame.stock?.some(row=>row[0]===other))
      assert(applyFrame(client,frame,rx))
      const exported=client.snapshot()
      assert.deepEqual(exported.cache[own],g.cache[own])
      assert.deepEqual(exported.storedExpiry[own],g.storedExpiry[own])
      assert(!Object.hasOwn(exported.cache,other)&&!Object.hasOwn(exported.storedExpiry,other))
      return frame
    }
  }
  const receive=connect(host,mine,theirs),visit=connect(guest,theirs,mine)
  assert(receive().stock.some(row=>row[0]===mine))
  visit()
  assert(!receive().stock)
  // A grant can be ready before the next actor packet. Neither player
  // has opened the loot panel, and the companion is out of view.
  host.partner.p=[110,0]
  host.cache[mine]={freshfish:2,bandage:1}
  host.storedExpiry[mine]={freshfish:host.clock+512}
  const change=receive()
  assert(!Object.hasOwn(change,'partner')&&change.stock.some(row=>row[0]===mine))
  visit()
  host.cache[mine]={};delete host.storedExpiry[mine]
  for(let i=4;i<=16;i++)receive()
  assert(receive().stock.some(row=>row[0]===mine))
  visit()
})

test('only an explicit confirmation for this follower at a real nearby stop can leave them behind',()=>{
  const g=breakfast(party()),a=g.partner
  const panel={fixture:platform,selected:service,leaveCrew:a.id}
  const command=menuAction('crewWait','confirm',panel)
  for(const cmd of ['ask','cancel','yes'])assert.equal(menuAction('crewWait',cmd,panel),null)
  assert.equal(menuAction('crewWait','confirm',{...panel,selected:null}),null)
  assert.equal(menuAction('crewWait','confirm',{...panel,selected:{}}),null)
  assert.equal(menuAction('crewWait','confirm',{...panel,leaveCrew:true}),null)
  assert.deepEqual(command,{cmd:'crewWait',k:a.id,source:platform.id})
  beside(g,{p:platform.p})
  assert(!action(g,command))
  a.p=[49,12]
  assert(departureProblem(g))
  for(const bad of [{k:'crew/another'},{source:'another'},{source:undefined}])assert(!action(g,{...command,...bad}))
  g.y=5
  assert(!action(g,command))
  g.y=0;g.p=[12,12]
  assert(!action(g,command))
  g.p=platform.p.slice()
  g.serverReplica=true
  assert(!stationWait(g,a.id,platform.id))
  g.serverReplica=false
  const pack=structuredClone(g.cache[a.id])
  assert(action(g,command))
  assert(!a.follow)
  assert(!action(g,command))
  assert.deepEqual(a.passbook.watch.p,[49,12])
  assert.deepEqual(g.cache[a.id],pack)
  assert.equal(departureProblem(g),'')
  assert(travel(g))
  assert.deepEqual(a.p,[49,12])
  assert(!a.passbook.rides)
})

test('the dedicated client waits for a separate action receipt and an actor frame, even after a late input ack',t=>{
  const server=breakfast(party()),client=party(),tx={},refresh=[],out=[]
  const socket={readyState:1,bufferedAmount:0,send:raw=>out.push(JSON.parse(raw)),close(){}}
  const online=new CoopSession({hello:{},origin:'https://example.invalid',socket:()=>socket,change(){}})
  t.after(()=>online.finish())
  client.serverReplica=true
  online.connect()
  Object.assign(online,{dedicated:true,state:'online',simReady:true})
  online.attach(client,reason=>refresh.push(reason))
  function send(actionAck=0,decisions=[]){
    const data=JSON.parse(encodeFrame(server,tx).raw)
    socket.onmessage({data:JSON.stringify({type:'frame',data,actionAck,seq:93,tick:data.seq,decisions})})
    assert.equal(online.state,'online',online.problem)
    return data
  }
  beside(server,{p:platform.p})
  server.partner.p=[49,12]
  send();send()
  const panel={fixture:platform,selected:service,leaveCrew:client.partner.id}
  assert(online.command(menuAction('crewWait','confirm',panel)))
  const seq=online.replica.crewWait=online.seq
  const {data}=out.at(-1)
  assert.equal(data.k,server.partner.id)
  assert(action(server,data))
  refreshAfterAction(tx,data)
  assert(!('partner' in send(seq,[[seq,true]])))
  assert.equal(online.replica.crewWait,seq)
  assert(client.partner.follow)
  assert(!refresh.includes('crewWait'))
  assert.equal(send(seq).partner.follow,false)
  assert.equal(online.replica.crewWait,undefined)
  assert(!client.partner.follow)
  assert.equal(refresh.filter(x=>x==='crewWait').length,1)
  assert(online.command(menuAction('crewWait','confirm',panel)))
  const stale=online.replica.crewWait=online.seq
  assert(!action(server,out.at(-1).data))
  assert(!confirmedWait(online.replica,{seq:999,data:{partner:client.partner}}))
  assert(!confirmedWait(online.replica,{actionAck:seq,data:{partner:client.partner}}))
  send(stale,[[stale,false]])
  assert.equal(online.replica.crewWait,undefined)
  assert.equal(refresh.filter(x=>x==='crewWait').length,2)
})

test('a local handover is private, advances only on the host and cannot be signed from the wrong floor or another seat',()=>{
  const room=new SharedState(config)
  const g=breakfast(party(0,{room})),other=party(0,{room,seat:'guest'})
  room.sync()
  const client=party(),tx={},reasons=[],rx={refresh:r=>reasons.push(r)}
  client.serverReplica=true
  function sync(){
    let f=makeFrame(g,tx)
    if(!Object.hasOwn(f,'partner'))f=makeFrame(g,tx)
    assert(applyFrame(client,wire(f),rx))
    assert.deepEqual(client.partner.passbook,g.partner.passbook)
  }
  sync()
  const choose=intent(g,'returnOpen0')
  assert(!action(other,choose))
  assert(!action(g,{...choose,source:'crew/another'}))
  assert(speak(client,choose.k))
  assert(speak(client,'wait'))
  assert(client.partner.follow)
  assert(!client.partner.passbook)
  assert(action(g,choose))
  assert(!action(g,choose))
  sync()
  const local=step(g,'Walk')
  assert(speak(client,local.k))
  assert(!ticket(client).stop)
  assert(action(g,local))
  sync()
  beside(client,ticket(client).stop)
  tickTicket(client,100)
  assert.equal(ticket(client).elapsed,0)
  assert(!action(g,step(g,'Sign')))
  beside(g,ticket(g).stop)
  tickTicket(g,.5)
  sync()
  const count=reasons.length
  tickTicket(g,.5);sync()
  assert.equal(reasons.length,count,'avoid redrawing an open page every frame')
  tickTicket(g,8)
  sync()
  assert.equal(reasons.at(-1),'crew')
  const cmd=step(g,'Sign'),score=structuredClone(client.skills)
  assert(speak(client,cmd.k))
  assert.deepEqual(client.skills,score)
  assert(!ticket(client).signed)
  g.y+=3;g.partner.y+=3
  assert(!action(g,cmd))
  beside(g,ticket(g).stop)
  assert(action(g,cmd))
  assert(!action(g,cmd)&&!action(other,cmd))
  sync()
  room.sync()
  const {shared,personal}=wire(room.checkpointGroup())
  validateGroup(config,personal,shared)
  assert(!shared.partner&&!personal.guest.partner?.passbook)
  const restored=party(0,{saved:restoreState(config,personal.host,shared)})
  assert.deepEqual(ticket(restored),ticket(g))
  assert(!speak(restored,cmd.k))
})

test('the dedicated travel transaction stamps once after a successful ring, survives a reconnect and ignores regroup',async t=>{
  let missing=false
  const terrain={async ask(op,{point,fixture,ticket,i,j}){
    if(op==='start')return {seed:config.seed,town:'Field',centre:[0,0],p:point||[0,0],yaw:0}
    if(op==='board'){
      if(fixture.id!==platform.id||ticket.id!==service.id||ticket.line!==service.line)return null
      return {p:service.p.slice(),centre:service.p.slice(),town:'Winter',trip:structuredClone(service)}
    }
    if(missing&&i>=4)throw Error('sector interrupted')
    const d=flat(i,j)
    if(!i&&!j)d.fixtures.push(structuredClone(platform))
    return d
  }}
  function open(initial){
    const room=new SharedState(config,initial)
    const engine=new WorldEngine(config,{terrain,bind:(seat,g)=>room.bind(seat,g)})
    t.after(()=>engine.close())
    return {engine,room}
  }
  const {engine,room}=open()
  const profile={outfit:'fisherman'}
  const host=breakfast(await engine.add('host',profile))
  const guest=await engine.add('guest',profile)
  room.sync()
  assert(action(host,intent(host,'returnOpen2')))
  beside(host,{p:platform.p})
  const before=host.clock
  missing=true
  assert.equal(await engine.board('host',request),null)
  assert.equal(host.clock,before)
  assert(!ticket(host).ride)
  missing=false
  assert.equal(await engine.board('host',{...request,id:'elsewhere'}),null)
  assert(await engine.board('host',request))
  assert.equal(host.clock,before+service.minutes)
  assert.equal(ticket(host).ride.to,service.name)
  assert.equal(host.partner.passbook.rides.length,1)
  assert(!guest.partner?.passbook)
  room.sync()
  const {shared,personal}=wire(room.checkpointGroup())
  validateGroup(config,personal,shared)
  const resumed=open(shared)
  const next=await resumed.engine.add('host',profile,restoreState(config,personal.host,shared))
  await resumed.engine.add('guest',profile,restoreState(config,personal.guest,shared))
  assert.deepEqual(ticket(next),ticket(host))
  assert(await resumed.engine.regroup('host'))
  assert.deepEqual(ticket(next),ticket(host))
  assert.equal(next.partner.passbook.rides.length,1)
  assert(action(next,step(next,'Desk')))
  beside(next,ticket(next).stop)
  assert(action(next,step(next,'Sign')))
})

test('native saves and actor frames reject damaged receipts and impossible chapter joins before replacing the actor',()=>{
  const g=breakfast(party())
  assert(speak(g,'returnOpen0')&&travel(g))
  assert(speak(g,order(ticket(g),'Desk')))
  const old=structuredClone(g.snapshot())
  delete old.partner.passbook
  assert.equal(validateSurvivor(old).partner.passbook,undefined)
  const frame=wire(makeFrame(g,{})),saved=structuredClone(g.snapshot())
  const client=party(),before=client.partner,rx={}
  for(const change of [
    b=>b.scout=b.ticket.stop,b=>b.more=true,b=>b.rides.length=0,b=>b.rides.push(b.rides[0],b.rides[0]),
    b=>b.rides[0].service='',b=>b.rides[0].to=' '.repeat(5),b=>b.rides[0].service='bad\nrow',
    b=>b.rides[0].kind='Atlas',b=>b.rides[0].metres=-1,b=>b.rides[0].minutes=0,b=>b.rides[0].day=0,
    b=>b.ticket.ride.service='forged',b=>delete b.ticket.ride,b=>b.ticket.stop.name='山'.repeat(97),
    b=>b.ticket.stop.p=[1,2,3],b=>b.ticket.stop.y='bad',b=>b.ticket.cart=3,b=>b.ticket.day=-2,
    b=>b.ticket.route='toString',b=>b.ticket.signed=0,b=>b.ticket.elapsed=0,b=>b.ticket.ride.duration=5,
    b=>b.favour='0',b=>b.event='gift',b=>b.event='back',b=>b.watch={name:'X',day:2},
    b=>b.gift={day:1,key:'lamp'},(_b,a)=>a.firstLight.stops.pop(),(_b,a)=>a.joined=false,
    (_b,a)=>delete a.round,(_b,a)=>a.round.ending='bogus',(_b,a)=>a.firstLight.stops[1].bearing=8
  ]){
    const state=structuredClone(saved),bad=wire(frame)
    for(const a of [state.partner,bad.partner])change(a.passbook,a)
    assert.throws(()=>validateSurvivor(state),/companion/,String(change))
    assert.throws(()=>applyFrame(client,bad,rx),/Invalid actor/,String(change))
    assert.equal(rx.last,undefined)
    assert.equal(client.partner,before)
  }
  assert(applyFrame(client,frame,rx))
  const local=breakfast(party(1))
  assert(speak(local,'returnOpen2')&&speak(local,order(ticket(local),'Walk')))
  for(const change of [t=>t.elapsed=-.2,t=>t.elapsed=ticketRules.seconds+.01,t=>t.signed=1,t=>delete t.stop]){
    const bad=structuredClone(local.snapshot())
    change(bad.partner.passbook.ticket)
    assert.throws(()=>validateSurvivor(bad),/companion/)
  }
})

test('long local names and two full receipts fit in a dedicated actor correction without a saved movement trail',()=>{
  const g=breakfast(party())
  const label='🚉'.repeat(100)
  g.street=label
  assert(speak(g,'returnOpen2'))
  for(let i=0;i<2;i++)assert(travel(g,{...service,from:label,name:label,ref:label}))
  assert(speak(g,order(ticket(g),'Desk')))
  const a=g.partner
  assert.equal(Array.from(ticket(g).ride.to).length,96)
  for(const s of [...a.firstLight.stops])s.name='界'.repeat(256)
  for(const s of [a.post,a.home,...a.round.sites])s.name='St '.repeat(820)
  validateSurvivor(structuredClone(g.snapshot()))
  const frame=JSON.parse(encodeFrame(g,{}).raw)
  assert(frame.partner)
  const length=JSON.stringify(frame.partner).length
  assert(length>12000&&length<24000)
  assert.deepEqual(frame.partner.trail,[])
  const client=party()
  assert(applyFrame(client,frame,{}))
  assert.deepEqual(ticket(client),ticket(g))
})
