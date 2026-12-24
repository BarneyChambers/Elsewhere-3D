import test from 'node:test'
import assert from 'node:assert/strict'
import {random} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {shireBoundary} from '../src/shire-boundaries.js'
import {shireCrown} from '../src/shire-trees.js'
import {tree} from '../src/flora.js'
import {planting} from '../src/planting.js'

const origin=[1746055.51,-5028119.34],east=x=>[origin[0]+x,origin[1]]
function survey(Mesh=Batch,lo=-1,hi=12){
  return {seed:12345,box:[east(lo)[0],origin[1]-2,east(hi)[0],origin[1]+2],
    owns:p=>p[0]>=east(lo)[0]&&p[0]<east(hi)[0],
    h:p=>11+.027*(p[0]-origin[0]),base:new Mesh(origin),near:new Mesh(origin),
    solids:[],solid(a,b,low,h,door,r){this.solids.push({a,b,low,h,r})}}
}
function vertices(m,t){
  const {data,indices}=m.bake(),out=[]
  assert.ok(data.length>0&&data.every(Number.isFinite))
  assert.ok(indices.length>0&&indices.every(i=>i<m.n))
  for(let i=0;i<data.length;i+=STRIDE)if(data[i+8]===t)out.push([...data.subarray(i,i+STRIDE)])
  return out
}

// Each edge of a closed mass has two incident triangles, even when
// the bottom of a hedge runs below the turf on a sloping lane.
function closed(m){
  const {data,indices}=m.bake(),edges=new Map()
  for(let i=0;i<indices.length;i+=3){
    if(data[indices[i]*STRIDE+8]!==T.fieldHedge)continue
    for(let k=0;k<3;k++){
      const a=indices[i+k],b=indices[i+(k+1)%3]
      const key=Math.min(a,b)*m.n+Math.max(a,b)
      edges.set(key,(edges.get(key)||0)+1)
    }
  }
  assert.ok(edges.size>0&&[...edges.values()].every(n=>n===2))
}
function replay(t,layout){
  for(const band of ['base','near']){
    assert.equal(t[band].n,layout[band].n)
    assert.equal(t[band].indices.length,layout[band].indices.length)
  }
}

test('both kinds of hawthorn stay closed, in bounds and continuous across a sector edge',()=>{
  for(const field of [true,false]){
    const f={id:'croft/gate',p:[origin,east(11)],tags:{barrier:'hedge',height:field?'1.63':'1.13'},shire:{field}}
    const seam=4.831,t=survey(),layout=survey(BatchLayout),left=survey(Batch,-1,seam),right=survey(Batch,seam)
    for(const q of [t,layout,left,right])shireBoundary(q,f)
    replay(t,layout)
    closed(t.base)
    assert.ok(t.solids.length&&t.solids.every(s=>s.garden))
    const joint=q=>vertices(q.base,T.fieldHedge).filter(([x])=>Math.abs(x-seam)<.00001)
    assert.ok(joint(left).length>=8)
    assert.deepEqual(joint(left),joint(right))
    for(const band of ['base','near']){
      const leaves=vertices(t[band],T.leaf)
      assert.ok(leaves.length&&leaves.every(v=>v[6]>=8&&v[0]>=0&&v[0]<=11&&Math.abs(v[2])<(field?.65:.43)))
      assert.deepEqual([...vertices(left[band],T.leaf),...vertices(right[band],T.leaf)],leaves)
    }
    assert.ok(t.base.n<(field?280:430)&&t.near.n<(field?190:280))
  }
})

test('every fork of a shire crown has curved leaf cutouts, including the view from underneath',()=>{
  for(const apple of [true,false]){
    const h=apple?4.8:15
    for(const gap of [1.27,h*.81]){
      const t=survey(),layout=survey(BatchLayout)
      const trunk=k=>[origin[0]+Math.min(h*.09,gap*.14)*k*k,11+k*h,origin[1]]
      for(const q of [t,layout])shireCrown(q,apple?'shireApple':'shireOak',random(2171),trunk,gap,h,h*.018,0x607536)
      replay(t,layout)
      // No opaque centre can project below a branch as a solid point.
      const canopy=vertices(t.base,T.leaf)
      assert.equal(vertices(t.base,T.bark).length+canopy.length,t.base.n)
      const bends=canopy.filter(v=>v[6]>0&&v[6]<1&&v[7]>0&&v[7]<1)
      assert.ok(bends.length>=(apple?8:12)*2)
      for(const leaves of [canopy,vertices(t.near,T.leaf)]){
        assert.ok(leaves.length&&leaves.every(v=>v[6]>=0&&v[6]<=1&&v[7]>=0&&v[7]<=1))
        assert.ok(leaves.every(([x,y,z])=>Math.hypot(x,z)<gap&&y>=11+Math.min(1.83,h*.396)))
      }
      assert.ok(t.base.n<=(apple?700:1060)&&t.near.n<=(apple?960:660))
    }
  }
})

test('only smaller broadleaves in a village receive the low fans, retaining loot and impact ranges',()=>{
  const env={biome:'grass'}
  let seed=0
  while(seed<64&&planting(env,null,origin,seed,'shireBroad')!=='green')seed++
  assert.ok(seed<64)
  function specimen(mode,district){
    const t={...survey(),fs:[],blocks:[],env,district,seed,roadSpace:()=>true,shadows:[],finds:[],
      loot(...args){this.finds.push(args)}}
    assert.ok(tree(t,origin,'sapling',8,mode,false,true))
    return t
  }
  const field=specimen('shireBroad',null),village=specimen('green',{shire:true})
  const plain=specimen('green',null),outside=specimen('green',{shire:false})
  assert.deepEqual(village.base.bake(),field.base.bake())
  assert.deepEqual(outside.base.bake(),plain.base.bake())
  assert.notDeepEqual(vertices(field.base,T.leaf),vertices(plain.base,T.leaf))
  replay(field,plain)
  assert.deepEqual(field.finds,plain.finds)
  assert.ok(field.solids[0].tree)
  assert.deepEqual(field.solids,plain.solids)
  assert.ok(field.base.n<=310&&field.near.n<=424)
})
