import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {DataUtils} from 'three'
import {world,flat} from './fixture.mjs'
import {cowDepth} from '../src/cattle.js'
import {makeAnimal,encounters} from '../src/habitats.js'
import {readAnimal,pose} from '../src/wildlife-view.js'
import {cowFalls} from '../src/cattle-pose.js'
import {inLens} from '../src/observations.js'
import {switchGun} from '../src/field-kit.js'
import {offer,finishCare} from '../src/livestock.js'
import {takeNearby,vicinity} from '../src/vicinity.js'

const kind='dairy-cow',ray=(x=0,y=1.03)=>({p:[x,0],y,axis:[0,0,-1]})
function cow(g,x,z,id=132){
  const a=makeAnimal(kind,[x,z],0,id,3104)
  a.action='idle';a.yaw=Math.PI/2;a.phase=0;a.size=1
  g.wildlife.animals.push(a)
  return a
}
test('the cow silhouette follows a grazing head with clear air underneath the belly',()=>{
  const a=cow(world(),0,-7)
  assert(cowDepth(a,ray())<7)
  assert(cowDepth(a,ray(1.31,1.1))<7)
  assert.equal(cowDepth(a,ray(0,.25)),Infinity)
  assert.equal(cowDepth(a,ray(1.02,.21)),Infinity)
  assert(cowDepth(a,ray(-.65,.22))<7)
  a.action='graze'
  assert(cowDepth(a,ray(1.02,.21))<7)
  assert.equal(cowDepth(a,ray(1.31,1.1)),Infinity)
  a.yaw=0
  assert(cowDepth(a,ray())<6.2)
  assert.equal(cowDepth(a,ray(.52,1)),Infinity)
})

test('an unobstructed hit affects the nearest cow, startles its herd, and persists between visits',()=>{
  const g=world(),a=cow(g,0,-7),b=cow(g,0,-11,229)
  switchGun(g,'Digit6')
  g.aim=ray()
  g.horde.shoot()
  assert(g.shotFX.hit&&a.alert&&b.alert)
  assert(g.livestock.hurt[a.id]>0&&!a.down)
  assert(!g.livestock.hurt[b.id])
  const h=world({saved:JSON.parse(JSON.stringify(g.snapshot()))}),other=cow(h,0,-7)
  h.cooldown=0;h.aim=ray()
  h.horde.shoot()
  assert(other.down)
  assert.equal(h.stats.kills,0)
  assert.equal(h.stats.cattle,1)
  assert.equal(h.drops.length,1)
  assert(h.storedExpiry[h.drops[0].id].steak>h.clock)
  h.cooldown=0;h.horde.shoot()
  assert(!h.shotFX.hit)
  assert.equal(h.drops.length,1)
  assert.equal(inLens(h,h.p,1,[0,0,-1],20),null)
  assert.equal(offer(h,other),null)
  h.p=[0,-5];h.bag={greens:2,empty:1};finishCare(h,other)
  assert.deepEqual(h.bag,{greens:2,empty:1})
})

test('opaque geometry blocks pasture hits from both camera and player',()=>{
  const block={a:[-3,-1],b:[3,-1],h:4,y:0,r:.08}
  const g=world({},flat(0,0,[block])),a=cow(g,0,-6)
  switchGun(g,'Digit7')
  for(const origin of [[0,0],[0,-1.5]]){
    g.aim={...ray(),p:origin};g.cooldown=0;g.horde.shoot()
    assert(!g.shotFX.hit&&!a.down&&!g.livestock.hurt[a.id])
  }
  g.effects.detonate(g,{p:[0,0],y:1,fast:true})
  assert(!g.livestock.hurt[a.id])
  g.effects.detonate(g,{p:[0,-5.5],y:1,fast:true})
  assert(a.down)
})

test('a real streamed pasture restores one body and cannot respawn a collected cow on the same day',()=>{
  const d={...flat(),seed:1,env:{biome:'forest',temperature:.66},lights:[],roads:[]}
  d.features.push({kind:'area',tags:{landuse:'farmyard'},box:[-56,-56,56,56],p:[[-56,-56],[56,-56],[56,56],[-56,56]]})
  while(!encounters(d,1,false).some(a=>a.kind===kind)&&d.seed<200)d.seed++
  const g=world({mode:'explore'},d)
  g.clock=720;g.wildlife.stream(g)
  const a=g.wildlife.animals.find(a=>a.kind===kind)
  assert(a)
  g.p=[a.p[0],a.p[1]+1.82]
  g.wildlife.strike(g,a,120)
  const h=world({mode:'explore',saved:JSON.parse(JSON.stringify(g.snapshot()))},d)
  h.wildlife.stream(h)
  const restored=h.wildlife.animals.filter(b=>b.id===a.id)
  assert.equal(restored.length,1)
  assert(restored[0].down&&restored[0].phase>=1.04)
  assert.deepEqual(restored[0].p,a.p)
  const {f,bag}=vicinity(h).find(s=>s.f.kind==='carcass')
  assert.deepEqual(bag,{steak:2})
  h.bag={}
  assert.equal(takeNearby(h,f.id,'steak',2),2)
  assert.equal(takeNearby(h,f.id,'steak',2),0)
  assert(!h.drops.length)
  h.wildlife.reset();h.wildlife.stream(h)
  assert(!h.wildlife.animals.some(b=>b.id===a.id))
})

test('the two fall clips play to rest without looping or growing the pose texture on reuse',()=>{
  const bytes=readFileSync('assets/wildlife/dairy-cow.bin')
  const model=readAnimal(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength))
  const before=model.poses.image.height
  cowFalls(model);cowFalls(model)
  const {clips,poses}=model
  assert.equal(poses.image.height,before+2*(clips.fallLeft.frames+1))
  assert(poses.image.data.every(v=>Number.isFinite(DataUtils.fromHalfFloat(v))))
  for(const action of ['fallLeft','fallRight']){
    const a=cow(world(),0,-9)
    a.action=action
    const f=at=>{a.phase=at;return pose(a,clips,[0,0]).elements[3]}
    assert(f(.61)>f(.02))
    assert.equal(f(3),f(90))
    assert.equal(f(2)+1,clips[action].start+clips[action].frames)
  }
})
