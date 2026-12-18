import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Game} from '../src/game.js'
import {add,dist,tileAt} from '../src/geo.js'
import {validFleet} from '../src/boats/records.js'
import {launchNearby} from '../src/boats/launch.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {choiceIntent} from '../src/interaction-choice.js'
import {aimAt,advance} from './fixture.mjs'

const seed='Halcyon',id='boat/cape/2/waterfront/pier1/2/144'
const start={seed,town:'Claymoor',p:[333801.34334401507,33299.821618864305],centre:[333801,33299],yaw:1.4}
const land=new Land(new World(seed)),sectors=new Map()
function sector(i,j){
  const key=i+':'+j
  if(!sectors.has(key))sectors.set(key,land.generate(i,j,0,'coarse'))
  return structuredClone(sectors.get(key))
}
function pier(saved,mode='explore'){
  const g=new Game(saved??start,{mode,saved,testKit:false})
  for(const [x,z] of [[0,0],[0,-1],[-1,0],[-1,-1]])g.integrate(sector(2608+x,260+z))
  g.readyAtSpawn(true)
  return g
}
function aboard(g){
  const b=g.boats.get(id)
  assert.ok(b)
  aimAt(g,b.p,b.waterY+.44)
  assert.equal(g.prompt?.action,'helm')
  assert.equal(g.prompt.item.id,id)
  g.interact(false,choiceIntent(g))
  assert.equal(g.helm,b)
  assert.equal(g.swimming,false)
  assert.ok(!g.space.dynamic.some(s=>s.entity===id))
  return b
}

test('a real marina gate supports boarding and safe return on foot',()=>{
  const g=pier(),n=g.boats.size,b=g.boats.get(id)
  assert.ok(n>=1)
  assert.ok(g.space.dynamic.some(s=>s.entity===id))
  assert.equal(g.snapshot().boats,undefined)
  g.unload(tileAt(b.p))
  assert.equal(g.boats.has(id),false)
  g.integrate(sector(2608,260))
  assert.equal(g.boats.size,n)
  const boat=aboard(g)
  assert.equal(boat.plan.key,'skiff')
  g.interact()
  assert.equal(g.helm,null)
  assert.ok(dist(g.p,start.p)<.5)
  assert.ok(!g.swimming)
  assert.ok(g.space.dynamic.some(s=>s.entity===id))
  assert.ok(validFleet(g.snapshot()))
})

test('the helm persists underway, stops for an ocean swim and takes the ladder back',()=>{
  const g=pier(),b=aboard(g)
  const p=b.p.slice()
  advance(g,12,{w:true})
  assert.ok(dist(b.p,p)>55)
  assert.equal(b.hp,100)
  assert.equal(b.fuel,b.plan.fuel)
  g.interact()
  assert.equal(g.helm,b,'cannot jump off at speed')
  const saved=JSON.parse(JSON.stringify(g.snapshot()))
  assert.ok(validFleet(saved))
  validateSurvivor(saved)
  const h=pier(saved)
  assert.ok(h.helm)
  assert.equal(h.helm.id,id)
  assert.ok(dist(h.p,b.p)<.01)
  assert.ok(h.helm.v>3)
  advance(h,4,{jump:true})
  assert.equal(h.helm.v,0)
  const parked=h.p.slice()
  h.interact()
  assert.equal(h.helm,null)
  assert.ok(h.swimming)
  assert.ok(dist(h.p,parked)>1)
  assert.ok(!h.space.solid(h.p,h.y))
  const returned=aboard(h)
  assert.ok(dist(returned.p,parked)<.01)
  assert.equal([...h.boats.keys()].filter(k=>k===id).length,1)
  h.relocate(start)
  assert.equal(h.helm,null)
  assert.ok(h.boats.get(id).modified)
  assert.equal(h.boats.get(id).v,0)
})

test('a stale offer cannot board across a quay or revive a removed boat',()=>{
  const g=pier(),b=g.boats.get(id)
  aimAt(g,b.p,.44)
  const expected=choiceIntent(g)
  assert.equal(g.prompt.action,'helm')
  g.p=add(g.p,b.u,7)
  g.interact(false,expected)
  assert.equal(g.helm,null)
  g.p=start.p.slice()
  g.boats.delete(id)
  g.interact(false,expected)
  assert.equal(g.helm,null)
})

test('a vacated Claymoor gate lets a second survivor launch from dry land',()=>{
  const g=pier(),b=aboard(g)
  advance(g,5,{w:true})
  advance(g,4,{jump:true})
  assert.ok(dist(g.p,start.p)>12)
  g.interact()
  const clear=g.snapshot()
  // Reuse the moved fleet but leave this survivor on the original jetty.
  const entry=pier().snapshot()
  entry.boats=clear.boats
  entry.serial=clear.serial
  const h=pier(entry),previous=h.boats.get(id)
  const stored=previous.p.slice()
  assert.ok(dist(stored,b.p)<.02&&!h.swimming)
  aimAt(h,start.p.map((n,i)=>n+(i?0:4)),h.y+.3)
  const {boat,error}=launchNearby(h,b.order)
  assert.ok(boat,error)
  assert.equal(h.helm,boat)
  assert.equal(boat.site,'launch')
  assert.deepEqual(previous.p,stored)
  assert.ok(validFleet(h.snapshot()))
  h.interact()
  assert.ok(!h.swimming&&dist(h.p,start.p)<1.3)
})
