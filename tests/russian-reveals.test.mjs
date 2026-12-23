import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {fabricFor} from '../Elsewhere/src/fabric.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {centerBox,centroid} from '../src/geo.js'
import {architecture,massing} from '../src/regions.js'
import {streetFeatures} from '../src/street-lots.js'
import {districtOutline,outsideWall} from '../src/neighbourhood-view.js'
import {estatePlan,exposedFloor} from '../src/russian-panels.js'
import {estateWall} from '../src/russian-estates.js'
import {insulatedBay} from '../src/russian-reveals.js'
import {windowStyles} from '../src/horizon-windows.js'

const finish={quarter:{region:'ru',district:'estate',form:'slab'},seed:99,block:737,
  c:0xcac1b1,trim:0xe8e4d9,tex:T.precast}
const concrete={year:1985,structure:'concrete',balcony:'cantilever',wear:.25}
const face={index:1,q:(x,z=0)=>[x,z],u:[1,0],out:[0,1],cols:6,len:16.2,levels:9,dy:3.2,gap:2.15,y:0,top:28.8}

test('splayed cheeks stay on the pier between neighbouring windows and keep a joint between castings',()=>{
  for(const form of ['point','slab','walkup'])for(let cols=2;cols<=18;cols++)for(const index of [0,1,2]){
    const a={...finish,quarter:{...finish.quarter,form}}
    const w={...face,cols,len:2.7*cols,index,front:index===0}
    const plan=estatePlan(a,w,concrete)
    const bays=plan.stacks.concat(plan.stair||[],plan.reveal||[]).sort((a,b)=>a.left-b.left)
    let end=0
    for(const b of bays){
      if(!b.cheeks)continue
      const {left,right}=b.cheeks
      assert(left>end&&left<b.left&&right>b.right&&right<w.len)
      for(let k=0;k<cols;k++){
        const x=(k+.5)*plan.step
        assert(x+.84<left||x-.84>b.left)
        assert(x+.84<b.right||x-.84>right)
      }
      if(b.drop)assert(!w.front&&w.dy-b.drop-.12>2.51)
      end=right
    }
  }
  assert(!estatePlan(finish,{...face,gap:.6},concrete).reveal)
  assert(!estatePlan(finish,{...face,gap:.6},concrete,8).reveal)
  const old={...finish,quarter:{...finish.quarter,form:'walkup'}}
  assert(!estatePlan(old,face,{...concrete,year:1957}).reveal)
  assert(!estatePlan(old,face,{...concrete,structure:'masonry'}).reveal)
})

test('ceramic lining above a lower roof leaves every pane and the street level clear',()=>{
  for(const cols of [3,4,5,6])for(const step of [2.7,3.1,3.44])for(const exposed of [0,6]){
    const w={...face,len:cols*step,cols,gap:exposed?.06:2.15}
    const plan=estatePlan(finish,w,concrete,exposed)
    assert.equal(plan.reveal.span,cols%2?1:2)
    const m=new Batch(),layout=new BatchLayout()
    for(const b of [m,layout])insulatedBay(b,w,plan)
    const {data,indices}=m.bake()
    assert.equal(layout.n,data.length/STRIDE)
    assert.equal(layout.indices.length,indices.length)
    for(let i=0;i<indices.length;i+=3){
      const offsets=indices.slice(i,i+3).map(k=>k*STRIDE)
      const xs=Array.from(offsets,k=>data[k]),ys=Array.from(offsets,k=>data[k+1])
      assert(Math.min(...ys)>=plan.start*w.dy-.001&&Math.max(...ys)<=w.top+.001)
      assert(offsets.every(k=>data[k+2]>=0&&data[k+2]<.49*2.15&&data[k+8]!==T.tube))
      for(let j=plan.start;j<w.levels;j++){
        if(Math.max(...ys)<=j*w.dy+.81||Math.min(...ys)>=j*w.dy+2.51)continue
        for(let k=0;k<cols;k++){
          const x=(k+.5)*step
          assert(Math.max(...xs)<x-.84||Math.min(...xs)>x+.84)
        }
      }
    }
  }
})

test('Малинка keeps the stepped end bays and flared shoulders across both horizon zooms',()=>{
  const world=new World('Salt-1XQQGTC')
  const box=centerBox([3967974,-1349285],163),id='p0/74/-25/b1g6twrv~baababab/lot0-2'
  const fs=streetFeatures(world,box),f=fs.find(g=>g.id===id),origin=centroid(f.p),a=architecture(world,f)
  const {levels,height,dy}=massing(f),base=98.234
  const tile={base:new Batch(origin),near:new Batch(origin),blocks:fs}
  const peaks=[]
  for(let i=0;i<f.p.length;i++){
    const w={...outsideWall(f,i,levels,fs),dy,y:base,top:base+height,front:i===0,store:false,
      fabric:fabricFor(f.tags),windows:[],dw:1.42}
    w.mid=w.len*.5
    const plan=estatePlan(a,w,w.fabric,exposedFloor(f,w,fs))
    if(plan.reveal)peaks.push(plan.start)
    estateWall(tile,f,a,w)
  }
  assert.deepEqual(peaks,[1,7])
  const {data}=tile.base.bake(),key=(x,y,z)=>[x,y,z].map(Math.fround).join(),street=new Set()
  for(let i=0;i<data.length;i+=STRIDE)street.add(key(data[i],data[i+1],data[i+2]))
  let before
  for(const zoom of [19,16,14]){
    const far=streetFeatures(world,box,zoom),lot=far.find(g=>g.id===id),vertices=[],indices=[]
    districtOutline(lot,architecture(world,lot),base,height,levels,origin,(...p)=>vertices.push(p)-1,indices,far)
    const ends=vertices.filter(p=>p[4]===6&&Math.floor(-(p[5]>>24)/8)===windowStyles.panel)
    assert.equal(ends.length,8)
    for(const p of ends)assert(street.has(key(...p)))
    if(before)assert.deepEqual([vertices,indices],before)
    before=[vertices,indices]
  }
})
