import test from 'node:test'
import assert from 'node:assert/strict'
import {dist,add,normal,tileAt} from '../src/geo.js'
import {captureCover} from '../src/shot-cover.js'
import {immersion} from '../src/swim.js'
import {controls,action,readControls} from '../src/server-actions.js'
import {SharedState,restoreState,validateGroup} from '../src/shared-state.js'
import {WorldEngine} from '../tools/world-engine.mjs'
import {advance} from './fixture.mjs'
import {crew,id,board,key,player,settings,start,tile} from './crew-fixture.mjs'

test('a simultaneous pier claim assigns exactly one helm, one passenger and no standing room',()=>{
  const {room,pilot,rider,b}=crew(),late=player(room,'guest2')
  assert.equal(pilot.boats,rider.boats)
  assert.equal(rider.boats,late.boats)
  board(pilot);board(rider);board(late)
  room.sync()
  assert.equal(pilot.helm,b)
  assert.equal(pilot.helmSeat,0)
  assert.equal(rider.helm,b)
  assert.equal(rider.helmSeat,1)
  assert.equal(late.helm,null)
  assert.equal(room.driverOf(id),'host')
  assert.ok(late.boatOccupied(id))
  for(const g of [pilot,rider])assert.ok(!g.space.dynamic.some(w=>w.entity===id))
  assert.equal(late.space.dynamic.filter(w=>w.entity===id).length,4)
  assert.equal(rider.rideAlong(),false)
  assert(key(rider,'KeyV'))
  assert.equal(rider.helmView,true)
  assert.equal(pilot.helmView,false)
  assert.equal(b.first,false)
  assert(key(pilot,'KeyV'))
  assert.equal(pilot.helmView,true)
  assert.equal(b.first,false)
  b.fuel=0;b.hp=43
  for(const k of ['KeyU','KeyQ','KeyR','KeyF','KeyO'])assert.equal(key(rider,k),false)
  assert.equal(b.lights,false)
  assert.equal(b.fuel,0)
  assert.equal(b.hp,43)
  assert.equal(key(pilot,'KeyU'),false)
  assert.equal(action(pilot,{cmd:'pack',kind:'drop',k:'fuel'}),false)
  assert.equal(action(rider,{cmd:'rideAlong',source:'car'}),false)
  assert(key(pilot,'KeyR'));assert(key(pilot,'KeyR',true));assert(key(pilot,'KeyF'))
  assert.ok(b.fuel>0&&b.hp>43&&b.lights)
  const sounds=[]
  pilot.sound=name=>sounds.push(name)
  key(pilot,'KeyQ');key(pilot,'KeyQ')
  assert.deepEqual(sounds,['horn'])
  assert(key(rider,'KeyE'))
  assert.equal(rider.helm,null)
  assert.equal(pilot.helm,b)
  board(late)
  assert.equal(late.helmSeat,1)
  assert(key(pilot,'KeyE'))
  room.sync()
  for(const g of [pilot,rider,late]){
    assert.equal(g.helm,null)
    assert.ok(!g.boatOccupied(id))
    assert.ok(dist(g.p,start.p)<.5)
    assert.equal(g.space.dynamic.filter(w=>w.entity===id).length,4)
  }
})

test('the pilot alone moves a shared hull, with held pad brakes and live cover for bystanders',async()=>{
  const {room,pilot,rider,b}=crew(),shore=player(room,'guest2')
  board(pilot);board(rider)
  room.sync()
  const from=b.p.slice(),first=captureCover(shore).shapes.find(row=>row.id===id)
  assert.ok(first.moving)
  const drive={pad:{gas:1,steer:0}}
  assert.deepEqual(controls(rider,drive).input,{})
  assert.equal(readControls(controls(pilot,drive)).input.pad.gas,1)
  advance(rider,.4,{w:true})
  assert.equal(b.v,0)
  const engine=new WorldEngine(settings,{terrain:{}})
  // Step the actual dedicated substep loop in reverse seat order. The
  // fixture already loaded the ring, so no new streaming is needed.
  for(const [role,g] of [['guest',rider],['host',pilot]]){
    engine.games.set(role,g)
    engine.streams.set(g,{advance(){}})
  }
  const step=(input,paused=false)=>{
    const payload={input,paused}
    engine.step(.1,new Map([['guest',{input:{w:true,a:true}}],['host',payload]]))
    room.sync()
  }
  try{
    for(let n=0;n<38;n++)step({...drive})
    assert.ok(b.v>2&&dist(from,b.p)>4)
    assert.equal(rider.p,pilot.p)
    assert.equal(rider.p,b.p)
    assert.equal(await engine.travel('host',start.p),null)
    assert.equal(await engine.regroup('guest'),null)
    const second=captureCover(shore).shapes.find(row=>row.id===id)
    assert.ok(dist(first.corners[0],second.corners[0])>4)
    const edge=add(b.p,normal(b.u),b.plan.beam*.46)
    assert.ok(shore.space.solid(edge,b.waterY,.15,1))
    assert.ok(!pilot.space.solid(edge,b.waterY,.15,1))
    key(rider,'KeyE');key(pilot,'KeyE')
    assert.equal(pilot.helm,b)
    assert.equal(rider.helm,b)
    const brake={jump:true}
    step(brake)
    assert.equal(brake.jump,true)
    for(let n=0;n<20;n++)step({w:true},true)
    assert.equal(b.v,0)
  }finally{engine.close()}
})

