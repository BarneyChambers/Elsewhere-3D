import test from 'node:test'
import assert from 'node:assert/strict'
import {terrainField} from '../src/habitat.js'
import {ledges,buildLedges,skyLedges} from '../src/ledges.js'
import {line,polygon,centerBox,segDist2,dist2,inside} from '../src/geo.js'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {canopy} from '../src/aerial.js'
import {Batch,STRIDE} from '../src/mesh.js'

const sand=polygon('plain',[[-850,-850],[850,-850],[850,850],[-850,850]],{natural:'sand'})
const lane=line('east pass',[[-650,0],[650,0]],{highway:'primary',width:10})
const stream=line('crossing',[[0,-650],[0,650]],{waterway:'stream',width:5})
const yard=polygon('yard',[[68,68],[187,68],[187,187],[68,187]],{landuse:'residential'})
const env={biome:'desert',elevation:105,temperature:.67,moisture:.17}
const features=[sand,lane,stream,yard]
const sample=(i,j,seed=488,fs=features,biome=env)=>{
  const origin=[128*i,128*j],box=centerBox(origin,64)
  return {origin,seed,box,env:biome,fs,habitat:terrainField(seed,origin)}
}
test('beds follow exposed ground and reserve an entire clear envelope across sector seams',()=>{
  const plans=[]
  for(let j=-3;j<=3;j++)for(let i=-3;i<=3;i++){
    const tile=sample(i,j),plan=ledges(tile)
    assert.deepEqual(plan,ledges(sample(i,j,488,[...features].reverse())))
    for(const {p,r,blocks} of plan){
      assert.ok(segDist2(p,...lane.p)>(r+5)**2)
      assert.ok(segDist2(p,...stream.p)>(r+2.5)**2)
      assert.ok(!inside(p,yard.box))
      assert.ok(tile.habitat(...p).stone>.27)
      for(const item of plans)assert.ok(dist2(item.p,p)>(r+item.r)**2)
      for(const block of blocks)for(const v of block.rim){
        assert.ok(inside(v,tile.box))
        assert.ok(dist2(v,p)<r*r)
      }
      plans.push({p,r})
    }
  }
  assert.ok(plans.length>20&&plans.length<160)
  const bare=Array.from({length:10},(_,i)=>ledges(sample(i-5,0,655,[sand])))
  assert.ok(bare.some(group=>group.length))
  assert.notDeepEqual(bare,Array.from({length:10},(_,i)=>ledges(sample(i-5,0,488,[sand]))))
  for(const biome of ['ocean','ice','wetland','rainforest'])
    for(let i=-3;i<=3;i++)assert.deepEqual(ledges(sample(i,0,488,[],{biome})),[])
})

test('rock geometry has embedded feet and colliders at the same corners on slopes',()=>{
  const tile=sample(1,1,488,[sand])
  const plan=Array.from({length:12},(_,i)=>ledges(sample(1,1,i,[sand]))).find(items=>items.length)
  const solids=[],heights=([x,z])=>11+.14*x-.19*z
  Object.assign(tile,{h:heights,solids,shadows:[],base:new Batch(tile.origin),near:new Batch(tile.origin),
    solid:(a,b,y,h)=>solids.push({a,b,y,h})})
  buildLedges(tile,plan)
  const mesh=tile.base.bake()
  assert.ok(mesh.data.length>STRIDE*10&&mesh.data.every(Number.isFinite))
  assert.ok(mesh.indices.every(i=>i<mesh.data.length/STRIDE))
  for(const item of plan)for(const block of item.blocks){
    for(const p of block.rim){
      const wall=solids.find(s=>s.a===p)
      assert.ok(wall&&wall.y<heights(p)&&wall.y+wall.h>=heights(p))
    }
  }
  const verts=[],indices=[]
  skyLedges(plan,tile.origin,heights,(x,y,z,c,k)=>verts.push([x,y,z,c,k])-1,indices)
  assert.ok(verts.flat().every(Number.isFinite))
  assert.ok(indices.length>0&&indices.length<mesh.indices.length)
  assert.ok(indices.every(i=>i>=0&&i<verts.length))
})

test('distant outcrops survive chart replacement and planting avoids their footprint',()=>{
  const world=new World('Cut cliffs'),land=new Land(world)
  world.terrainAt=()=>env
  world.query=()=>features
  const a=[],b=[]
  const trees=canopy(land,features,[0,0],512,[],a)
  canopy(land,features,[256,0],512,[],b)
  const near=plan=>plan.filter(q=>dist2(q.p,[128,0])<245**2)
  assert.ok(near(a).length>5)
  assert.deepEqual(near(a),near(b))
  for(const [p] of trees)for(const q of a)assert.ok(dist2(p,q.p)>q.r*q.r)
})

test('each rock fades outside the near ring before its cached footprint can be evicted',()=>{
  const plan=Array.from({length:30},(_,seed)=>ledges(sample(0,0,seed,[sand]))).find(group=>group.length)
  const scene=origin=>{
    const times=[],vertices=[],faces=[]
    skyLedges(plan,origin,()=>50,(x,y,z)=>vertices.push([x+origin[0],y,z+origin[1]])-1,faces,times)
    return {times,vertices}
  }
  const {times,vertices}=scene([0,0])
  let count=0
  assert.equal(times.length,plan.length*3)
  for(const [base,length,limit] of times){
    assert.equal(base,count)
    assert.ok(limit*9-146>=258)
    assert.ok(limit*9+316<=1408)
    count+=length
  }
  assert.equal(vertices.length,count)
  assert.deepEqual(scene([256,0]).times,times)
  assert.equal(scene([1460,0]).vertices.length,0)
})
