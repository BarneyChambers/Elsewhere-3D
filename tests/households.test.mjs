import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {World} from '../Elsewhere/src/world.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {add,dist2,tile} from '../src/geo.js'
import {domestic} from '../src/plots.js'
import {inWell} from '../src/stairs.js'
import {gathering,streetPopulation} from '../src/outbreak.js'
import {world,flat,advance} from './fixture.mjs'

test('wilderness, empty highways and roadside markers create no ambient infected',()=>{
  for(const features of [[],[
    {kind:'line',p:[[-50,-30],[50,-30]],tags:{highway:'primary',width:9}},
    {kind:'point',p:[[0,-35]],tags:{highway:'bus_stop'}},
    {kind:'point',p:[[0,-39]],tags:{aeroway:'gate'}}
  ]]){
    const t=flat()
    t.features=features
    for(let seed=0;seed<100;seed++){
      t.seed=seed
      streetPopulation(t)
      assert.equal(gathering(t),null)
    }
    const g=world({},t)
    g.readyAtSpawn()
    advance(g,2)
    assert.equal(g.enemies.length,0)
  }
})

test('a real stranded vehicle can draw a lone occupant, a moved one cannot',()=>{
  const t=flat(),p=[0,-42],v={id:'wreck',p,u:[0,-1]}
  t.wrecks=[v]
  for(let i=0;i<500&&!t.spawns.length;i++){t.seed=i;streetPopulation(t)}
  assert.equal(t.spawns.length,1)
  const [person]=t.spawns
  assert.equal(person.wreck,v.id)
  assert(dist2(person.p,v.p)<2.5**2)
  // Supply the same streamed plan to a world where the car is already gone.
  const stale={...flat(),spawns:t.spawns},g=world({},stale)
  g.wreckage[v.id]={id:v.id,p:[32,0]}
  g.horde.seedArea(stale)
  assert.equal(g.enemies.length,0)
})

test('generated residents have usable home floors, idle indoors and reach the street when alerted',()=>{
  const start=JSON.parse(readFileSync('assets/postcards/winds.json'))
  const d=new Land(new World(start.seed)).generate(...start.p.map(tile),0)
  const g=new Game(start,{mode:'survival',benchmark:true})
  g.integrate(d)
  g.readyAtSpawn()
  const residents=g.enemies.filter(z=>z.resident)
  const houses=d.rooms.filter(r=>domestic.has(r.business))
  assert(residents.length>1&&residents.length<houses.length)
  const candidates=[]
  for(const z of residents){
    const room=g.space.room(z.p)
    assert.equal(room.id,z.resident.id)
    assert.equal(z.floorY,room.y)
    assert(houses.includes(room)&&room.fittings.length)
    assert(!room.stairs||!inWell(room.stairs,z.p))
    assert(!g.space.solid(z.p,z.floorY,.34,1.8))
    assert(dist2(z.p,room.door)>=2.6**2)
    assert(!d.spawns.some(f=>f.id===room.id+'/front'))
    const p=add(room.door,z.resident.out,2.04)
    if(g.space.get(p)&&!g.space.solid(p,room.y,.31)&&!g.space.room(p)&&!g.space.water(p))candidates.push({z,room,p})
  }
  assert(candidates.length>=2)
  g.horde.cooldown=100
  g.partner=null
  for(const [index,{z,room,p}] of candidates.slice(0,2).entries()){
    g.enemies=[z]
    g.p=start.p.slice()
    g.y=g.space.ground(g.p)
    g.horde.noise=null
    for(let i=0;i<300;i++){g.time+=1/30;g.horde.update(1/30)}
    assert.deepEqual(z.p,z.home)
    g.p=p;g.y=g.space.ground(p);g.room=null
    if(index===1)g.space.open.add(room.id)
    else g.space.open.delete(room.id)
    g.navVersion++
    g.horde.hear(p,52,14)
    for(let i=0;i<510&&dist2(z.p,p)>1.6**2;i++){
      g.time+=1/30
      g.horde.update(1/30)
    }
    assert(g.space.open.has(room.id))
    if(!index)assert(g.doorDamage[room.id]>=4)
    assert(!z.resident&&!g.space.room(z.p))
    assert(dist2(z.p,p)<1.6**2)
  }
})

test('late occupants wait until both the camera and the moving car are clear',()=>{
  const t=flat(),p=[0,-43]
  t.rooms.push({id:'home',p:[[-4,-47],[4,-47],[4,-39],[-4,-39]],box:[-4,-47,4,-39],door:[0,-39],y:0,top:3})
  t.spawns.push({id:'home/resident',room:'home',p,out:[0,1],yaw:0})
  const g=world({},t)
  g.aim={p:[0,5],y:2,axis:[0,0,-1],fov:76,aspect:2.7}
  g.driving='car';g.velocity=[0,-26]
  g.horde.seedArea(t)
  assert.equal(g.enemies.length,0)
  g.aim.axis=[0,0,1];g.time+=2
  g.horde.seedArea(t)
  assert.equal(g.enemies.length,0)
  g.velocity=[0,0];g.time+=2
  g.horde.seedArea(t)
  assert.equal(g.enemies.length,1)
  assert.equal(g.enemies[0].resident.id,'home')
  g.clock=0
  g.horde.hurt(g.enemies[0],120)
  g.enemies=[]
  t.spawned.clear()
  g.horde.seedArea(t)
  assert(!g.enemies.some(z=>z.id==='home/resident'),'a clock-zero kill is still recorded')
  assert(g.enemies.every(z=>z.id.startsWith('night/')&&!z.resident&&!g.space.room(z.p)))
  g.clock=720
  g.horde.prune()
  g.horde.seedArea(t)
  assert.equal(g.enemies.length,0)
})
