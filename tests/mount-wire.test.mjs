import test from 'node:test'
import assert from 'node:assert/strict'
import {advance,aimAt,flat,world} from './fixture.mjs'
import {armedVehicle} from '../src/mount-core.js'
import {militaryVehicle} from '../src/military-vehicles.js'
import {controls,readControls} from '../src/server-actions.js'
import {applyMountInput,queueMountInput,sampleMount} from '../src/mount-wire.js'
import {applyFrame,encodeFrame,makeFrame} from '../src/server-frame.js'
import {CoopSession} from '../src/coop-session.js'
import {SharedState,applyState,validateGroup} from '../src/shared-state.js'
import {Game} from '../src/game.js'

const wire=data=>JSON.parse(JSON.stringify(data))
const airId='kestrel/1:0/01'
function base(g){
  g.integrate(flat(1,0))
  const sector=flat(2,0)
  const {id}=militaryVehicle(sector,[256,0],0,[0,-1],'carrier')
  sector.planes=[{id:airId,type:'kestrel',paint:0,p:[273,0],u:[0,-1],yaw:0}]
  g.integrate(sector)
  return g.vehicles[id]
}
function player(seat){
  const g=world({mode:'explore'})
  g.readyAtSpawn()
  const car=base(g)
  if(seat==='driver'){
    g.p=[258.3,0];g.y=0;g.drive(car)
    advance(g,2)
    assert.equal(g.driving,car.id)
  }
  if(seat==='pilot')takeoff(g)
  return g
}
function takeoff(g){
  g.p=[276,0];g.y=0
  aimAt(g,[273,0],1.62);g.interact()
  advance(g,1.55,{rise:true})
  advance(g,.4,{slow:true})
  assert.equal(g.pilot.id,airId)
  assert(g.pilot.airborne)
}

test('mounted controls send intentions, bound to the occupied hull with one-tick edges and a short timeout',()=>{
  const g=player('driver')
  const all={mountFire:true,mountHeavy:true,mountSight:true,mountAuto:true,mountCycle:true,mountLoad:true}
  const packet=wire(controls(g,{...all,ammo:99,victim:'z1'},false))
  assert.deepEqual(readControls(packet).input,all)
  assert.deepEqual(controls(player(),all,false).input,{})
  for(const bad of [{mountFire:1},{mountCycle:'z1'},{ammo:999},{mount:{}},{mountHeavy:[0,0]},{kills:99}])
    assert.equal(readControls({...packet,input:bad}),null)

  const send=(input,prev,now,paused=false)=>{
    const c=readControls({...packet,input,paused})
    queueMountInput(g,c,prev,now)
    return c
  }
  const tick=(c,now)=>{
    const i={...c.input}
    applyMountInput(g,c,i,now)
    return i
  }
  const held=send(all,null,10)
  assert.deepEqual(tick(held,20),all)
  assert.deepEqual(tick(held,21),{mountFire:true,mountHeavy:true,mountSight:true,mountAuto:true})
  g.gunner.primaryUntil=g.time+.14
  assert.deepEqual(tick(held,161),{})
  assert.equal(g.gunner.primaryUntil,0)
  const press=send({mountHeavy:true,mountLoad:true},held,162)
  const release=send({},press,163)
  assert.deepEqual(tick(release,166),{mountHeavy:true,mountLoad:true})
  assert.deepEqual(tick(release,170),{})
  g.gunner.heavyUntil=g.time+.14
  const paused=send({},send(all,null,175),177,true)
  assert.equal(g.gunner.heavyUntil,0)
  assert.deepEqual(tick(paused,180),{})
  const stale=send(all,null,190)
  g.passenger=g.driving
  assert.deepEqual(tick(stale,191),{})
  const spoof=send(all,null,192)
  g.passenger=null
  assert.deepEqual(tick(spoof,193),{})
})

test('short clicks are flushed promptly and a held gun stays on the regular input cadence',()=>{
  const packets=[],session=new CoopSession({})
  Object.assign(session,{game:player('driver'),dedicated:true,simReady:true,
    ws:{readyState:1,bufferedAmount:0},sendPacket:p=>packets.push(p)})
  const send=(i,ms,paused=false)=>session.input(i,paused,ms)
  send({},0)
  send({mountFire:true},1)
  send({mountFire:true},5)
  send({mountFire:true},40)
  send({mountFire:true},41)
  send({},42)
  send({mountLoad:true},44)
  send({mountHeavy:true},45)
  send({},46,true)
  const values=packets.map(p=>p.data.input)
  assert.equal(values.length,7)
  assert.deepEqual(values.map(i=>!!i.mountFire),[false,true,true,false,false,false,false])
  assert(values[4].mountLoad&&values[5].mountHeavy)
  assert.deepEqual(values[6],{})
  assert.equal(values[3].mountSight,false)
})

