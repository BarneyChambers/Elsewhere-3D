import assert from 'node:assert/strict'
import test from 'node:test'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {estatePlan} from '../src/russian-panels.js'
import {castCore} from '../src/russian-cores.js'

const a={quarter:{region:'ru',district:'estate',form:'point'},tex:T.precast,seed:3551,
  c:0xbfbdb2,trim:0xe4dcd1}
const wall={q:(x,z=0)=>[x,z],u:[1,0],y:128.75,levels:14,len:18.9,cols:7,dy:3.2,
  front:true,index:0,store:true,gap:2.15}
const fabric={year:1981,structure:'concrete',balcony:'cantilever',wear:.2}

test('an estate repeats its structural series, keeping a single side volume clear of the loggia',()=>{
  const profiles=new Set()
  for(let series=0;series<3;series++)for(const hand of [0,1]){
    const block=(series<<9)|(hand<<8)
    const w={...wall,index:1,front:false,store:false}
    const plans=[99,4431,63352].map(seed=>estatePlan({...a,block,seed},w,fabric))
    for(const p of plans){
      assert.equal(p.core.series,series)
      assert.equal(p.core.rise,0)
      assert.equal(p.stacks.length,1)
      const side=p.core.cheeks,loggia=p.stacks[0].cheeks
      assert(hand?side.right<loggia.left:side.left>loggia.right)
      assert.deepEqual(p.core,plans[0].core)
    }
    const front=estatePlan({...a,block},wall,fabric)
    assert(front.core.landing&&front.core.series===series)
    assert.equal(front.core.rise,front.stair.rise)
    assert.equal(front.core.depth,front.stair.projection)
    profiles.add(front.core.paint.body)
  }
  assert.equal(profiles.size,3)
  for(const w of [{...wall,pitched:true},{...wall,gap:.2},{...wall,index:1,gap:.22}])
    assert.equal(estatePlan({...a,block:58},w,fabric).core,undefined)
  const walkup={...a,block:72,quarter:{...a.quarter,form:'walkup'}}
  assert.equal(estatePlan(walkup,wall,fabric).core,undefined)
})

test('precast frames and brick shafts leave the real windows and entrance storey unobstructed',()=>{
  for(const block of [0,256,512,768,1024,1280])for(const cols of [4,5,8,11])for(const index of [0,1]){
    const w={...wall,index,front:index===0,store:index===0,len:cols*2.7,cols}
    const plan=estatePlan({...a,block},w,fabric)
    assert(plan.core)
    const top=w.y+w.levels*w.dy
    const draw=C=>{
      const tile={base:new C(),near:new C()}
      castCore(w,plan,w.y,top,null,null,tile)
      return tile
    }
    const tile=draw(Batch),layout=draw(BatchLayout)
    for(const layer of ['base','near']){
      const {data,indices}=tile[layer].bake()
      assert.equal(layout[layer].n,data.length/STRIDE)
      assert.equal(layout[layer].indices.length,indices.length)
      for(let i=0;i<indices.length;i+=3){
        const offsets=[0,1,2].map(k=>indices[i+k]*STRIDE)
        const xs=offsets.map(k=>data[k]),ys=offsets.map(k=>data[k+1]-w.y)
        assert(offsets.every(k=>data[k+2]>=0&&data[k+2]<w.gap*.5&&data[k+8]!==T.tube))
        const l=Math.min(...xs),r=Math.max(...xs),b=Math.min(...ys),h=Math.max(...ys)
        assert(l>0&&r<w.len&&b>=w.dy+(w.store?.339:-.001)&&h<=top-w.y+plan.core.rise+.001)
        for(let j=1;j<w.levels;j++){
          if(h<j*w.dy+.81||b>j*w.dy+2.51)continue
          for(let k=0;k<cols;k++){
            const x=(k+.5)*plan.step
            assert(r<x-.84||l>x+.84)
          }
        }
      }
    }
  }
})

test('the three silhouettes keep every core corner above the neighbouring roof across mesh passes',()=>{
  const silhouettes=new Set()
  for(const block of [0,512,1024]){
    for(const end of [false,true]){
      const w=end?{...wall,index:1,front:false,store:false,gap:.14}:wall
      const plan=estatePlan({...a,block},w,fabric,end?5:0)
      assert(plan.core)
      const tile={base:new Batch(),near:new Batch()},top=w.y+w.levels*w.dy
      castCore(w,plan,w.y,top,null,null,tile)
      const {data}=tile.base.bake(),street=new Set(),key=(x,y,z)=>[x,y,z].map(Math.fround).join()
      for(let i=0;i<data.length;i+=STRIDE)street.add(key(data[i],data[i+1],data[i+2]))
      const points=[],phases=[]
      const quad=(l,r,b,h,c,kind,grid)=>{
        if(grid)phases.push([grid.start,grid.end])
        if(end)assert(b>=w.y+5*w.dy)
        for(const [x,z] of [l,r])for(const y of [b,h])points.push(key(x,y,z))
      }
      castCore(w,plan,w.y,top,quad)
      assert(points.length&&points.every(v=>street.has(v)))
      if(!end)silhouettes.add(JSON.stringify(points))
      else{
        assert(points.length<=24)
        assert.equal(phases.length,plan.core.series===2?2:1)
        assert.ok(Math.abs(phases[0][0]-5)<1e-7)
        assert.ok(Math.abs(phases.at(-1)[1]-w.levels)<1e-7)
        if(phases.length===2)assert.equal(phases[0][1],phases[1][0])
      }
    }
  }
  assert.equal(silhouettes.size,3)
})
