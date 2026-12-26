import test from 'node:test'
import assert from 'node:assert/strict'
import {flat,input,world} from './fixture.mjs'
import {VehicleHull} from '../src/vehicle-contact.js'
import {infected} from '../src/horde.js'
import {makeAnimal} from '../src/habitats.js'
import {coachPlan} from '../src/coach/plan.js'
import {buildOrder,orderVehicle} from '../src/coach/catalogue.js'
import {SharedState} from '../src/shared-state.js'
import {partition} from '../tools/population-grid.mjs'

function driver(g,speed=50,details={}){
  const v={id:'demo/motor',type:'car',model:1,p:[0,0],u:[0,-1],y:0,yaw:0,v:speed,hp:100,fuel:95,...details}
  g.driving=v.id;g.vehicles[v.id]=v
  g.speed=Math.abs(v.v);g.velocity=[0,-v.v]
  g.reindex()
  return v
}

// Keep the chassis speed exact to isolate corner geometry from the
// drivetrain. The normal game update resolves the shared or local victim.
function strike(side,hz,shared=false){
  const g=world({mode:'explore'}),guest=shared&&world({mode:'explore'})
  if(guest){
    const room=new SharedState({mode:'explore',seed:'Unit',nonce:0})
    g.seatId='host';guest.seatId='guest';guest.p=[side+.4,-2.54]
    room.bind('host',g);room.bind('guest',guest)
  }
  const v=driver(g),dt=1/hz,z=infected('crossing',[side,-2.54],43)
  Object.assign(z,{hp:98,scale:1,wait:1,wander:8,dormant:true})
  g.enemies=[z]
  g.horde.contacts.begin(g,dt)
  g.p=v.p=[0,-dt*v.v]
  g.space.reposition(v)
  if(guest)partition([g,guest])
  for(const seat of guest?[g,guest]:[g]){seat.time+=dt;seat.horde.update(dt)}
  if(guest){
    assert.equal(z.targetSeat,'guest')
    assert.equal(guest.stats.kills,0)
  }
  assert.equal(g.speed,Math.hypot(...g.velocity))
  assert.equal(g.velocity[1],-v.v)
  assert.equal(g.velocity[0],v.lateral||0)
  return {g,v,z}
}

test('a 180 km/h impact, one millimetre graze and clean pass have distinct outcomes across seats and rates',()=>{
  for(const hz of [30,60,120])for(const shared of [false,true]){
    const centre=strike(0,hz,shared)
    assert.equal(centre.z.ragdoll.speed,50)
    assert.equal(centre.g.stats.kills,1)
    assert.ok(centre.v.hp>86&&centre.v.hp<86.1)
    assert.ok(centre.g.speed<49&&centre.g.speed>48)
    const graze=strike(1.179,hz,shared)
    assert.ok(graze.z.ragdoll.speed>4&&graze.z.ragdoll.speed<4.2)
    assert.ok(graze.z.hp>0&&graze.v.hp>99.7&&graze.g.speed>49.98)
    assert.ok(graze.v.lateral<0)
    const miss=strike(1.181,hz,shared)
    assert.equal(miss.z.ragdoll,undefined)
    assert.equal(miss.v.hp,100)
    assert.equal(miss.g.speed,50)
  }
})

test('an oblique sweep misses the empty square beyond a round shoulder, front or rear',()=>{
  for(const sign of [-1,1]){
    const v=driver(world(),sign*10,{u:[1,0],yaw:Math.PI/2,lateral:-10})
    const from=new VehicleHull(v,null,.1)
    v.p=[sign,-1]
    const hull=new VehicleHull(v,from,.1)
    const actor=gap=>({id:'walker',p:[(hull.length+.6)*sign,hull.width+gap]})
    assert.equal(hull.sweep(actor(-.08),0),undefined)
    const hit=hull.sweep(actor(-.26),0)
    assert.ok(hit.t>.3&&hit.t<.4)
    assert.ok(hit.nx*sign>0&&hit.nz>0)
    assert.ok(Math.abs(Math.hypot(hit.nx,hit.nz)-1)<1e-8)
    assert.equal(hull.sweep(actor(-.26),3),undefined)
  }
})

