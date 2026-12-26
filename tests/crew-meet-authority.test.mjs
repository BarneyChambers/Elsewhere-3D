import assert from 'node:assert/strict'
import test from 'node:test'
import {WorldEngine} from '../tools/world-engine.mjs'
import {campRequest,planCamp} from '../src/camp-plan.js'
import {campTag} from '../src/camp/state.js'
import {speak} from '../src/company.js'
import {callIndex,meeting} from '../src/crew/meet-record.js'
import {crewMeet,meetingReply,previewMeeting,stopRequest} from '../src/crew/meet-order.js'
import {crewChanged} from '../src/crew/passbook.js'
import {order} from '../src/crew/ticket.js'
import {action,menuAction} from '../src/server-actions.js'
import {applyFrame,encodeFrame,makeFrame,refreshAfterAction} from '../src/server-frame.js'
import {restoreState,SharedState,validateGroup} from '../src/shared-state.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {breakfast,config,dawn,party,platform,service,travel,wire} from './crew-party.mjs'
import {agree,arrive,discuss,split,steps} from './crew-meeting.mjs'
import {flat} from './fixture.mjs'

test('a request names this actor and both initial poses. The host verifies every walked metre and chooses the point',()=>{
  const g=split(),a=g.partner,initial=structuredClone(a)
  const q=previewMeeting(g,'half').request
  assert(q)
  for(const mutate of [{source:'crew/other'},{source:undefined},{sequence:-1},{sequence:'0'},{anchor:'lamp'},
    {k:'retry'},{k:'toString'},{caller:[11,11]},{callerY:3},{start:[47,57]},{startY:-6},
    {following:true},{point:[Infinity,0]},{point:[80,63]},{point:[...q.point,1]},{height:null},
    {height:q.height-3},{height:NaN},{anchor:{p:q.point}},{anchor:'camp/1'.repeat(20)}]){
    assert(!action(g,{...q,...mutate}),JSON.stringify(mutate))
    assert.deepEqual(a,initial)
  }
  g.serverReplica=true
  assert(!crewMeet(g,q))
  g.serverReplica=false
  const water=g.space.water
  g.space.water=([x])=>Math.abs(x-8)<1
  assert(!action(g,q))
  assert.deepEqual(a,initial)
  g.space.water=water
  assert(action(g,{...q,path:[[99,27]],origin:'forged',cause:'ticket',phase:'ready'}))
  assert(!action(g,q))
  assert(!previewMeeting(g,'half').request)
  const t=meeting(a)
  assert.equal(t.phase,'walking')
  assert.equal(t.cause,'watch')
  assert.notEqual(t.origin,'forged')
  assert(!t.path)
  assert.deepEqual(t.site.p,q.point)
  assert.deepEqual(a.p,initial.p)
  g.p=[300,0]
  steps(g)
  assert.equal(t.phase,'away')
  const place=a.p.slice()
  steps(g,180)
  assert.deepEqual(a.p,place)
  g.p=q.caller
  const replacement=previewMeeting(g,'retry').request,cancel=stopRequest(a)
  assert(replacement)
  assert(action(g,cancel))
  assert(!action(g,cancel))
  assert(!action(g,replacement))
  assert(a.passbook.watch.open)
  agree(g)
  assert(!action(g,cancel))
  assert(!action(g,replacement))
})

