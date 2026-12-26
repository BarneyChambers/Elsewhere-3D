import test from 'node:test'
import assert from 'node:assert/strict'
import {saveWorld,readWorldSave} from '../Elsewhere/src/saves.js'
import {World} from '../Elsewhere/src/world.js'
import {flat,world,advance,input} from './fixture.mjs'
import {toggleFlight} from '../src/flight.js'
import {planVault} from '../src/traversal.js'
import {deckFloor} from '../src/mantle.js'
import {roofAt,onRoof,roofPoint,roofCamera} from '../src/vehicle-surface.js'
import {vicinity} from '../src/vicinity.js'
import {infected,MAX_INFECTED} from '../src/horde.js'
import {PURSUIT_SPEED} from '../src/pace.js'
import {dist,heading,rect} from '../src/geo.js'

const fence=(z=-.65,h=1.98)=>({a:[-18,z],b:[18,z],r:.055,y:0,h,fence:h})
function parking(k=0,{p=[0,-1.62],u=[1,0],solids=[],saved}={}){
  const t=flat(0,0,solids),v={id:'vehicle',p,u,model:k%4,y:0,yaw:heading(u)}
  if(k<4)t.vehicles.push(v)
  else{
    t.wrecks.push(v)
    const ps=rect(p,u,4.41,1.87)
    for(let i=0;i<4;i++)t.solids.push({entity:v.id,a:ps[i],b:ps[(i+1)%4],r:.055,y:0,h:1.55})
  }
  return world({mode:'explore',saved},t)
}
function climb(g,hz=60){
  g.update(1/hz,{...input,jump:true})
  const plan=g.vault
  assert(plan)
  for(let i=0;i<hz*2&&g.vault;i++)g.update(1/hz,input)
  assert(!g.vault)
  assert.deepEqual(g.p,plan.land)
  assert.equal(g.y,plan.floor)
  return plan
}
function chase(g,p,time=4,hz=60){
  const z=infected('test',p,5,true)
  g.mode='horde';g.enemies=[z]
  let climbing=false
  for(let i=0;i<time*hz;i++){
    const from=z.p
    g.update(1/hz,input)
    climbing||=!!z.vault
    assert(dist(z.p,from)*hz<=PURSUIT_SPEED+.001)
    if(z.vault)assert.equal(z.attack,0)
    if(!z.support&&!z.vault&&!z.descent)assert(!g.space.solid(z.p,z.floorY??0,.28))
  }
  assert(climbing)
  assert(g.health<100)
  return z
}

