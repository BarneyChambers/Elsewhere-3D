import test from 'node:test'
import assert from 'node:assert/strict'
import {GENERATOR_ID,World,nearby,restoreWorld,saveWorld} from '../Elsewhere/src/index.js'
import {shareViewLink} from '../Elsewhere/app/view-link.js'
import {readLocation} from '../src/location.js'
import {Game} from '../src/game.js'
import {dist} from '../src/geo.js'

// Use one real address through the worker entry point and the independent
// atlas API. A stub map or a second copy of the street data would hide drift.
test('travel from a shared map, search and inspect a venue, then reopen a marked route in both clients',async t=>{
  let reply,sequence=0
  const old=Object.getOwnPropertyDescriptor(globalThis,'self')
  t.after(()=>{if(old)Object.defineProperty(globalThis,'self',old);else delete globalThis.self})
  globalThis.self={postMessage:r=>{reply=structuredClone(r)}}
  await import('../src/worker.js')
  async function run(op,params){
    const id=++sequence
    await self.onmessage({data:{id,op,...params}})
    assert.equal(reply?.id,id)
    assert.equal(reply.error,undefined)
    assert.equal(reply.generator,GENERATOR_ID)
    return reply.data
  }
  const seed='Hollow-18PWFT0',camera={x:-3720922.7,y:8773095.3,z:17}
  const view=readLocation(shareViewLink('file:///private/game.html',{...camera,seed}))
  const start=await run('start',{...view,nonce:1})
  assert.equal(start.town,'Wrenwall')
  assert.ok(dist(start.p,view.point)<1)
  const game=new Game(start,{mode:'explore'})
  const atlas=new World(seed)
  const [venue]=nearby(atlas,view.point,'Crowell Bar',{radius:320})
  assert.equal(venue.name,'Crowell Bar')
  const details=await run('details',{p:venue.p})
  assert.ok(details.features.some(f=>f.name===venue.name))
  const road=await run('route',{a:start.p,b:venue.p,mode:'walk'})
  assert.ok(road.p.length>=2)
  game.marker=venue.p.slice()
  game.route=road.p
  const progress=game.snapshot()
  const backup=await run('save',{progress})
  const unpacked=await restoreWorld(backup)
  assert.equal(unpacked.world.seed,seed)
  assert.deepEqual(unpacked.progress.route,road.p)
  assert.deepEqual(unpacked.progress.marker,venue.p)
  assert.equal(nearby(unpacked.world,view.point,'Crowell Bar',{radius:320})[0].id,venue.id)
  const layers={languages:true,roads:true,terrain:false,buildings:true}
  const standalone=await saveWorld(unpacked.world,{camera,layers,progress:unpacked.progress})
  const fresh=await run('open',{text:standalone})
  assert.deepEqual(fresh.layers,layers)
  assert.deepEqual(fresh.camera,camera)
  assert.deepEqual(fresh.progress,unpacked.progress)
})
