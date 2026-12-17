import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {infected} from '../src/horde.js'
import {partition} from '../tools/population-grid.mjs'
import {SharedState} from '../src/shared-state.js'

function room(){
  const a=world({mode:'explore'}),b=world({mode:'explore'})
  a.seatId='host';b.seatId='guest';b.p=[2,0]
  const state=new SharedState({mode:'explore',seed:'Unit',nonce:0})
  state.bind('host',a);state.bind('guest',b)
  const step=(dt=1/60)=>{
    partition([a,b])
    for(const g of [a,b]){g.time+=dt;g.horde.update(dt)}
  }
  return {a,b,step}
}

test('all nearby survivors perceive danger even when only one seat simulates the attacker',()=>{
  const {a,b,step}=room()
  const z=infected('near',[.8,0],42,true)
  z.wait=1
  a.enemies=[z]
  step()
  assert.equal(a.horde.pressure,1)
  assert.equal(b.horde.pressure,1)
  assert(b.horde.nearest<1.3)
  assert.equal(z.targetSeat,'host')
  assert.equal(z.wait,1-1/60)
})

test('changing relative distances during wind-up cannot silently transfer the bite to a bystander',()=>{
  const {a,b,step}=room()
  const z=infected('bite',[.88,0],42,true)
  Object.assign(z,{wait:0,sight:0})
  a.enemies=[z]
  step()
  assert(z.attack>0)
  b.p=[1.71,0]
  step()
  assert.equal(z.targetSeat,'host')
  a.p=[-8,0]
  step()
  assert.equal(z.targetSeat,'guest')
  assert.equal(z.attack,0)
  assert(z.wait>0)
})

test('a sound from another seat wakes an unseen infected near the assigned simulator',()=>{
  const {a,b,step}=room()
  b.p=[7,0]
  const z=infected('noise',[-45,0],5)
  z.sight=0
  a.enemies=[z]
  b.horde.hear(b.p,70,2)
  for(let i=0;i<8;i++)step()
  assert.equal(z.targetSeat,'host')
  assert(z.alert>0)
  assert.deepEqual(z.memory,b.p)
})

test('distant simulation is staggered but never borrows time for an attack after closing distance',()=>{
  const {a,step}=room()
  const z=infected('distant',[-52,0],2,true)
  z.wait=4
  a.enemies=[z]
  let changes=0
  for(let i=0;i<60;i++){
    const wait=z.wait
    step()
    if(z.wait!==wait)changes++
  }
  assert(changes>=9&&changes<=16)
  assert(Math.abs(z.wait-3)<=.1)
  z.p=[.95,0]
  const before=z.wait
  step()
  assert.equal(z.wait,before-1/60)
})

test('a moving bumper still hits a shared infected whose nearest survivor is on foot',()=>{
  const {a,b,step}=room()
  const z=infected('bumper',[0,-2.36],3)
  b.p=[.6,-2.36]
  a.enemies=[z]
  a.driving='car'
  a.vehicles.car={id:'car',type:'car',model:0,yaw:0,u:[0,-1],p:[0,0],y:0,v:14,hp:100,fuel:95}
  a.speed=14
  a.reindex()
  step()
  assert(z.ragdoll)
  assert.equal(z.targetSeat,'guest')
  assert(a.vehicles.car.hp<100)
  assert.equal(a.stats.kills,1)
  assert.equal(b.stats.kills,0)
})

test('lethal damage stays terminal and yields one drop after simulation handoff',()=>{
  const {a,b,step}=room()
  const z=infected('loot',[.6,0],7)
  a.enemies=[z]
  step()
  a.horde.hurt(z,1000)
  b.horde.hurt(z,1000)
  assert.equal(a.drops.filter(d=>d.id==='drop/loot').length,1,'loot survives a disconnect before fall completes')
  a.p=[-7,0]
  for(let i=0;i<90;i++)step()
  assert.equal(z.targetSeat,'guest')
  assert.equal(a.stats.kills+b.stats.kills,1)
  assert.equal(a.drops.filter(d=>d.id==='drop/loot').length,1)
})

test('losing the original target resets the pending bite even when only one seat remains',()=>{
  const {a,b,step}=room()
  const z=infected('disconnect',[.88,0],11,true)
  Object.assign(z,{wait:0,sight:0})
  a.enemies=[z]
  step()
  assert(z.attack>0)
  b.otherSimulation=null
  b.simulatedCount=undefined
  b.horde.update(1/60)
  assert.equal(z.attack,0)
  assert.equal(z.targetSeat,'guest')
  assert(!b.horde.shared)
  assert.equal(b.horde.pressure,1)
})

test('a stale checkpoint cannot heal, resurrect or award another kill for an existing actor',()=>{
  const {a,b,step}=room()
  const z=infected('stale',[.85,0],6)
  const old=structuredClone(z)
  a.enemies=[old];b.enemies=[z]
  b.horde.hurt(z,27)
  step()
  assert.equal(a.enemies[0],z)
  assert.equal(b.enemies[0],z)
  b.horde.hurt(z,1000)
  a.horde.hurt(old,1000)
  assert.equal(a.stats.kills+b.stats.kills,1)
  a.enemies=[structuredClone(infected('stale',[1,0],6))]
  b.enemies=[]
  step()
  assert.equal(a.enemies.length+b.enemies.length,0)
})

test('an airborne observer and a player upstairs cannot capture a nearby ground contact',()=>{
  const {a,b,step}=room()
  const z=infected('outside',[.2,0],17)
  a.enemies=[z]
  a.room={id:'upstairs'}
  a.y=4
  step()
  assert.equal(z.targetSeat,'guest')
  a.y=0;a.room=null;a.flight=true
  step()
  assert.equal(z.targetSeat,'guest')
})
