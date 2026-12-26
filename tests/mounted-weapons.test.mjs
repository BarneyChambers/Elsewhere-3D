import assert from 'node:assert/strict'
import test from 'node:test'
import {boardAircraft} from '../src/aircraft.js'
import {reserve} from '../src/field-state.js'
import {infected} from '../src/horde.js'
import {militaryVehicle} from '../src/military-vehicles.js'
import {armedVehicle,mountProfile,mountState} from '../src/mount-core.js'
import {mountedStep} from '../src/mounted-weapons.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {flat,input,world} from './fixture.mjs'

function seat(air,solids=[]){
  const sector=flat(0,0,solids)
  if(air)sector.planes=[{type:'kestrel',id:'lift',paint:0,p:[0,0],u:[0,-1],yaw:0}]
  else militaryVehicle(sector,[-3.31,0],0,[0,-1],'carrier')
  const g=world({mode:'explore',testKit:false},sector)
  g.p=air?[3.31,0]:[0,0]
  g.readyAtSpawn()
  const v=air?g.planes.get('lift'):Object.values(g.vehicles)[0]
  if(air){
    Object.assign(v,{y:12,airborne:true,agl:12,throttle:.75})
    boardAircraft(g,v)
  }else g.drive(v,false,true)
  assert.equal(armedVehicle(g),v)
  function step(n,opts={},rate=60){
    for(let i=0;i<n;i++){
      g.time+=1/rate
      mountedStep(g,opts,1/rate)
    }
  }
  return {g,v,step,sector,spec:mountProfile(v)}
}

const tracking={looking:true,mountAuto:true,mountSight:true}
const guard=(id,p)=>Object.assign(infected(id,p,9,true),{hp:98,attire:0,scale:1,yaw:Math.PI})

test('a single tap while acquiring a pack launches once, alerts the horde and counts each kill once',()=>{
  for(const air of [false,true]){
    const {g,v,step,spec}=seat(air)
    g.enemies=Array.from({length:6},(_,i)=>guard('row/'+i,[v.p[0],-30-i]))
    g.update(1/60,{...input,...tracking,mountHeavy:true})
    step(12,tracking)
    assert.equal(v.mount.ordnance,spec.ordnance-1)
    assert.equal(g.mountTraces.length,1)
    const [shot]=g.mountTraces
    assert.equal(shot.kind,spec.heavy)
    assert.equal(shot.surface,'actor')
    assert(shot.hits>=3&&shot.kills>=2)
    assert.equal(g.stats.kills,shot.kills)
    assert.equal(v.mount.kills,shot.kills)
    assert(g.horde.noise.radius>0)
    assert.equal(g.effects.blasts.length,1)
    step(1,{...tracking,mountHeavy:true})
    assert.equal(v.mount.ordnance,spec.ordnance-1)
  }
})

test('fire rate, belt heat, cooldown and the tracer cap hold at different tick rates',()=>{
  for(const air of [true,false])for(const hz of [35,60,120]){
    const {v,g,spec,step}=seat(air)
    step(hz,{mountFire:true},hz)
    assert.equal(spec.ammo-v.mount.ammo,air?17:8)
    step(5*hz,{mountFire:true},hz)
    assert.equal(spec.ammo-v.mount.ammo,spec.burst)
    assert(v.mount.hot)
    assert.equal(g.mountTraces.length,16)
    step(4*hz,{},hz)
    assert(!v.mount.hot)
    assert.equal(v.mount.heat,0)
    step(1,{mountFire:true},hz)
    assert.equal(spec.ammo-v.mount.ammo,spec.burst+1)
  }
})

test('pod fire alternates sides and cannot launch into the vehicle or an empty sky',()=>{
  const {g,v,step,spec}=seat(true)
  step(12)
  step(1,{mountHeavy:true})
  step(60)
  step(1,{mountHeavy:true})
  assert.equal(v.mount.ordnance,spec.ordnance-2)
  const [a,b]=g.mountTraces
  assert(a.a[0]<0&&b.a[0]>0)
  assert(Math.abs(a.b[0]-b.b[0])<.1)
  g.pitch=-.23
  step(60)
  step(1,{mountHeavy:true})
  assert.equal(g.mountTraces.length,2)
  assert.match(g.gunner.notice,/surface/)
  const wall={a:[-8,-4],b:[8,-4],y:0,h:18,r:.08}
  for(const air of [true,false]){
    const {g,v,step,spec}=seat(air,[wall])
    step(12)
    step(1,{mountFire:true,mountHeavy:true})
    assert.equal(v.mount.ordnance,spec.ordnance)
    assert.equal(v.mount.ammo,spec.ammo-1)
    assert.equal(g.effects.blasts.length,0)
    assert.equal(g.mountTraces[0].surface,'wall')
  }
})