test('marked high fences allow both a survivor and a pursuing infected to cross',()=>{
  for(const hz of [24,60,144]){
    const g=world({mode:'explore'},flat(0,0,[fence()]))
    const plan=climb(g,hz)
    assert.equal(plan.kind,'fence')
    assert(g.p[1]<-1.6&&!g.air&&!g.support)
    const z=chase(g,[0,7],4,hz)
    assert(z.p[1]<-.99)
  }
  for(const s of [{...fence(),fence:false},fence(-.65,2.6),{...fence(),door:'closed'}]){
    const g=world({mode:'explore'},flat(0,0,[s]))
    assert(!planVault(g.space,g.p,g.y,[0,-1]))
  }
})
test('side, front and rear climbs on all eight meshes end on a persistent surface with an unobstructed drop',()=>{
  for(let k=0;k<8;k++)for(const [p,u,hz] of [
    [[0,-1.62],[1,0],24],[[0,-2.86],[0,1],60],[[0,-2.86],[0,-1],144]
  ]){
    const g=parking(k,{p,u}),sounds=[]
    g.sound=id=>sounds.push(id)
    g.updateContext()
    assert(g.vaultHint)
    const plan=climb(g,hz)
    assert.equal(plan.kind,'mantle')
    assert(sounds.includes('climb')&&sounds.includes('roof'))
    assert.equal(g.support,'vehicle')
    advance(g,.45,{},hz)
    const deck=g.space.decks.get(g.support)
    assert(onRoof(roofAt(g.space,deck,g.p)))
    assert(Math.abs(g.y-deckFloor(g.space,g))<.001)
    assert(g.y>.59&&!g.air)
    assert(!g.canReachCar(deck.v))
    let dropping=false
    for(let i=0;i<hz*2&&g.support;i++){
      g.update(1/hz,{...input,[u[0]?'w':'d']:true})
      dropping||=!!g.descent
    }
    assert(dropping&&!g.air&&!g.descent&&!g.support)
    assert(!g.space.solid(g.p,g.y,.326))
    assert.equal(g.y,0)
  }
})
test('pickup cargo beds lead onto the cab, back to the bed, and down to the ground',()=>{
  for(const k of [3,6]){
    const g=parking(k,{p:[k===3?0:1.1,-1.62]})
    climb(g)
    const bed=g.y
    assert(bed<.8)
    g.camYaw=Math.PI/2
    assert(climb(g).fromCab)
    assert(g.y>bed+.9)
    for(let i=0;i<60&&!g.descent;i++)advance(g,1/60,{s:true})
    assert(g.descent?.retain)
    advance(g,.7)
    assert(g.support&&!g.air&&Math.abs(g.y-bed)<.01)
    advance(g,1.6,{s:true})
    assert(!g.air&&!g.support&&g.y===0)
  }
})
test('the vehicle must be stationary with headroom, dry solid landing and a safe exit',()=>{
  const moving=parking()
  moving.vehicles.vehicle.v=-.68
  const overhead=parking(7,{solids:[{...fence(-1.49,.19),y:3.04}]})
  const water=parking()
  water.space.water=p=>p[1]<-1
  const missing=parking()
  missing.space.remove('0:0')
  for(const g of [moving,overhead,water,missing])assert(!planVault(g.space,g.p,g.y,[0,-1]))
  const g=parking(1,{solids:[fence(-3.04,2.59)]})
  climb(g)
  advance(g,1.3,{w:true})
  assert(g.support&&!g.air)
  advance(g,1.6,{s:true})
  assert(!g.support&&!g.air)
  assert(g.space.solid(g.vehicles.vehicle.p,0))
})
test('saves recover either side of a climb, and dropped supplies stay on a roof until the car is used',async()=>{
  const g=parking(2)
  advance(g,.18,{jump:true})
  assert(g.vault)
  const recover=async saved=>{
    const data=await saveWorld(new World(g.seed),{progress:structuredClone(saved)})
    const {progress}=await readWorldSave(data)
    const h=parking(2,{saved:progress})
    h.readyAtSpawn(true)
    return h
  }
  const early=await recover(g.snapshot())
  assert(!early.support&&!early.space.solid(early.p,early.y))
  advance(g,.65)
  assert(g.vault)
  const late=await recover(g.snapshot())
  assert(late.support&&late.y>1.82)
  assert(late.drop('water'))
  const h=await recover(late.snapshot()),f=h.drops.at(-1)
  assert.equal(f.support,h.support)
  const roof=roofAt(h.space,h.space.decks.get(h.support),f.p)
  assert.ok(onRoof(roof)&&dist(h.p,f.p)>.5)
  assert.deepEqual(f.p,late.drops.at(-1).p)
  assert(Math.abs(f.y-roof.y-.12)<.001)
  assert(vicinity(h).some(s=>s.f===f))
  for(let i=0;i<60&&!h.descent;i++)advance(h,1/60,{w:true})
  assert(h.descent)
  const off=await recover(h.snapshot())
  assert(!off.support&&!off.space.solid(off.p,off.y))
  advance(h,.8)
  h.drive(h.vehicles.vehicle)
  assert(h.driving)
  assert(!f.support&&!h.space.solid(f.p,f.y,.255))
})
test('noclip and missing supports recover on dry ground outside the vehicle',()=>{
  const g=parking()
  g.ready=true
  climb(g)
  const h=world({saved:structuredClone(g.snapshot())})
  h.readyAtSpawn(true)
  assert(!h.support&&h.y===0)
  toggleFlight(g)
  assert(g.flight&&!g.support)
  toggleFlight(g)
  assert(!g.flight&&!g.support&&!g.space.solid(g.p,g.y))
})
test('infected can follow a survivor onto any vehicle and chase again after a drop',()=>{
  for(let k=0;k<8;k++){
    const g=parking(k)
    climb(g)
    const z=chase(g,[0,-7])
    assert.equal(z.support,'vehicle')
    assert(Math.abs(z.floorY-deckFloor(g.space,z))<.01)
    advance(g,1.44,{s:true,run:true})
    advance(g,1)
    assert(!z.support&&!z.vault&&!z.descent)
    assert(!g.space.solid(z.p,0,.279))
  }
})
test('a blocked listener takes the roof named by the clue, independent of the current rider',()=>{
  const p=[1.62,0],g=parking(0,{p,u:[0,1]}),z=infected('listener',[0,0],g.seedInt)
  const deck=g.space.decks.get('vehicle'),y=roofAt(g.space,deck,p).y
  const climbs=g.horde.climbs
  climbs.begin()
  g.support='vehicle';g.p=p;g.y=y
  assert.ok(!climbs.try(g,z,[0,-1],[0,-6],0))
  g.support=null;g.p=[-12,11];g.y=0
  g.time+=.5
  assert.ok(!climbs.try(g,z,[0,-1],p,0))
  g.time+=.5
  assert.ok(climbs.try(g,z,[0,-1],p,y))
  assert.equal(z.vault.support,'vehicle')
  assert.ok(onRoof(roofAt(g.space,deck,z.vault.land)))
})
test('the camera follows the suspended vehicle shell on a sloped and banked road',()=>{
  const g=parking(2)
  const deck=g.space.decks.get('vehicle')
  Object.assign(deck.v,{pitch:.14,bank:-.115,ride:.062})
  for(const x of [-1.71,-.75,.22,1.25])for(const z of [-.62,.33]){
    const q=roofPoint(g.space,deck,x,z),local=roofAt(g.space,deck,q)
    assert(Math.abs(x-local.x)<.006&&Math.abs(z-local.z)<.006)
  }
  climb(g)
  const low=roofCamera(g,g.p,g.y+1.12,[g.p[0]-.36,g.p[1]+.17],-2.74,1)
  assert(low>.18&&low<.54)
  assert.equal(roofCamera(g,g.p,g.y+1.12,g.p,2.74,.83),.83)
})
test('entering a vehicle dislodges a rider without allowing another climb',()=>{
  const g=parking(2),z=infected('rider',[0,-1.62],21,true)
  z.support='vehicle'
  z.floorY=deckFloor(g.space,z)
  g.enemies=[z];g.mode='horde'
  g.drive(g.vehicles.vehicle)
  advance(g,.1)
  assert(g.driving&&z.descent)
  advance(g,2)
  assert(!z.descent&&!z.support&&!z.vault)
  assert(!g.space.solid(z.p,0,.279))
})

test('a 250-infected rush bounds new probes and reserves distinct landing lanes',()=>{
  const g=parking(2)
  climb(g)
  g.mode='horde'
  g.enemies=Array.from({length:MAX_INFECTED},(_,i)=>infected('rush/'+i,[-15+i%25*1.22,-5-Math.floor(i/25)*1.4],55,true))
  let riders=0
  for(let i=0;i<120;i++){
    g.update(1/30,input)
    assert(g.horde.climbs.probes<=5)
    assert.equal(g.horde.count,MAX_INFECTED)
    const plans=g.enemies.filter(z=>z.vault)
    for(let a=0;a<plans.length;a++)for(let b=0;b<a;b++)
      assert(dist(plans[a].vault.land,plans[b].vault.land)>.67)
    riders=Math.max(riders,g.enemies.filter(z=>z.support).length)
  }
  assert(riders>=2&&g.health<100)
})
