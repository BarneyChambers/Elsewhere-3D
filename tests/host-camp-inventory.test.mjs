import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {restoreWorld} from '../Elsewhere/src/saves.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {chooseSpawn} from '../src/spawn.js'
import {exportRun,Records,runId} from '../src/saves.js'
import {openRun,saveLocal} from '../src/run-session.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {dist,heading,sub,tile} from '../src/geo.js'
import {pickup} from './camp-controls.mjs'
import {liveSource} from '../src/server-actions.js'
import {moveAmount} from '../src/transfer-plan.js'
import {takeNearby,vicinity,withinReach} from '../src/vicinity.js'
import {input} from './fixture.mjs'

const source='drop/camp-kit'
const options={cacheScale:.06}
const kit=g=>g.drops.find(f=>f.id===source)

function start(world,saved){
  const point={...chooseSpawn(world,1,saved?.p),seed:world.seed,generator:GENERATOR_ID}
  const g=new Game(point,{mode:'explore',nonce:1,saved})
  const land=new Land(world)
  g.integrate(land.generate(...point.p.map(tile),0,'explore','full',0))
  g.readyAtSpawn(!!saved)
  return g
}

// Use the game's synchronous local slot and real Continue reader. The storage
// surface stays in memory, with no IndexedDB catalogue or other tab involved.
function slot(){
  const data=new Map()
  const local={getItem:key=>data.get(key)??null,setItem:(key,value)=>data.set(key,value)}
  const records=new Records({list:()=>[],put:()=>false},local)
  return async g=>{
    const app={game:g,records}
    assert.ok(await saveLocal(app,g),app.saveProblem)
    const {saved,changed,recovery}=await openRun(records,runId(g),null)
    assert.ok(!changed&&!recovery)
    assert.equal(saved.savedGenerator,GENERATOR_ID)
    return saved
  }
}

function approach(g){
  const item=kit(g),forward={...input,w:true}
  let steps=0
  while(!withinReach(g,item)&&steps<120){
    g.camYaw=heading(sub(item.p,g.p))
    g.walk(forward,1/30)
    steps++
  }
  for(let i=0;i<12;i++)g.walk(input,1/30)
  assert.ok(withinReach(g,item))
  return steps
}

// Use inventory's rendered keys and its actual click and pointer handlers.
async function observe(seed){
  const game=start(new World(seed,options))
  assert.equal(game.mode,'explore')
  assert.equal(kit(game).name,'Camping supplies')
  assert.equal(game.cache[source].wall,1)
  assert.ok(!game.bag.wall)
  assert.ok(!withinReach(game,kit(game)))
  assert.equal(takeNearby(game,source,'wall'),0)
  const fresh=await slot()(game)
  assert.equal(fresh.cache[source].wall,1)
  assert.ok(!fresh.bag.wall)
  const {world,progress}=await restoreWorld(await exportRun(fresh),options)
  const rows=[]
  // Independent continuations of the same untouched native save.
  for(const route of ['take','bar','pack','all','search']){
    const checkpoint=slot()
    const g=start(world,validateSurvivor(structuredClone(progress),seed))
    const item=kit(g)
    assert.equal(liveSource(g,item),undefined)
    assert.equal(takeNearby(g,source,'wall'),0)
    const steps=approach(g)
    assert.ok(steps>0)
    assert.equal(vicinity(g).filter(s=>s.f.id===source).length,1)
    const bag={...g.bag},stock={...g.cache[source]},bar=g.actionBar.slice()
    pickup(g,route)
    const empty=route==='all'
    for(const id of empty?Object.keys(stock):['wall']){
      bag[id]=(bag[id]||0)+stock[id]
      delete stock[id]
    }
    const remaining=empty?undefined:stock
    if(route==='bar')bar[2]='wall'
    assert.deepEqual({...g.bag},bag)
    assert.deepEqual(g.cache[source],remaining)
    assert.deepEqual(g.actionBar,bar)
    assert.equal(takeNearby(g,source,'wall'),0)
    const saved=await checkpoint(g)
    assert.equal(saved.bag.wall,1)
    assert.deepEqual(saved.cache[source],remaining)
    const h=start(world,saved)
    assert.equal(h.drops.filter(f=>f.id===source).length,empty?0:1)
    if(!empty)assert.ok(withinReach(h,kit(h)))
    assert.equal(takeNearby(h,source,'wall'),0)
    assert.equal(moveAmount(h,kit(h)??item,'wall',1),0)
    assert.deepEqual({...h.bag},bag)
    assert.deepEqual(h.cache[source],remaining)
    assert.deepEqual(h.actionBar,bar)
    const retry=await checkpoint(h)
    assert.equal(retry.bag.wall,1)
    assert.deepEqual(retry.cache[source],remaining)
    rows.push({seed,route,steps,range:dist(g.p,item.p),wall:retry.bag.wall,stock,original:fresh.campCommand,
      command:saved.campCommand,again:retry.campCommand})
  }
  return rows
}

function checkCommand({seed,route,original,command,again}){
  const label=seed+' '+route+' campCommand'
  assert.equal(Object.keys(original?.committed??{}).length,0,label)
  assert.ok(command?.committed,label+' missing in local save')
  assert.equal(Object.keys(command.committed).length,1,label+' should commit the wall exactly once')
  assert.deepEqual(again?.committed,command.committed,label+' changed after reload and retry')
}

test('Explore camping supplies use one local wall command across inventory controls, Search and Continue',async()=>{
  for(const seed of ['0','00'])for(const row of await observe(seed))checkCommand(row)
})

// A normal source keeps the local transfer rules even beside a camp kit.
function ordinarySearch(seed){
  const g=start(new World(seed,options))
  const stock=structuredClone(g.cache[source]),prior=g.bag.bandage
  for(const route of ['take:bandage','all']){
    assert.ok(g.drop('bandage'))
    const item=g.drops.at(-1)
    assert.notEqual(item.id,source)
    assert.equal(liveSource(g,item),item)
    assert.equal(g.cache[item.id].bandage,1)
    pickup(g,route,null,item)
    assert.equal(g.bag.bandage,prior)
    assert.ok(!g.drops.includes(item))
    assert.deepEqual(g.cache[source],stock)
    assert.equal(Object.keys(g.campCommand?.committed??{}).length,0)
  }
}

test('ordinary Search clicks keep their own source and stock',()=>{
  for(const seed of ['0','00'])ordinarySearch(seed)
})