test('empty launchers never block primary fire or create additional ammunition',()=>{
  for(const air of [false,true]){
    const {g,v,step,spec}=seat(air)
    mountState(v,g.time).ordnance=0
    v.mount.ammo=3
    step(60,{mountFire:true,mountHeavy:true})
    assert.equal(v.mount.ammo,0)
    assert.equal(v.mount.ordnance,0)
    assert.deepEqual(g.mountTraces.map(s=>s.kind),Array(3).fill(spec.gun))
  }
})

test('stopped rearming uses only compatible supplies and leaves every handheld magazine full',()=>{
  for(const air of [false,true]){
    const {g,v,spec,step}=seat(air)
    const m=mountState(v,g.time)
    m.ammo=0
    m.ordnance=spec.ordnance-3
    const before=reserve(g),loaded={...g.loaded}
    for(const id of ['grenade','fw172','fw174'])assert(g.give(id,2))
    if(!air)v.v=3
    step(1,{mountLoad:true})
    assert.equal(m.ammo,0)
    assert.equal(reserve(g),before)
    assert.equal(m.ordnance,spec.ordnance-3)
    v.v=0;v.airborne=false
    step(1,{mountLoad:true})
    assert.equal(reserve(g),0)
    assert.equal(m.ammo,before)
    assert.deepEqual(g.loaded,loaded)
    assert.equal(g.bag.ammo,Object.values(loaded).reduce((a,b)=>a+b,0))
    assert.equal(m.ordnance,spec.ordnance-(air?1:0))
    assert.equal(g.bag.fw174||0,air?0:2)
    assert.equal(g.bag.fw172||0,air?2:0)
    assert.equal(g.bag.grenade,air?2:1)
  }
})

test('checkpoint resumes the same belt and cooling state without a held trigger, target or stale muzzle flash',()=>{
  for(const air of [false,true]){
    const {g,v,step,sector,spec}=seat(air)
    step(12,tracking)
    step(1,{...tracking,mountHeavy:true})
    step(1,{...tracking,mountFire:true})
    const saved=JSON.parse(JSON.stringify(g.snapshot()))
    validateSurvivor(saved)
    assert(!('gunner' in saved||'mountTraces' in saved))
    const getMount=data=>(air?data.planes[0]:data.vehicles[v.id]).mount
    const malformed=structuredClone(saved)
    getMount(malformed).ordnance=spec.ordnance+1
    assert.throws(()=>validateSurvivor(malformed),/mounted weapons/)
    const h=world({mode:'explore',saved},structuredClone(sector))
    h.readyAtSpawn(true)
    const resumed=armedVehicle(h)
    assert.equal(resumed.id,v.id)
    assert.equal(resumed.mount.ammo,spec.ammo-1)
    assert.equal(resumed.mount.ordnance,spec.ordnance-1)
    assert.equal(resumed.mount.cooldown,v.mount.cooldown)
    assert.equal(resumed.mount.heat,v.mount.heat)
    assert.equal(resumed.mount.flash,0)
    h.update(1/60,input)
    assert(!h.gunner.sight&&!h.mountTraces)
    const old=structuredClone(saved)
    delete (air?old.planes[0]:old.vehicles[v.id]).mount
    validateSurvivor(old)
    const earlier=world({mode:'explore',saved:old},structuredClone(sector))
    earlier.readyAtSpawn(true)
    earlier.update(1/60,input)
    assert.equal(armedVehicle(earlier).mount.ammo,spec.ammo)
  }
})

test('the next Horde round refills only the occupied mount and keeps the vehicle kill count',()=>{
  const d=flat()
  const a=militaryVehicle(d,[-3.31,0],0,[0,-1],'carrier')
  const b=militaryVehicle(d,[14,0],0,[0,-1],'carrier')
  const g=world({mode:'horde'},d)
  g.readyAtSpawn()
  const first=g.vehicles[a.id],parked=g.vehicles[b.id]
  g.drive(first,false,true)
  const used={ammo:64,ordnance:0,heat:.94,hot:true,kills:8}
  for(const v of [first,parked])Object.assign(mountState(v,g.time),used)
  g.nextRound()
  assert.equal(first.mount.ammo,64)
  for(const z of g.enemies)g.horde.hurt(z,999)
  g.update(1/60,input)
  assert(g.round.cleared)
  g.nextRound()
  assert.equal(g.round.number,2)
  assert.equal(armedVehicle(g),first)
  assert.equal(first.mount.ammo,480)
  assert.equal(first.mount.ordnance,10)
  assert.equal(first.mount.heat,0)
  assert(!first.mount.hot)
  assert.equal(first.mount.kills,8)
  assert.equal(parked.mount.ammo,64)
  assert.equal(parked.mount.ordnance,0)
})
