// Generate only with the recorded earlier native pair. No current generator
// is relabelled to create a legacy checkpoint.
import assert from 'node:assert/strict'
import {World} from '../../../Elsewhere/src/world.js'
import {GENERATOR_ID} from '../../../Elsewhere/src/revision.js'
import {Game} from '../../../src/game.js'
import {Land} from '../../../src/tiles.js'
import {chooseSpawn} from '../../../src/spawn.js'
import {tile} from '../../../src/geo.js'
import {speak} from '../../../src/company.js'
import {Records,exportRun,runId} from '../../../src/saves.js'
import {readBackup,readCheckpoint,saveLocal} from '../../../src/run-session.js'

export async function historical(seed,local){
  assert.equal(GENERATOR_ID,'347f57073d8d1af3e48d064e0d8a59be1cb1ca8d06120e215076c7aa0887b5f3')
  const world=new World(seed,{cacheScale:.06})
  function enter(saved){
    const start={...chooseSpawn(world,0,saved?.p),seed}
    const g=new Game(start,{mode:'explore',nonce:0,testKit:false,saved})
    g.integrate(new Land(world).generate(...start.p.map(tile),0,g.mode,'coarse',0))
    g.readyAtSpawn(!!saved)
    return g
  }
  const g=enter(),actor=g.partner
  g.p=actor.p.slice()
  g.y=actor.y
  assert.ok(speak(g,'join'))
  let pack
  g.onPanel=(id,row)=>{if(id==='loot')pack=row}
  speak(g,'packs')
  assert.equal(pack.id,actor.id)
  const before=g.cache[pack.id].beans
  assert.equal(g.transfer(pack,'beans',1,true,true),1)
  const store={list:async()=>[],put:async()=>{throw Error('No catalogue')}}
  const records=new Records(store,local),app={records,game:g}
  assert.ok(await saveLocal(app,g))
  const id=runId(g),key=Array.from({length:local.length},(_,i)=>local.key(i)).find(k=>k.endsWith(id))
  const raw=local.getItem(key)
  const next=new Records(store,local)
  const opened=await readCheckpoint(next,(await next.list(id))[0])
  assert.equal(opened.changed,false)
  const text=await exportRun(opened.saved)
  const recovered=await readBackup(new Blob([text]),()=>true)
  const restored=enter(recovered.saved)
  assert.equal(restored.partner.id,pack.id)
  assert.deepEqual(restored.cache[pack.id],g.cache[pack.id])
  assert.equal(restored.cache[pack.id].beans,before+1)
  assert.equal(local.getItem(key),raw)
  return {seed,key,raw,text}
}
