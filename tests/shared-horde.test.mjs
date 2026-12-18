import test from 'node:test'
import assert from 'node:assert/strict'
import {flat,world} from './fixture.mjs'
import {infected} from '../src/horde.js'
import {partition} from '../tools/population-grid.mjs'
import {SharedState} from '../src/shared-state.js'
import {listen} from '../src/infected-perception.js'
import {dist2,random} from '../src/geo.js'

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

test('a crowded partition checks residency once per observed tile and follows eviction at the seam',()=>{
  const {a,b}=room()
  const lookups=[0,0]
  for(const [i,g] of [a,b].entries()){
    g.integrate(flat(1,0))
    const get=g.space.get.bind(g.space)
    g.space.get=p=>{lookups[i]++;return get(p)}
  }
  a.enemies=Array.from({length:250},(_,i)=>infected('edge/'+i,[i%2?64:63.99,i/10],1,true))
  partition([a,b])
  assert.equal(a.enemies.length,250)
  assert.deepEqual(a.enemies,b.enemies)
  assert.deepEqual(lookups,[2,2])
  b.space.remove('1:0')
  a.enemies[0].p[0]=64
  partition([a,b])
  assert.equal(b.enemies.length,124)
  assert.equal(a.enemies.length,250)
  assert.equal(a.horde.owned.length,126)
  assert.equal(b.horde.owned.length,124)
  assert(b.enemies.every(z=>z.p[0]<64))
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

test('crowded rooms hear the same strongest cue as exhaustive wall checks, including late ties',()=>{
  const roll=random(891),z={p:[0,0]},g={time:12,space:{}}
  let casts=0
  const blocked=p=>p[0]<0
  g.space.cast=(_,y,p)=>{casts++;return blocked(p)?.5:1}
  const sound=()=>({p:[roll(-40,40),roll(-40,40)],y:roll(-3,3),radius:roll(5,90),at:roll(9,12),
    until:roll(11,14),metro:roll()<.2,decoy:roll()<.075,motion:roll()<.24})
  for(let trial=0;trial<120;trial++){
    const list=Array.from({length:200},sound),step=sound()
    z.metro=trial%5===0
    z.see=trial%7===0
    let best=0,expected
    for(const e of [...list,step]){
      if(e.until<=g.time||e.metro!==z.metro||z.see&&!e.decoy)continue
      const d=dist2(z.p,e.p)+e.y**2*2.25
      const r=e.radius*(blocked(e.p)?e.motion?.48:.64:1)
      if(d>=r*r)continue
      const score=(e.decoy?10:0)+Math.min(8,r/(4+Math.sqrt(d)))/(1+(g.time-e.at)*.37)
      if(score>=best){best=score;expected=e}
    }
    assert.equal(listen(g,z,0,list,step),expected)
  }
  z.metro=z.see=false
  const list=Array.from({length:200},()=>({p:[2,1],y:0,radius:22,at:12,until:13}))
  const step={...list[0]}
  casts=0
  assert.equal(listen(g,z,0,list,step),step)
  assert.equal(casts,1)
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
