import test from 'node:test'
import assert from 'node:assert/strict'
import {flat,world,advance} from './fixture.mjs'
import {dist,add} from '../src/geo.js'
import {items,recipes,contents,weight} from '../src/items.js'
import {packing} from '../src/packing.js'
import {saveWorld,readWorldSave} from '../Elsewhere/src/saves.js'
import {World} from '../Elsewhere/src/world.js'
import {readLocation} from '../src/location.js'

test('the shore prompt probes the current water only while a bottle can be filled',()=>{
  const g=world()
  let samples=0,wet=true
  g.nearWater=()=>{samples++;return wet}
  delete g.bag.empty
  g.updateContext()
  assert.equal(samples,0)
  g.bag.empty=1
  g.updateContext()
  assert.equal(samples,1)
  assert.equal(g.prompt?.action,'water')
  wet=false
  g.updateContext()
  assert.equal(samples,2)
  assert.notEqual(g.prompt?.action,'water')
})

test('walking, sprinting and crouching are frame-rate independent',()=>{
  const runs=[30,60,120].map(fps=>{
    const g=world()
    advance(g,1,{w:true},fps)
    const stop=g.p,energy=g.stamina
    advance(g,1,{w:true,run:true},fps)
    const path=dist(g.p,stop)
    assert(path>5.25&&path<5.75)
    assert(Math.abs(energy-g.stamina-.839)<.01)
    g.crouch=true
    const s=g.p
    advance(g,1,{w:true,run:true},fps)
    assert(dist(g.p,s)>2.75&&dist(g.p,s)<3.05)
    assert(g.sprint&&g.crouch)
    const fast=g.p
    advance(g,1,{w:true},fps)
    assert(dist(g.p,fast)>1.21&&dist(g.p,fast)<1.42)
    assert(!g.sprint&&g.crouch)
    return g.stats.distance
  })
  assert(Math.max(...runs)-Math.min(...runs)<.1)
})
test('directional dodges spend stamina, respect closed gates and travel equally at 30 and 120 Hz',()=>{
  for(const fps of [30,60,120]){
    const open=world()
    assert(open.evade('KeyA'))
    assert.equal(open.stamina,82);assert(!open.evade('KeyW'))
    advance(open,.55,{},fps)
    assert(Math.abs(open.p[0]+2.27)<.004)
    const d=flat()
    d.solids.push({a:[-2,-1.46],b:[2,-1.46],y:0,h:2.8,r:.06,door:'front'})
    const g=world({},d)
    g.evade('KeyW')
    advance(g,.55,{},fps)
    assert(g.p[1]>-1.08&&g.p[1]<-1)
    assert(!g.evading);assert(!g.evade('KeyS'))
    advance(g,.5,{},fps)
    assert(g.evade('KeyS'))
  }
})
test('doorway collision, jump, storage, board and unseal',()=>{
  const d=flat(),id='lobby'
  d.solids.push({a:[-2,-2],b:[2,-2],h:3,y:0,r:.055,door:id})
  d.doors.push({id,p:[0,-2],u:[1,0],out:[0,1],w:1.51,y:0,name:'Hotel'})
  const g=world({},d)
  advance(g,1,{w:true,run:true})
  assert(g.p[1]>-1.7)
  g.give('board')
  assert(g.use('board'));assert(g.space.blocked.has(id))
  g.interact()
  assert(!g.space.blocked.has(id))
  g.interact()
  assert(g.space.open.has(id))
  advance(g,.42,{w:true})
  assert(g.p[1]<-2.4)
  advance(g,.25,{jump:true});assert(g.air&&g.y>.5)
  advance(g,1);assert(!g.air&&g.y===0)
  g.give('stash');assert(g.use('stash'))
  const b=g.structures.at(-1)
  g.openLoot(b)
  const n=g.bag.water
  assert.equal(g.transfer(b,'water',1,true),1)
  assert.equal(g.bag.water,n-1)
  assert.equal(g.transfer(b,'water',1),1)
  assert.equal(g.bag.water,n)
})
test('120 pocket slots still stack partial supplies and a worn satchel opens 60 more',()=>{
  const g=world({testKit:false})
  g.bag={satchel:1,water:2}
  assert(g.give('radio',118))
  assert.equal(packing(g).used,120)
  assert.equal(packing(g).limit,120)
  assert(g.give('water'))
  assert(!g.give('water'))
  assert(g.use('satchel'))
  assert.equal(packing(g).limit,180)
  assert(g.give('radio',61)) // The worn satchel frees its own slot, too.
  assert.equal(packing(g).used,180)
  assert(g.load<g.capacity)
  assert(!g.give('radio'))
})
test('crafting and equipment enforce capacity and consume exactly the recipe',()=>{
  for(const r of recipes){
    const g=world()
    g.bag={...r.cost}
    const copy={...g.bag}
    if(r.lesson)g.tradeskills={known:[r.lesson],day:g.day,squares:[]}
    if(r.bench){
      assert.equal(g.craft(r.id),false)
      assert.deepEqual(g.bag,copy)
      g.space.get(g.p).containers.push({id:'bench',p:[0,1],y:1,fitting:'bench'})
    }
    if(r.fire){
      assert.equal(g.craft(r.id),false)
      assert.deepEqual(g.bag,copy)
      g.structures.push({type:'fire',p:[0,0],until:g.clock+300})
    }
    assert(g.craft(r.id),r.id)
    assert.deepEqual(g.bag,{[r.id]:r.n})
    assert.equal(weight(g.bag),items[r.id].weight*r.n)
  }
  const g=world()
  assert(!g.give('wood',300))
  g.give('pack');g.use('pack')
  assert.equal(g.capacity,250)
  g.drop('pack')
  assert.equal(g.capacity,170)
})
test('foraging, rain catchment, garden, spoilage, thirst and wounds',()=>{
  const g=world()
  assert.deepEqual(contents('a','woodland',91),contents('a','woodland',91))
  assert(contents('a','woodland',91).wood)
  g.bag={collector:1,plot:1,empty:2,bandage:1,berries:1}
  g.perishable.berries=g.clock+1
  g.bleed=2;g.health=52
  assert(g.use('bandage'));assert.equal(g.bleed,0);assert(g.health>65)
  assert(g.use('collector'));g.camYaw=1.7;assert(g.use('plot'))
  const [barrel,garden]=g.structures
  g.rain=1;g.advance(85)
  assert.equal(g.bag.spoiled,1);assert(!g.bag.berries)
  g.useBuild(barrel);assert(g.bag.water)
  const thirst=g.water;g.use('water');assert(g.water>thirst)
  g.advance(1081)
  assert(garden.ripe)
  g.useBuild(garden);assert.equal(g.bag.greens,3)
})
test('a tap fills a bottle without turning a kitchen into fishing water',()=>{
  const t=flat()
  t.fixtures.push({id:'sink',p:[0,-1],y:.9,type:'water',name:'Sink'})
  const g=world({},t)
  g.bag={empty:1}
  g.interact()
  assert.deepEqual(g.bag,{water:1})
  assert(!g.nearWater())
  g.interact()
  assert.equal(g.messages.at(-1).text,'Bring an empty bottle')
})
test('cargo follows the vehicle. Loading, repairs and refuelling require a reachable stop',()=>{
  const t=flat()
  t.vehicles=[{p:[0,-2.96],yaw:0,id:'veh',y:0,model:2}]
  const g=world({},t),v=g.vehicles.veh
  const boot=g.boot()
  assert.equal(boot.capacity,86)
  assert(v.modified)
  g.cache[boot.id]={fuel:1,service:1}
  v.hp=0;v.fuel=0
  g.interact();assert(!g.driving)
  assert(g.serviceVehicle('service',boot));assert.equal(v.hp,45)
  assert(g.serviceVehicle('fuel',boot));assert.equal(v.fuel,44)
  assert.deepEqual(g.cache[boot.id],{})
  g.bag.wood=200
  const count=g.transfer(boot,'wood',200,true)
  assert(count>0&&count<200);assert.equal(g.transfer(boot,'wood',1,true),0)
  delete g.bag.wood
  g.interact();assert.equal(g.driving,'veh')
  g.toggleLight();assert.equal(v.headlights,true)
  g.signal();assert.equal(g.horde.noise.radius,119)
  advance(g,.94,{w:true})
  assert(!g.boot());g.bag.service=1
  assert(!g.use('service'));assert.equal(g.bag.service,1)
  advance(g,1.4,{jump:true})
  assert(g.use('service'));assert.equal(v.hp,90)
  const p=v.p.slice()
  assert.deepEqual(g.cache[g.boot().id],{wood:count})
  g.interact();assert(!g.driving&&v.parked&&!v.headlights)
  const snapshot=structuredClone(g.snapshot())
  const reload=world({saved:snapshot},t)
  assert.deepEqual(reload.vehicles.veh.p,p)
  const next=reload.boot()
  assert.equal(next.id,boot.id)
  assert.equal(reload.transfer(next,'wood',1),1)
  assert.equal(reload.cache[next.id].wood,count-1)
  reload.p=[0,12]
  assert(!reload.boot())
})
test('vehicle transitions yield to the controls and stay out of saved state',()=>{
  const t=flat()
  t.vehicles=[{p:[0,0],yaw:Math.PI*.5,id:'ride',y:0,model:0}]
  const g=world({mode:'explore'},t)
  g.p=[0,1.77];g.interact()
  assert.equal(g.board.id,'ride')
  assert.equal(g.snapshot().board,undefined)
  advance(g,.12,{w:true})
  assert(!g.board&&g.driving&&g.speed>0)
  advance(g,.6,{jump:true})
  g.interact()
  assert(g.board.exit)
  advance(g,.12,{s:true})
  assert(!g.board&&!g.driving&&g.speed>0)
})
test('a late interaction cannot board a car after a fatal hit',()=>{
  for(const dead of [false,true]){
    const t=flat()
    t.vehicles=[{p:[0,0],yaw:Math.PI*.5,id:'ride',y:0,model:0}]
    const g=world({mode:'survival'},t)
    g.p=[0,1.77];g.updateContext()
    assert.equal(g.prompt.action,'car')
    g.health=0
    if(dead)g.die()
    const parked=g.vehicles.ride.parked
    const accepted=g.interact()
    assert(!g.board&&!g.driving)
    assert.equal(g.vehicles.ride.parked,parked)
    assert.equal(accepted,false)
  }
})
test('a wall blocks both the car door and the boot',()=>{
  const t=flat(0,0,[{a:[-3,-1],b:[3,-1],h:4,y:0,r:.08}])
  t.vehicles=[{p:[0,-2.96],yaw:0,id:'veh',y:0,model:2}]
  const g=world({},t)
  assert(!g.boot());g.interact();assert(!g.driving)
})
test('unmodified cars regenerate, used cars keep state and have a safe exit',()=>{
  const t=flat()
  t.vehicles=[{p:[0,-2.9],yaw:0,id:'veh',y:0,model:1}]
  const g=world({},t)
  assert.deepEqual(g.snapshot().vehicles,{})
  g.interact();assert.equal(g.driving,'veh')
  const v=g.vehicles.veh,fuel=v.fuel
  advance(g,1.2,{w:true,d:true})
  assert(v.steer>.9&&v.travel>7)
  assert(v.fuel<fuel&&g.speed>8&&g.stats.driven>7)
  g.interact();assert(g.driving)
  advance(g,.76,{jump:true})
  g.interact()
  assert(!g.driving&&!g.space.solid(g.p,g.y))
  const snapshot=structuredClone(g.snapshot())
  const reloaded=world({saved:snapshot},t)
  assert.deepEqual(reloaded.vehicles.veh.p,v.p);assert.equal(reloaded.vehicles.veh.fuel,v.fuel)
})
test('relay supplies lead to a defendable timed objective and an enduring reward',()=>{
  const g=world({benchmark:true})
  g.readyAtSpawn()
  const box=g.drops.find(d=>d.id===g.mission.cache)
  assert(box)
  g.openLoot(box)
  for(const [id,n] of Object.entries(g.cache[box.id]))g.transfer(box,id,n)
  assert(g.bag.cell&&g.bag.fuse&&g.bag.ammo&&g.equip.gun)
  assert.equal(g.mission.phase,1)
  g.p=add(g.mission.tower,[1,0],1.6);g.camYaw=-Math.PI/2
  g.activateRelay();assert.equal(g.mission.phase,2)
  assert(g.enemies.length>=20)
  g.mission.timer=30.1
  advance(g,.2)
  assert(g.mission.half)
  g.mission.timer=.5
  advance(g,.68)
  assert.equal(g.mission.phase,3)
  g.activateRelay()
  assert.equal(g.mission.phase,4)
  assert(g.drops.some(d=>g.cache[d.id]?.serum))
})
test('an active horde round-trips through Elsewhere native world saves',async()=>{
  const g=world({mode:'horde',outfit:'female-mechanic'})
  g.readyAtSpawn()
  advance(g,.4,{w:true,hit:true})
  const w=new World(g.seed)
  const progress=g.snapshot()
  const save=await saveWorld(w,{camera:{x:g.p[0],y:g.p[1],z:16},progress})
  const parsed=await readWorldSave(save)
  assert.deepEqual(parsed.progress,JSON.parse(JSON.stringify(progress)))
  const copy=world({mode:'horde',saved:parsed.progress})
  copy.readyAtSpawn(true)
  assert.equal(copy.outfit,g.outfit);assert.deepEqual(copy.p,g.p)
  assert.equal(copy.enemies.length,g.enemies.length)
  assert.equal(copy.mission.cache,g.mission.cache)
})
test('native links support non-Latin seeds, negative coordinates and location-free starts',()=>{
  assert.deepEqual(readLocation('https://example.org/#seed=%E5%B1%B1+Pass&x=-2.215&y=0&z=16'),{seed:'山 Pass',point:[-2.215,0]})
  assert.deepEqual(readLocation('#seed=Autumn&x=NaN&y=12'),{seed:'Autumn',point:null})
  assert.equal(readLocation('Bracken-Vale'),null)
})

