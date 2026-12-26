import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld} from '../Elsewhere/src/world.js'
import {world,flat,advance,aimAt} from './fixture.mjs'
import {Game} from '../src/game.js'
import {MAX_INFECTED} from '../src/horde.js'
import {Land} from '../src/tiles.js'
import {chooseSpawn,rallyPoint} from '../src/spawn.js'
import {remoteSignal,journalSignal,retune} from '../src/relay.js'
import {dist,dist2,tile,SIZE} from '../src/geo.js'
import {withinReach} from '../src/vicinity.js'
import {walkingRoute} from '../src/walking-route.js'

function travel(g,i=48000,solids=[]){
  const p=[i*SIZE,0]
  g.relocate({p,centre:p,town:'East Bank'})
  g.integrate(flat(i,0,solids))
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

const x=48000*SIZE
const fence=z=>({a:[x-SIZE/2,z],b:[x+SIZE/2,z],r:.11,h:4,y:0})

for(const z of [-5,-27])test('a wall at '+z+' m leaves a walkable supply case and working mast on retune',()=>{
  const g=world({testKit:false})
  g.readyAtSpawn()
  travel(g,48000,[fence(z)])
  assert(retune(g))
  const {mission:m,space:s}=g
  const box=g.drops.find(d=>d.id===m.cache)
  assert.equal(g.drops.filter(d=>d.id===m.cache).length,1)
  const loot=walkingRoute(s,g.p,g.y,m.cachePos,(p,y)=>withinReach({space:s,p,y},box))
  assert(loot.p)
  g.p=loot.p;g.y=loot.y
  g.reveal(box)
  for(const part of ['fuse','cell'])assert(g.transfer(box,part,1))
  const mast=walkingRoute(s,g.p,g.y,m.tower,(p,y)=>{
    g.p=p;g.y=y
    aimAt(g,m.tower,m.y+1)
    return g.prompt?.action==='relay'
  })
  assert(mast.p&&m.tower[1]>z&&box.p[1]>z)
  assert.equal(g.relayConnected,true)
})

test('reject a local signal trapped beyond the walls without replacing a single saved destination',()=>{
  const g=world({testKit:false})
  g.readyAtSpawn()
  const walls=[-9,9].flatMap(t=>[fence(t),{a:[x+t,-64],b:[x+t,64],r:.11,h:4,y:0}])
  travel(g,48000,walls)
  const {mission,drops,navVersion}=g,original=structuredClone({mission,drops,cache:g.cache})
  const marker=g.marker=mission.tower.slice(),route=g.route=[marker],directions=g.directions=['Return']
  let saves=0
  g.onSave=()=>saves++
  assert(!retune(g))
  assert.equal(saves,0)
  assert.equal(g.navVersion,navVersion)
  assert.equal(g.mission,mission)
  assert.equal(g.drops,drops)
  assert.equal(g.marker,marker)
  assert.equal(g.route,route)
  assert.equal(g.directions,directions)
  assert.deepEqual({mission,drops,cache:g.cache},original)
  assert.equal(journalSignal(g).retune,true)
})

test('an unverified pin offers a local retry in the journal while keeping the HUD destination',()=>{
  const g=world({testKit:false})
  g.readyAtSpawn()
  const old=g.objective().p
  g.relayConnected=false
  assert.equal(remoteSignal(g),null)
  assert.deepEqual(g.objective().p,old)
  assert(journalSignal(g).retune)
  assert(retune(g))
  assert.equal(journalSignal(g),null)
  assert(!retune(g))
})

test('the radio in a parked car uses its dry exit without ejecting or moving the driver',()=>{
  const g=world({testKit:false})
  g.readyAtSpawn()
  travel(g)
  const p=g.p.slice()
  g.vehicles.radio={id:'radio',model:1,type:'car',p,y:0,u:[0,-1],yaw:0,hp:100,v:0}
  g.driving='radio'
  g.reindex()
  assert(g.space.solid(g.p,g.y,.33))
  assert(retune(g))
  assert.equal(g.driving,'radio')
  assert.equal(dist2(g.p,p),0)
  assert.equal(g.relayConnected,true)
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

// Load the same nine sectors as a new game. Missing neighbours can leave
// false routes off the edge of a confined island.
function loadArena(g,land,pinned){
  const [i,j]=g.p.map(tile)
  for(let x=i-1;x<=i+1;x++)for(let z=j-1;z<=j+1;z++)g.integrate(land.generate(x,z,0))
  g.readyAtSpawn(false,pinned)
}
function checkWave(g){
  assert(g.ready&&!g.needsRally&&!g.space.water(g.p))
  assert.equal(g.horde.count,MAX_INFECTED)
  assert.equal(g.round.size,g.horde.count)
  assert.equal(new Set(g.enemies.map(z=>z.id)).size,g.round.size)
  assert(g.enemies.every(z=>z.hp>0&&!g.space.water(z.p)&&!g.space.room(z.p)&&dist(g.p,z.p)>=20))
  const panels=[]
  g.onPanel=id=>panels.push(id)
  advance(g,.05)
  assert.equal(g.horde.alerted,g.round.size)
  for(const z of g.enemies.slice(1))g.horde.hurt(z,101)
  advance(g,.05)
  assert.equal(g.horde.count,1)
  assert(!g.round.cleared)
  g.horde.hurt(g.enemies[0],101)
  advance(g,.05)
  assert.equal(g.horde.count,0)
  assert.equal(g.stats.kills,g.round.size)
  assert.equal(g.round.cleared,!g.benchmark)
  assert.deepEqual(panels,g.benchmark?[]:['victory'])
}

test('Harbour rejects the empty pin before play, then rallies the same survivor on a dry street',()=>{
  const seed='Harbour',nonce=47,p=[-220384,5900000]
  const map=createWorld(seed,{cacheScale:.42}),land=new Land(map)
  const start={...chooseSpawn(map,nonce,p),seed}
  const swim=new Game(start,{nonce,mode:'explore'})
  swim.integrate(land.generate(...p.map(tile),0))
  swim.readyAtSpawn(false,true)
  assert.deepEqual(swim.p,p)
  assert(swim.ready&&swim.swimming&&!swim.needsRally)
  const g=new Game(start,{nonce,mode:'horde'})
  loadArena(g,land,true)
  assert(g.needsRally&&!g.ready)
  assert.equal(g.horde.count,0)
  assert.equal(g.wave,0)
  advance(g,.1)
  assert.equal(g.time,0)
  assert(!g.round.cleared)
  const street=rallyPoint(map,nonce,p)
  assert.deepEqual(street.p,rallyPoint(map,nonce,p).p)
  g.relocate(street)
  g.yaw=g.camYaw=street.yaw
  loadArena(g,land,false)
  assert.equal(g.seed,seed)
  assert.equal(g.wave,1)
  checkWave(g)
})

test('Prince Road can be cleared and the Ember-Field benchmark keeps its timed ending',()=>{
  for(const [seed,p] of [['Hollow-18PWFT0',[-3721091.5,8773036.3]],['Ember-Field',null]]){
    const nonce=47,map=createWorld(seed,{cacheScale:.42})
    const start={...chooseSpawn(map,nonce,p),seed}
    const g=new Game(start,{nonce,mode:'horde',benchmark:!p})
    loadArena(g,new Land(map),!!p)
    assert.deepEqual(g.p,start.p)
    checkWave(g)
  }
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
