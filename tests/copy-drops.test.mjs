import assert from 'node:assert/strict'
import test from 'node:test'
import {recoverCopyDrops} from '../src/copy-drops.js'
import {copyStart} from '../src/run-session.js'
import {withinReach,takeNearby} from '../src/vicinity.js'
import {flat,world} from './fixture.mjs'

function river(){
  const t=flat()
  t.features.push({kind:'area',box:[-64,-4,64,4],p:[[-64,-4],[64,-4],[64,4],[-64,4]],tags:{natural:'water'}})
  return t
}

test('a copied pack and loose supplies return to dry reach without restocking the old slot',()=>{
  const deck=flat()
  deck.heights.fill(4.2)
  const source=world({mode:'explore',testKit:false},deck)
  source.issuedCamp=true
  source.readyAtSpawn()
  const camp=source.addDrop([3.25,-3.1],'cache','camp-kit',{wood:2,bedroll:1})
  const pile=source.addDrop([1,0],'dropped',null,{water:1})
  source.addDrop([0,1.5],'dropped',null,{milk:1})
  const original={...structuredClone(source.snapshot()),savedGenerator:'0'.repeat(64)}
  const before=structuredClone(original)
  const options=copyStart(original),g=world(options,river())
  assert.ok(g.drops.every(f=>g.space.water(f.p,f.y)&&f.y<1))
  g.p=[0,8];g.y=g.space.ground(g.p)
  recoverCopyDrops(g,original.p,options.mapCopy.drops)
  assert.deepEqual(g.drops.map(f=>f.id),original.drops.map(f=>f.id))
  assert.deepEqual(g.cache,original.cache)
  assert.deepEqual(g.storedExpiry,original.storedExpiry)
  for(const f of g.drops){
    assert.ok(!g.space.water(f.p,f.y)&&withinReach(g,f))
    assert.equal(f.y,g.space.ground(f.p)+.12)
  }
  const after=structuredClone(g.drops)
  recoverCopyDrops(g,original.p,options.mapCopy.drops)
  assert.deepEqual(g.drops,after)
  assert.equal(takeNearby(g,pile.id,'water'),1)
  assert.equal(takeNearby(g,pile.id,'water'),0)
  assert.deepEqual(g.cache[camp.id],{wood:2,bedroll:1})
  assert.deepEqual(original,before)
})

test('riverbed items, cargo, authored caches, dry ground and distant piles stay where they are',()=>{
  const g=world({},river())
  g.p=[0,8];g.y=g.space.ground(g.p)
  const drops=[{y:.12},{support:'van'},{story:0},{kind:'cache'},{kind:'carcass'},
    {p:[0,4.5]},{p:[10,1]},{atShelf:true},{storage:true},{id:'drop/party/2'}]
    .map((d,i)=>({id:'drop/'+(i+1),kind:'dropped',p:[0,1],y:4.32,...d}))
  g.drops=drops.map(f=>({...f,y:.12}))
  for(const f of drops)g.cache[f.id]={water:1}
  const before=structuredClone(g.drops)
  recoverCopyDrops(g,[0,0],drops)
  assert.deepEqual(g.drops,before)
})