test('offshore checkpoints moor once, release every survivor and keep live motion untouched',()=>{
  const {room,pilot,rider,b}=crew()
  board(pilot);board(rider)
  key(pilot,'KeyF');key(rider,'KeyV')
  advance(pilot,7,{w:true});room.sync()
  const v=b.v,p=b.p.slice()
  assert.ok(v>4)
  const {shared,personal}=JSON.parse(JSON.stringify(room.checkpointGroup(['guest','host'])))
  assert.equal(shared.boats.length,1)
  const [boat]=shared.boats
  assert.deepEqual(boat.p,p)
  assert.ok(boat.lights)
  assert.equal(boat.v+boat.drift+boat.spin,0)
  assert.ok(!boat.crew&&!boat.first)
  for(const saved of Object.values(personal)){
    assert.ok(!('helm'in saved)&&!('boats'in saved)&&!('helmSeat'in saved))
    assert.ok(dist(saved.p,p)>1)
    assert.ok(dist(saved.p,p)<3)
  }
  assert.equal(b.v,v)
  assert.equal(pilot.helm,b)
  assert.equal(rider.helm,b)
  for(const extra of [{helm:id},{boats:[]},{helmSeat:1}])
    assert.throws(()=>validateGroup(settings,{host:{...personal.host,...extra}},shared))
  assert.throws(()=>validateGroup(settings,personal,{...shared,boats:[{...boat,v:2}]}))
  const restored=new SharedState(settings,shared)
  const g=player(restored,'guest',restoreState(settings,personal.guest,shared))
  assert.equal(g.helm,null)
  assert.ok(g.swimming)
  assert.ok(!g.space.solid(g.p,g.y))
  assert.deepEqual(g.boats.get(id).p,p)
  board(g)
  assert.equal(g.helmSeat,0)
  assert.ok(g.helm.lights)
  const late=player(restored,'host',restoreState(settings,personal.host,shared))
  assert.equal(late.boats,g.boats)
  assert.equal(late.boats.get(id),g.helm)
  board(late)
  assert.equal(late.helmSeat,1)
})

test('a dropped passenger cannot stop the engine or rewind the live boat on reconnect',()=>{
  const {room,pilot,rider,b}=crew()
  board(pilot);board(rider)
  advance(pilot,5,{w:true});room.sync()
  const speed=b.v
  const {personal}=room.checkpointGroup(['guest'])
  room.unbind('guest')
  assert.ok(speed>1)
  assert.equal(b.v,speed)
  assert.equal(pilot.helm,b)
  assert.equal(rider.helm,null)
  assert.ok(rider.swimming)
  // Reconnect from a checkpoint alongside the still-moving pilot. A
  // fresh helm claim is allowed only after the live pilot leaves.
  advance(pilot,2,{w:true});room.sync()
  const {shared}=room.checkpointGroup()
  const returning=player(room,'guest',restoreState(settings,personal.guest,shared))
  assert.ok(returning.swimming)
  assert.equal(returning.boats.get(id),b)
  assert.ok(b.v>4)
  advance(pilot,3,{jump:true});room.sync()
  assert.equal(b.v,0)
  key(pilot,'KeyE')
  board(pilot)
  room.unbind('host')
  assert.equal(b.v,0)
  assert.equal(room.driverOf(id),null)
})

test('losing a pilot underway puts a surviving rider beside the ladder with no driver claim',()=>{
  const {room,pilot,rider,b}=crew()
  board(rider);board(pilot)
  advance(rider,7,{w:true});room.sync()
  assert.equal(pilot.helmSeat,1)
  room.unbind('guest')
  assert.equal(b.v,0)
  assert.equal(room.driverOf(id),null)
  assert.equal(pilot.helm,null)
  assert.ok(pilot.swimming)
  assert.ok(!pilot.space.solid(pilot.p,pilot.y))
  board(pilot)
  assert.equal(pilot.helmSeat,0)
  assert.ok(pilot.helm===b)
})

