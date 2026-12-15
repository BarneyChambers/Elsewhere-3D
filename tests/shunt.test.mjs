import test from 'node:test'
import assert from 'node:assert/strict'
import {parked} from '../src/vehicle-surface.js'
import {bodyContact} from '../src/car-impact.js'
import {flat,world,input} from './fixture.mjs'
import {add,facing,rect,dist} from '../src/geo.js'
import {infected} from '../src/horde.js'

function stage(speed=22,offset=0,model=1,yaw=0,g=world({mode:'explore'})){
  const a=g.vehicles.v={id:'v',p:[0,0],v:speed,yaw:0,u:facing(0),model:0,hp:100,fuel:80,y:0}
  const b=g.vehicles.p={...a,id:'p',p:[offset,-10],yaw,u:facing(yaw),model,v:0}
  g.driving='v';g.reindex()
  return {g,a,b}
}
function run(g,t,hz=60,keys=input){
  for(let i=0;i<Math.round(t*hz);i++){g.time+=1/hz;g.tick++;g.motor(keys,1/hz)}
}

function wreckTile(x=0){
  const t=flat()
  const w={id:'wreck',p:[x,-10],u:facing(0),y:0,model:0}
  t.wrecks=[w]
  t.containers=[{p:add(w.p,w.u,-2.02),y:.9,id:w.id,kind:'car',name:'Car boot'}]
  const ps=rect(w.p,w.u,4.41,1.87)
  for(let i=0;i<4;i++)t.solids.push({a:ps[i],b:ps[(i+1)%4],entity:w.id,h:1.46,r:.04,y:0})
  return t
}
function shunt(speed=22,off=0,mode='explore'){
  const t=wreckTile(off),g=world({mode},t)
  const a=g.vehicles.v={id:'v',p:[0,0],v:speed,yaw:0,u:facing(0),model:0,hp:100,fuel:80,y:0}
  g.driving='v';g.reindex()
  return {g,a,t}
}

test('bumper overlap determines spin and parked mass determines stopping distance',()=>{
  for(const hz of [15,60,144]){
    const rear=stage(),side=stage(22,.5),van=stage(22,0,2)
    for(const {g,b} of [rear,side,van]){
      run(g,.6,hz)
      assert.ok(b.rolling&&b.modified&&!parked(g.space.decks.get(b.id),g.driving))
      assert.ok(!g.canReachCar(b))
      run(g,3,hz,{jump:true})
      assert.ok(parked(g.space.decks.get(b.id),g.driving))
      assert.equal(g.rolling.size,0)
    }
    assert.ok(Math.abs(rear.b.p[1]+19)<.06)
    assert.equal(rear.b.yaw,0)
    assert.ok(side.b.yaw>.64&&side.b.yaw<.71)
    assert.ok(van.b.p[1]>rear.b.p[1]+2)
  }
})

test('a parking tap does not wake a car, and a hard hit can travel down a queue',()=>{
  const tap=stage(1.2)
  tap.a.p=[0,-5.52]
  run(tap.g,.24)
  assert.equal(tap.g.rolling.size,0)
  assert.equal(tap.b.hp,100)
  assert.deepEqual(tap.b.p,[0,-10])
  const {g,a,b}=stage(30)
  const c=g.vehicles.c={...b,id:'c',p:[0,-18]}
  g.reindex()
  run(g,1)
  assert.ok(c.p[1]<-20&&c.hp<99&&c.rolling)
  assert.ok(dist(c.p,b.p)>4.4&&dist(b.p,a.p)>4.4)
})

test('a displaced wreck replaces its generated walls, roof and boot exactly once even across saves and tile reloads',()=>{
  const {g,t}=shunt(25,.7)
  g.mission={phase:0,cache:'wreck',cachePos:t.containers[0].p,tower:[25,25]}
  g.marker=g.mission.cachePos.slice()
  g.cache.wreck={coins:3}
  g.drops=[{id:'luggage',p:[.7,-10],support:'wreck',y:1.72,kind:'crate'}]
  run(g,.6)
  const b=g.wreckage.wreck
  assert.ok(b.rolling&&b.yaw>.35)
  assert.equal(g.drops[0].support,undefined)
  assert.ok(!t.wrecks.length&&!t.solids.length&&!t.containers.length)
  const copy=world({saved:JSON.parse(JSON.stringify(g.snapshot()))},wreckTile(.7))
  assert.ok(copy.rolling.has('wreck'))
  for(const item of [g,copy])run(item,3,60,{jump:true})
  assert.deepEqual(copy.wreckage.wreck.p,b.p)
  assert.equal(copy.wreckage.wreck.yaw,b.yaw)
  copy.unload('0:0')
  copy.integrate(wreckTile(.7))
  const deck=copy.space.decks.get('wreck')
  assert.equal(deck.v,copy.wreckage.wreck)
  assert.ok(deck.k===4&&parked(deck,copy.driving))
  const [boot,...others]=copy.space.nearby(b.p,'containers',55)
  assert.ok(!others.length&&boot.id==='wreck'&&boot.kind==='car')
  assert.deepEqual(boot.p,add(b.p,b.u,-2.02))
  assert.deepEqual(copy.mission.cachePos,boot.p)
  assert.deepEqual(copy.marker,boot.p)
  assert.equal(copy.cache[boot.id].coins,3)
  assert.equal(copy.space.dynamic.filter(w=>w.entity==='wreck').length,4)
  assert.ok(copy.space.solid(b.p,0,.5,1.7))
  assert.ok(!copy.space.each([.7,-10],1,s=>s.entity==='wreck'))
})

test('the secondary impact stops against a wall without charging the driver twice',()=>{
  const t=wreckTile()
  const wall={a:[-8,-17],b:[8,-17],h:2,r:.05,y:0}
  t.solids.push(wall)
  const g=world({mode:'explore'},t)
  g.vehicles.driver={id:'driver',model:0,p:[0,0],u:facing(0),yaw:0,y:0,v:31,hp:100,fuel:50}
  g.driving='driver';g.reindex()
  run(g,.26)
  const b=g.wreckage.wreck,car=g.vehicles.driver
  const health=car.hp
  assert.ok(b.rolling)
  car.v=0;car.p=[0,-1];g.reindex()
  run(g,.5,60,{jump:true})
  assert.ok(!bodyContact(b.p,b.u,wall)&&b.p[1]>-14.8)
  assert.equal(g.carImpact.id,'driver')
  assert.equal(car.hp,health)
  assert.ok(b.bump)
})

test('a moving wreck itself can hit the infected before the driver reaches them',()=>{
  const {g,a}=shunt(26,0,'horde')
  const z=infected('target',[0,-15],3)
  Object.assign(z,{hp:98,scale:1,model:2,yaw:Math.PI,wait:1,sight:100,wander:5})
  g.enemies=[z]
  for(let i=0;i<37&&!z.ragdoll;i++)g.update(1/60,input)
  assert.equal(z.ragdoll?.carId,'wreck')
  assert.ok(z.hp<20&&dist(z.p,a.p)>5)
})