test('private orders replicate without client motion. A guest can rejoin mid-walk and finish just their own agreement',()=>{
  const room=new SharedState(config)
  const host=split(dawn(party(0,{room}))),guest=split(dawn(party(0,{room,seat:'guest'})))
  room.sync()
  const a=guest.partner,other=host.partner
  assert.notEqual(a.id,other.id)
  const client=party(),tx={},reasons=[],rx={refresh:reason=>reasons.push(reason)}
  client.serverReplica=true
  function sync(){
    let frame=JSON.parse(encodeFrame(guest,tx).raw)
    if(!Object.hasOwn(frame,'partner'))frame=JSON.parse(encodeFrame(guest,tx).raw)
    assert(applyFrame(client,frame,rx))
    assert.deepEqual(client.partner.passbook,a.passbook)
    return frame
  }
  sync()
  const before=structuredClone(other),request=previewMeeting(client,'half').request
  assert(request)
  assert(!action(host,request))
  assert(action(guest,request))
  refreshAfterAction(tx,request)
  assert(tx.crewPending)
  assert(!meeting(client.partner))
  const frame=sync()
  assert.equal(frame.partner.passbook.meetings.active.phase,'walking')
  assert.equal(reasons.at(-1),'crew')
  const p=client.partner.p.slice()
  steps(client,120)
  assert.deepEqual(client.partner.p,p)
  const log=reasons.length,old=structuredClone(a)
  steps(guest,100)
  assert(!crewChanged(old,a))
  sync()
  assert.equal(reasons.length,log)
  room.sync()
  const {personal,shared}=wire(room.checkpointGroup())
  validateGroup(config,personal,shared)
  assert(!shared.partner)
  assert(!meeting(personal.host.partner))
  const resumed=new SharedState(config,shared)
  const next=party(0,{room:resumed,seat:'guest',saved:restoreState(config,personal.guest,shared)})
  const otherSeat=party(0,{room:resumed,saved:restoreState(config,personal.host,shared)})
  assert.deepEqual(next.partner.passbook,a.passbook)
  assert.deepEqual(next.partner.p,a.p)
  assert.deepEqual(next.cache[a.id],guest.cache[a.id])
  const site=arrive(next)
  const reply=menuAction('contactAction',meetingReply(a,'walk'),a)
  assert(!action(next,reply))
  next.p=site.p.slice()
  assert(!action(next,{...reply,source:undefined}))
  assert(!action(next,{...reply,source:other.id}))
  assert(!action(otherSeat,reply))
  assert(!action(next,{...reply,k:meetingReply(a,'early')}))
  assert(action(next,reply))
  assert(!action(next,reply))
  assert.equal(next.partner.passbook.meetings.history[0].decision,'walk')
  assert(!otherSeat.partner.passbook.meetings)
  assert.deepEqual(other,before)
  resumed.sync()
  const check=wire(resumed.checkpointGroup())
  validateGroup(config,check.personal,check.shared)
  assert(restoreState(config,check.personal.guest,check.shared).partner.follow)
  assert(!restoreState(config,check.personal.host,check.shared).partner.follow)
  const count=reasons.length
  arrive(guest)
  sync()
  assert.equal(reasons.length,count+1)
  guest.p=site.p.slice()
  client.p=site.p.slice()
  assert(speak(client,reply.k))
  assert(!client.partner.follow&&meeting(client.partner))
  assert(action(guest,reply))
  refreshAfterAction(tx,reply)
  sync()
  assert(client.partner.follow&&!meeting(client.partner))
})

test('moving the shared crate keeps its contents but cannot change a private rendezvous behind the owner’s back',()=>{
  const room=new SharedState(config)
  const g=split(dawn(party(0,{room}))),other=party(0,{room,seat:'guest'})
  room.sync()
  other.p=[13,15];other.y=0;other.camYaw=0
  assert(other.build('stash'))
  room.sync()
  const crate=other.structures.at(-1)
  other.cache[crate.id].wood=2
  const plan=agree(g,'camp')
  assert.equal(plan.anchor.id,crate.id)
  steps(g,30)
  other.camYaw=Math.PI/3
  const request=campRequest(planCamp(other,crate.type,0,campTag(other,crate)))
  assert(request&&action(other,request))
  room.sync()
  steps(g,52)
  assert.equal(meeting(g.partner).phase,'site')
  assert.deepEqual(meeting(g.partner).anchor,plan.anchor)
  assert.equal(g.cache[crate.id].wood,2)
  assert(!previewMeeting(g,'retry').request)
  const next=agree(g,'camp')
  assert.deepEqual(next.anchor.p,request.point)
  assert.equal(next.anchor.id,crate.id)
  room.sync()
  const {personal,shared}=wire(room.checkpointGroup())
  validateGroup(config,personal,shared)
  const saved=restoreState(config,personal.host,shared)
  const resumed=party(0,{saved})
  assert.deepEqual(meeting(resumed.partner).anchor,next.anchor)
  arrive(resumed)
  discuss(resumed)
  assert.equal(resumed.cache[crate.id].wood,2)
})