test('a dead pilot releases the live claim and sector eviction respects other loaded rings',()=>{
  const {room,pilot,rider,b}=crew(),key=tileAt(b.p)
  rider.unload(key)
  assert.equal(pilot.boats.get(id),b)
  rider.integrate(tile(...key.split(':').map(Number)))
  board(pilot);board(rider)
  advance(pilot,.6,{w:true})
  pilot.die()
  room.sync()
  assert.ok(!pilot.helm&&!rider.helm&&!b.v)
  assert.equal(room.driverOf(id),null)
  room.unbind('host')
  board(rider)
  assert.equal(rider.helm,b)
  assert.equal(room.driverOf(id),'guest')
})

test('a moving bow stops clear of a swimmer and can reverse away without a room tick tunnelling through',()=>{
  const {room,pilot,rider,b}=crew()
  board(pilot)
  advance(pilot,7,{w:true});room.sync()
  assert.ok(b.v>5)
  rider.p=add(b.p,b.u,6)
  rider.y=b.waterY;rider.y=immersion(rider,0)
  assert.ok(rider.swimming)
  const target=rider.p.slice()
  advance(pilot,1.4,{w:true},30);room.sync()
  const gap=dist(b.p,target)-b.plan.length*.46
  assert.ok(gap>=.389&&gap<.65,String(gap))
  assert.ok(b.v<.1)
  assert.ok(!rider.space.solid(rider.p,rider.y))
  assert.ok(pilot.boatCrowded(b,add(b.p,b.u,.24),b.yaw))
  rider.y+=8
  assert.equal(pilot.boatCrowded(b,add(b.p,b.u,.24),b.yaw),false)
  rider.y-=8
  advance(pilot,2,{s:true});room.sync()
  assert.ok(dist(b.p,target)-b.plan.length*.46>gap+.5)
  assert.deepEqual(rider.p,target)
})

test('parked and underway hulls exclude recovery inside their centres through a fresh streaming ring',()=>{
  const {room,pilot,rider,b}=crew()
  assert.equal(rider.space.hulls.size,0)
  assert.ok(rider.space.solid(b.p,b.waterY,.08))
  assert.ok(!rider.space.solid(b.p,b.waterY,.08,1.7,id))
  board(pilot);room.sync()
  assert.equal(rider.space.hulls.size,1)
  assert.ok(rider.space.solid(b.p,b.waterY,.08))
  assert.ok(!pilot.space.solid(b.p,b.waterY,.08))
  rider.relocate({...start,p:start.p.slice()},{shared:true})
  for(const [x,z] of [[2608,260],[2608,259],[2607,260],[2607,259]])rider.integrate(tile(x,z))
  rider.readyAtSpawn(true)
  room.sync()
  assert.ok(rider.space.hulls.has(id))
  assert.ok(rider.space.solid(b.p,b.waterY,.08))
  const list=rider.space.dynamic
  advance(pilot,.3,{w:true});room.sync()
  assert.equal(list,rider.space.dynamic,'movement updates just the occupied boat walls')
  assert.ok(rider.space.solid(b.p,b.waterY,.08))
})

test('a companion aboard uses the passenger place until the pilot actually leaves',()=>{
  const {room,pilot,rider,b}=crew()
  pilot.partner={id:'crew/survey/host',outfit:'hiker',name:'Companion',p:pilot.p.slice(),y:pilot.y,
    follow:true,health:100,joined:true,velocity:[0,0],yaw:0,post:{p:pilot.p.slice()},home:{p:pilot.p.slice()}}
  board(pilot);room.sync()
  assert.equal(b.crew,true)
  board(rider);room.sync()
  assert.equal(rider.helm,null)
  assert.equal(b.crew,true)
  assert.equal(b.plan.seats.length,2)
  advance(pilot,7,{w:true})
  const saved=room.checkpointGroup().personal.host
  assert.ok(dist(saved.partner.p,saved.p)>.95)
  assert.ok(dist(saved.partner.p,b.p)>1)
  assert.ok(!pilot.space.solid(saved.partner.p,saved.partner.y))
  assert.deepEqual(pilot.partner.p,b.p)
  advance(pilot,3,{jump:true});room.sync()
  assert.ok(b.crew)
  key(pilot,'KeyE');room.sync()
  assert.equal(pilot.helm,null)
  assert.equal(b.crew,false)
  assert.ok(dist(pilot.p,pilot.partner.p)>.95)
})