test('both seats spend only on the server, echo bounded confirmed shots and reject invalid frames atomically',()=>{
  for(const seat of ['driver','pilot']){
    const server=player(seat),client=player(),tx={},rx={},heard=[]
    client.serverReplica=true
    client.sound=id=>heard.push(id)
    client.effects.detonate=()=>assert.fail('Replica detonated the same shot twice')
    const next=()=>JSON.parse(encodeFrame(server,tx).raw)
    assert(applyFrame(client,next(),rx))
    const v=armedVehicle(server),prior=v.mount.ammo,ordnance=v.mount.ordnance
    advance(client,.15,{mountFire:true,mountHeavy:true})
    assert.equal(armedVehicle(client).mount.ammo,prior)
    assert.equal(armedVehicle(client).mount.ordnance,ordnance)
    assert(!client.mountTraces?.length)
    advance(server,.12,{mountFire:true})
    const first=next()
    assert(first.mountBursts?.length)
    const corrupt=wire(first)
    corrupt.mountBursts[0][2]=1000
    assert.throws(()=>applyFrame(client,corrupt,rx))
    assert(!client.mountTraces?.length)
    const missing=wire(first),fleet=seat==='driver'?missing.transport.cars:missing.transport.planes
    fleet.find(row=>row.id===v.id).mount.ammo=-1
    assert.throws(()=>applyFrame(client,missing,rx))
    assert.equal(armedVehicle(client).mount.ammo,prior)
    assert(applyFrame(client,first,rx))
    assert.equal(armedVehicle(client).mount.ammo,v.mount.ammo)
    assert(v.mount.ammo<prior)
    advance(server,.05,{mountHeavy:true})
    const second=next()
    assert(second.mountBursts.length>1)
    assert(applyFrame(client,second,rx))
    assert(!applyFrame(client,second,rx))
    assert.equal(client.mountTraces.length,server.mountTraces.length)
    assert.equal(client.mountTraces.at(-1).kind,seat==='driver'?'grenade':'rocket')
    assert.equal(client.effects.blasts.length,1)
    assert.equal(heard.filter(id=>id==='boom').length,1)
    assert.equal(armedVehicle(client).mount.ordnance,ordnance-1)
  }
})

test('nearby observers get current bursts and late joiners or distant survivors receive no old volley',()=>{
  const server=player('driver'),observer=player(),near={},far={}
  observer.time=server.time
  makeFrame(observer,near)
  makeFrame(observer,far)
  advance(server,.1,{mountFire:true})
  observer.time=server.time
  const batch={}
  sampleMount(server,batch)
  assert(!makeFrame(observer,far,batch).mountBursts)
  observer.p=[250,4]
  assert(!makeFrame(observer,{},batch).mountBursts)
  assert(makeFrame(observer,near,batch).mountBursts?.length)
  advance(server,.35)
  const quiet={}
  sampleMount(server,quiet)
  assert(!quiet.mounts)
})

test('a shared checkpoint parks both hulls with their remaining ammunition and no stale flash',()=>{
  const cfg={seed:'Unit',mode:'explore',nonce:17}
  const start={seed:'Unit',town:'Field',p:[0,0],centre:[0,0],yaw:0}
  const room=new SharedState(cfg),host=new Game(start,cfg)
  room.bind('host',host)
  host.integrate(flat())
  host.readyAtSpawn()
  const car=base(host)
  host.p=[258.3,0];host.y=0;host.drive(car)
  advance(host,2)
  advance(host,.09,{mountFire:true})
  host.drive(car)
  advance(host,2)
  takeoff(host)
  advance(host,.03,{mountHeavy:true})
  room.sync()
  const {personal,shared}=wire(room.checkpointGroup())
  validateGroup(cfg,personal,shared)
  const fresh=new Game(start,cfg)
  applyState(fresh,shared)
  assert.equal(fresh.vehicles[car.id].mount.ammo,479)
  const parked=fresh.planes.get(airId)
  assert(!parked.airborne)
  assert.equal(parked.mount.ordnance,13)
  assert.equal(parked.mount.flash,0)
  assert(host.pilot.mount.flash>0)
})
