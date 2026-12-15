import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {DataUtils} from 'three'
import {World} from '../Elsewhere/src/world.js'
import {readWorldSave,saveWorld} from '../Elsewhere/src/saves.js'
import {world,flat} from './fixture.mjs'
import {makeAnimal,encounters} from '../src/habitats.js'
import {switchGun} from '../src/field-kit.js'
import {sheepDepth,sheepHealth} from '../src/cattle.js'
import {sheepFalls} from '../src/cattle-pose.js'
import {readAnimal,pose} from '../src/wildlife-view.js'
import {offer,finishCare} from '../src/livestock.js'
import {inLens} from '../src/observations.js'
import {takeNearby,vicinity} from '../src/vicinity.js'

const ray=(x=0,y=.55)=>({p:[x,0],y,axis:[0,0,-1]})
function sheep(g,z,id=97){
  const a=makeAnimal('sheep',[0,z],0,id,103)
  a.action='idle';a.yaw=Math.PI/2;a.phase=0;a.size=1
  g.wildlife.animals.push(a)
  return a
}

test('the sheep silhouette follows its grazing animation and leaves clear space under the fleece',()=>{
  const a=sheep(world(),-7)
  assert(sheepDepth(a,ray())<7)
  assert(sheepDepth(a,ray(.61,.73))<7)
  assert(sheepDepth(a,ray(.27,.08))<7)
  assert.equal(sheepDepth(a,ray(0,.22)),Infinity)
  assert.equal(sheepDepth(a,ray(.5,.15)),Infinity)
  a.action='graze'
  assert(sheepDepth(a,ray(.5,.15))<7)
  assert.equal(sheepDepth(a,ray(.61,.73)),Infinity)
  a.yaw=0
  assert.equal(sheepDepth(a,ray(.35,.58)),Infinity)
})

test('only the nearest visible sheep falls, its flock flees and the bundle remains unique',()=>{
  const g=world(),a=sheep(g,-7),b=sheep(g,-11,144)
  switchGun(g,'Digit6')
  g.aim=ray()
  g.horde.shoot()
  assert(g.shotFX.hit&&a.down&&b.alert&&!b.down)
  assert.equal(g.livestock.hurt[a.id],sheepHealth)
  assert(!g.livestock.hurt[b.id])
  assert.equal(g.stats.kills,0)
  assert.equal(g.stats.sheep,1)
  assert(!g.stats.cattle)
  g.wildlife.animals=[a]
  g.cooldown=0;g.horde.shoot()
  assert(!g.shotFX.hit)
  assert.equal(g.drops.length,1)
  assert.equal(inLens(g,g.p,.55,[0,0,-1],20),null)
  assert.equal(offer(g,a),null)
  g.bag={apple:1};g.p=[0,-5]
  finishCare(g,a)
  assert.deepEqual(g.bag,{apple:1})
})

test('walls protect sheep from camera and player traces, including area effects',()=>{
  const block={a:[-3,-1],b:[3,-1],h:4,y:0,r:.08}
  const g=world({},flat(0,0,[block])),a=sheep(g,-5)
  switchGun(g,'Digit6')
  for(const p of [[0,0],[0,-1.5]]){
    g.aim={...ray(),p};g.cooldown=0;g.horde.shoot()
    assert(!g.shotFX.hit&&!a.down&&!g.livestock.hurt[a.id])
  }
  g.effects.detonate(g,{p:[0,0],y:.5,fast:true})
  assert(!g.livestock.hurt[a.id])
  g.effects.detonate(g,{p:[0,-4.6],y:.5,fast:true})
  assert(a.down)
})

test('a streamed sheep retains damage, position and fresh loot across saves, then stays collected',async()=>{
  const d={...flat(),seed:1,env:{biome:'forest',temperature:.66},lights:[],roads:[]}
  d.features.push({kind:'area',tags:{landuse:'pasture'},box:[-56,-56,56,56],p:[[-56,-56],[56,-56],[56,56],[-56,56]]})
  while(!encounters(d,1,false).some(a=>a.kind==='sheep')&&d.seed<200)d.seed++
  const g=world({mode:'explore'},d)
  g.clock=720;g.wildlife.stream(g)
  const a=g.wildlife.animals.find(a=>a.kind==='sheep')
  assert(a)
  g.p=[a.p[0],a.p[1]+1.74]
  g.wildlife.strike(g,a,12)
  assert(!a.down&&a.alert)
  const resume=async g=>{
    const data=await saveWorld(new World(g.seed),{camera:{x:g.p[0],y:g.p[1],z:16},progress:g.snapshot()})
    const saved=(await readWorldSave(data)).progress
    const copy=world({mode:'explore',saved},d)
    copy.wildlife.stream(copy)
    return copy
  }
  const injured=await resume(g)
  const other=injured.wildlife.animals.find(z=>z.id===a.id)
  assert(other&&!other.down)
  injured.wildlife.strike(injured,other,sheepHealth-12)
  assert(other.down)
  const h=await resume(injured)
  const restored=h.wildlife.animals.filter(z=>z.id===a.id)
  assert.equal(restored.length,1)
  assert(restored[0].down&&restored[0].kind==='sheep'&&restored[0].phase>=.81)
  assert.deepEqual(restored[0].p,other.p)
  const {f,bag}=vicinity(h).find(s=>s.f.kind==='carcass')
  assert.deepEqual(bag,{steak:1,thread:1})
  assert(h.storedExpiry[f.id].steak>h.clock)
  h.bag={}
  assert.equal(takeNearby(h,f.id,'steak',1),1)
  assert.equal(takeNearby(h,f.id,'steak',1),0)
  assert.equal(takeNearby(h,f.id,'thread',1),1)
  assert(!h.drops.length)
  h.wildlife.reset();h.wildlife.stream(h)
  assert(!h.wildlife.animals.some(z=>z.id===a.id))
})

test('collected wool is not awarded again and older cow saves still restore as cattle',()=>{
  const g=world(),a=sheep(g,-1.21)
  g.bag={apple:1}
  finishCare(g,a)
  assert(g.livestock.ids[a.id])
  g.wildlife.strike(g,a,sheepHealth)
  assert.deepEqual(g.cache[g.drops[0].id],{steak:1})
  const old=g.addDrop([0,-18],'carcass','cow/112',{steak:2},0)
  old.cow={id:112,yaw:0,side:1}
  g.wildlife.stream(g)
  assert(g.wildlife.animals.some(z=>z.id===112&&z.kind==='dairy-cow'&&z.down))
})

test('sheep have two finite fall poses, baked once and held at rest on either side',()=>{
  const bytes=readFileSync('assets/wildlife/sheep.bin')
  const model=readAnimal(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength))
  const before=model.poses.image.height
  sheepFalls(model);sheepFalls(model)
  const {clips,poses}=model
  assert.equal(poses.image.height,before+2*(clips.fallLeft.frames+1))
  assert(poses.image.data.every(v=>Number.isFinite(DataUtils.fromHalfFloat(v))))
  for(const action of ['fallLeft','fallRight']){
    const a=sheep(world(),-9)
    a.action=action
    const f=at=>{a.phase=at;return pose(a,clips,[0,0]).elements[3]}
    assert(f(.55)>f(.01))
    assert.equal(f(3),f(90))
    assert.equal(f(2)+1,clips[action].start+clips[action].frames)
  }
})