test('the bumper reaches a walker at the actual nose of a long coach or a short production car',()=>{
  for(const details of [orderVehicle(buildOrder('Ridge','citybus',2)),{id:'street/89',variant:89,model:9}]){
    const g=world(),v=driver(g,14,details),p=coachPlan(v)
    const contacts=g.horde.contacts,z=infected('waiting',[0,-p.L*.5-.32],1)
    contacts.begin(g,1/60)
    assert.equal(contacts.car.length,g.space.decks.get(v.id).w*.5)
    assert.equal(contacts.car.bumper,p.L*.5)
    assert.equal(contacts.update(g.horde,z,1/60),false)
    v.p=[0,-14/60]
    g.space.reposition(v)
    contacts.begin(g,1/60)
    assert.ok(contacts.update(g.horde,z,1/60))
    assert.equal(z.ragdoll.carId,v.id)
    assert.equal(g.stats.kills,1)
  }
})

test('a closer stationary car cannot hide a shunted car or pay for its impact',()=>{
  const g=world(),v=driver(g,0,{p:[1.8,0]})
  const moving=g.vehicles.loose={...v,id:'loose',p:[0,2.4],v:15,rolling:true}
  g.rolling.set(moving.id,moving);g.reindex()
  const z=infected('between',[0,0],3),c=g.horde.contacts
  c.begin(g,1/60)
  assert.ok(c.update(g.horde,z,1/60))
  assert.equal(z.ragdoll.carId,moving.id)
  assert.equal(v.hp,100)
  assert.ok(moving.hp<100&&moving.v<15)
  assert.equal(g.speed,0)
  const hp=moving.hp
  c.begin(g,1/60);c.update(g.horde,z,1/60)
  assert.equal(moving.hp,hp)
  assert.equal(g.stats.kills,1)
})

test('a wall rebound keeps the incoming bumper speed and protects the far side at every frame phase',()=>{
  for(const hz of [15,30,60,120])for(const phase of [0,1/3,2/3]){
    const z=-12-phase*45/hz
    const wall={a:[-16,z],b:[16,z],r:.04,h:2.6,y:0}
    const g=world({mode:'explore'},flat(0,0,[wall]))
    driver(g,45)
    const [near,far]=g.enemies=[.4,-.4].map(offset=>
      Object.assign(infected('wall/'+offset,[0,z+offset],21),{hp:98,scale:1,dormant:true,wait:5,wander:7}))
    for(let i=0;i<hz&&!g.carImpact;i++)g.update(1/hz,input)
    assert.ok(g.carImpact)
    assert.ok(near.ragdoll.speed>44&&near.ragdoll.speed<45)
    assert.ok(near.p[1]>z)
    assert.equal(g.stats.kills,1)
    assert.equal(far.ragdoll,undefined)
    assert.equal(far.hp,98)
  }
})

test('a fleeing driver or small animal shares the approach sweep on an otherwise empty road',()=>{
  for(const person of [true,false])for(const near of [true,false]){
    const wall={a:[-16,-12],b:[16,-12],r:.04,h:2.6,y:0}
    const g=world(person?{}:{mode:'explore'},flat(0,0,[wall]))
    driver(g,45)
    const p=[0,near?-11.6:-12.4]
    let a
    if(person){
      g.raids.driverOut({id:'street/9',p:[3,0]},{p,y:0},'carjack')
      a=g.raids.actors.values().next().value
      a.stun=1
    }else{
      a=makeAnimal('mountain-hare',p,0,42)
      Object.assign(a,{size:1,yaw:0,sense:5,timer:5,air:0})
      g.wildlife.animals.push(a);g.wildlife.refresh=60
    }
    for(let i=0;i<30&&!g.carImpact;i++)g.update(1/30,input)
    assert.ok(g.carImpact)
    assert.equal(person?a.hp===0:!!a.down,near)
    assert.equal(g.stats.kills,0)
  }
})

test('a thin divider blocks a crawl nudge and a fast impact, and a fallen actor cannot cost a second hit',()=>{
  for(const speed of [1,36]){
    const fence={a:[-4,-2.25],b:[4,-2.25],r:.04,y:0,h:2}
    const g=world({},flat(0,0,[fence])),v=driver(g,speed),c=g.horde.contacts
    const z=infected('farside',[0,-2.5],4)
    const start=z.p.slice(),hp=z.hp
    c.begin(g,1/60)
    assert.equal(c.update(g.horde,z,1/60),false)
    assert.deepEqual(z.p,start)
    assert.equal(z.hp,hp)
    assert.equal(v.hp,100)
    const dead=infected('fallen',[0,-2],4)
    dead.hp=0
    assert.equal(c.update(g.horde,dead,1/60),false)
    assert.equal(v.hp,100)
  }
})