test('station confirmation names the exact agreement. A real dedicated journey cannot pick up either walker',async t=>{
  const terrain={async ask(op,{point,i,j}){
    if(op==='start')return {seed:config.seed,town:'Field',centre:[0,0],p:point||[0,0],yaw:0}
    if(op==='board')return {p:service.p.slice(),centre:service.p.slice(),town:'Winter',trip:structuredClone(service)}
    const d=flat(i,j)
    if(!i&&!j)d.fixtures.push(structuredClone(platform))
    return d
  }}
  const room=new SharedState(config),engine=new WorldEngine(config,{terrain,bind:(seat,g)=>room.bind(seat,g)})
  t.after(()=>engine.close())
  const g=split(dawn(await engine.add('host',{outfit:'fisherman'})),[4,12]),a=g.partner
  room.sync()
  const trip={source:platform.id,id:service.id,line:service.line}
  const panel={selected:service,fixture:platform,leaveCrew:a.id}
  agree(g)
  const before=g.clock
  assert.equal(await engine.board('host',trip),null)
  assert.equal(g.clock,before)
  assert(!action(g,menuAction('crewWait','confirm',panel)))
  const old=menuAction('crewWait','confirm',{...panel,leaveAt:callIndex(a)})
  assert(action(g,stopRequest(a)))
  agree(g)
  assert(!action(g,old))
  steps(g,30)
  const p=a.p.slice()
  const request=menuAction('crewWait','confirm',{...panel,leaveAt:callIndex(a)})
  assert(action(g,request))
  assert(!action(g,request))
  assert(await engine.board('host',trip))
  assert.equal(g.clock,before+service.minutes)
  assert.deepEqual(a.p,p)
  assert(!a.passbook.rides)
  assert(!meeting(a)&&a.passbook.watch.station)
})

test('two long tickets, two decisions and one active meeting fit the existing partner channel without a path',()=>{
  const g=breakfast(party()),a=g.partner,label='🚉'.repeat(100)
  g.street=label
  assert(speak(g,'returnOpen2'))
  for(let i=0;i<2;i++)assert(travel(g,{...service,from:label,name:label,ref:label,p:[0,0]}))
  assert(speak(g,order(a.passbook.ticket,'Desk')))
  for(const s of a.firstLight.stops)s.name='界'.repeat(256)
  for(const s of [a.post,a.home,...a.round.sites])s.name='St '.repeat(820)
  g.town=label
  for(let i=0;i<2;i++){
    split(g);agree(g);arrive(g);discuss(g)
  }
  split(g);agree(g);steps(g,64)
  assert.equal(a.passbook.meetings.history.length,2)
  const tx={previous:{}}
  refreshAfterAction(tx,{cmd:'crewMeet'})
  const frame=JSON.parse(encodeFrame(g,tx).raw)
  assert(frame.partner)
  assert(!frame.partner.passbook.meetings.active.path)
  assert.deepEqual(frame.partner.trail,[])
  assert(JSON.stringify(frame.partner).length<24000)
  const client=party()
  assert(applyFrame(client,frame,{}))
  assert.deepEqual(client.partner.passbook,a.passbook)
})

test('malformed agendas fail native and wire validation before state replacement. Older books remain valid',()=>{
  const g=split(),a=g.partner
  const old=wire(g.snapshot())
  assert(!validateSurvivor(old).partner.passbook.meetings)
  agree(g);arrive(g);discuss(g)
  split(g);agree(g);steps(g,20)
  const saved=wire(g.snapshot()),frame=wire(makeFrame(g,{}))
  const client=party(),before=client.partner,rx={}
  for(const change of [
    b=>b.path=[[1,2]],b=>b.sequence=1,b=>b.sequence=1.5,b=>b.history.push(b.history[0],b.history[0]),
    b=>b.history[0].echo={kind:'ticket',name:'made up'},b=>b.history[0].decision='ride',
    b=>b.history[0].early=false,b=>b.history[0].site.name='bad\nname',
    b=>b.active.phase='ready',b=>b.active.phase='missing',b=>b.active.cause='toString',
    b=>b.active.anchor={type:'wall',p:b.active.site.p,y:0,id:'camp/2'},
    b=>b.active.anchor={type:'bedroll',p:[100,100],y:0,id:'camp/2'},
    b=>b.active.origin='',b=>b.active.site.p=[0],b=>b.active.site.y=null,b=>b.active.day=0,
    (_,a)=>a.follow=true,(_,a)=>a.health=0,(_,a)=>a.passbook.watch.open=true,
    (_,a)=>a.passbook.event='meeting',(_,a)=>a.passbook.watch.station=false
  ]){
    const state=structuredClone(saved),bad=wire(frame)
    for(const actor of [state.partner,bad.partner])change(actor.passbook.meetings,actor)
    assert.throws(()=>validateSurvivor(state),/companion/,String(change))
    assert.throws(()=>applyFrame(client,bad,rx),/Invalid actor/,String(change))
    assert.equal(rx.last,undefined)
    assert.equal(client.partner,before)
  }
  assert(applyFrame(client,frame,rx))
  assert.deepEqual(client.partner.passbook,a.passbook)
})
