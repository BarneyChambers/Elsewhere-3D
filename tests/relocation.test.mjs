import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld} from '../Elsewhere/src/world.js'
import {world,flat} from './fixture.mjs'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {chooseSpawn,rallyPoint} from '../src/spawn.js'
import {remoteSignal,retune} from '../src/relay.js'
import {dist,tile,SIZE} from '../src/geo.js'

function travel(g,i=48000){
  const p=[i*SIZE,0]
  g.relocate({p,centre:p,town:'East Bank'})
  g.integrate(flat(i))
  g.readyAtSpawn(false,true)
}

test('retuning is optional and moves one unclaimed relay cache to the new region',()=>{
  const g=world()
  g.readyAtSpawn()
  assert(!retune(g))
  const original=structuredClone(g.mission)
  const gear=structuredClone(g.bag)
  travel(g)
  assert.deepEqual(g.mission,original)
  assert.equal(g.objective().p,undefined)
  assert.deepEqual(remoteSignal(g),{p:original.cachePos,retune:true})
  const marker=g.marker=[g.p[0],53]
  let saves=0
  g.onSave=()=>saves++
  assert(retune(g))
  assert.equal(saves,1)
  assert.equal(g.marker,marker)
  assert(!remoteSignal(g))
  assert.deepEqual(g.bag,gear)
  assert(dist(g.p,g.objective().p)<80)
  assert(dist(g.p,g.mission.tower)<160)
  const supply=g.drops.filter(d=>d.id===g.mission.cache)
  assert.equal(supply.length,1)
  assert(g.peekLoot(supply[0]).fuse&&g.peekLoot(supply[0]).cell)
  assert(!retune(g))
})

test('reusing a frequency preserves collected supplies, visited loot and a live timer',()=>{
  const g=world()
  g.readyAtSpawn()
  const f=g.drops.find(d=>d.id===g.mission.cache)
  g.reveal(f)
  for(const id of ['fuse','cell'])assert(g.transfer(f,id,1))
  const left=structuredClone(g.cache[f.id])
  travel(g)
  g.marker=g.mission.tower.slice()
  assert(retune(g))
  assert.equal(g.marker,null)
  assert.equal(g.mission.phase,1)
  assert.equal(g.mission.cache,undefined)
  assert.deepEqual(g.cache[f.id],left)
  assert(g.bag.fuse&&g.bag.cell)
  g.activateRelay()
  g.mission.timer=13.5
  const active=structuredClone(g.mission)
  travel(g,-48000)
  assert.deepEqual(remoteSignal(g),{p:active.tower,retune:false})
  assert(!retune(g))
  assert.deepEqual(g.mission,active)
  assert(!g.bag.cell&&!g.bag.fuse)
})

test('invalid sites leave the original objective and every existing pile alone',()=>{
  const g=world()
  g.readyAtSpawn()
  const m=g.mission,drops=structuredClone(g.drops)
  travel(g)
  g.space.water=()=>true
  assert(!retune(g))
  assert.equal(g.mission,m)
  assert.deepEqual(g.drops,drops)
  g.flight={y:30}
  assert(!remoteSignal(g))
  assert(!remoteSignal(world({mode:'horde'})))
  assert(!remoteSignal(world({mode:'explore'})))
})

test('a stranded Harbour pin stays exact for exploration and has a reproducible playable horde fallback',()=>{
  const seed='Harbour',nonce=47,p=[-220384,5900000]
  const map=createWorld(seed,{cacheScale:.42}),land=new Land(map)
  const start=chooseSpawn(map,nonce,p)
  assert.deepEqual(start.p,p)
  const load=(point,mode)=>{
    const g=new Game({...point,seed},{nonce,mode})
    const [i,j]=point.p.map(tile)
    g.integrate(land.generate(i,j,0))
    g.readyAtSpawn()
    return g
  }
  const swim=load(start,'explore')
  assert.deepEqual(swim.p,p)
  assert(!swim.needsRally)
  const empty=load(start,'horde')
  assert(empty.needsRally)
  assert.equal(empty.horde.count,0)
  const street=rallyPoint(map,nonce,p)
  assert.deepEqual(street.p,rallyPoint(map,nonce,p).p)
  const arena=load(street,'horde')
  assert(!arena.needsRally&&!arena.space.water(arena.p))
  assert.equal(arena.horde.count,250)
})

test('retiring old waves limits save growth while preserving scavenging and player belongings',()=>{
  const g=world({mode:'horde'})
  g.wave=101
  for(let i=1;i<=101;i++){
    const id='wave/'+i+'/0'
    g.killed[id]=g.clock
    g.addDrop([0,0],'infected',id,{cloth:1})
    g.storedExpiry['drop/'+id]={}
  }
  const yours=g.addDrop([0,0],'dropped',null,{water:1})
  g.killed.local=2
  g.horde.retireWaves()
  assert.deepEqual(g.drops.map(d=>d.id),['drop/wave/101/0',yours.id])
  assert.deepEqual(g.cache[yours.id],{water:1})
  assert.equal(Object.keys(g.cache).length,2)
  assert.deepEqual(Object.keys(g.storedExpiry),['drop/wave/101/0'])
  assert.deepEqual(Object.keys(g.killed),['wave/101/0','local'])
  g.mode='survival';g.wave++
  g.horde.retireWaves()
  assert.equal(g.drops.length,2)
})
