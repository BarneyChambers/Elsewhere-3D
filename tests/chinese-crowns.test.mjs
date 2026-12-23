import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {site} from '../Elsewhere/src/network.js'
import {Batch,STRIDE} from '../src/mesh.js'
import {centerBox,dot,normal} from '../src/geo.js'
import {architecture,massing} from '../src/regions.js'
import {streetFeatures} from '../src/street-lots.js'
import {chineseCrown,financeFinish} from '../src/chinese-towers.js'
import {chineseFrames} from '../src/chinese-tower-frames.js'
import {distantRoof,raisedRoof} from '../src/city-roofs.js'

const p=[3725631.82,-4977878.49],u=[.8,.6],v=normal(u),base=104.5
const style=block=>({quarter:{region:'zh',district:'finance',form:'tower'},seed:867139,
  variant:0,c:0x447584,block})
const cases=[...[0,1,2,3,4].map(i=>[style(i<<20),32]),...[20,22,23,24,25,26].map(n=>[style(0),n])]
function render(a,levels,span=26,depth=21){
  const cap=chineseCrown(a,p,{u,span,depth},levels)
  const tile={base:new Batch(p),near:new Batch(p)},far=[],indices=[]
  raisedRoof(tile,cap,base)
  distantRoof(cap,base,p,(...v)=>far.push(v)-1,indices)
  return {cap,far,indices,roof:tile.base.bake(),detail:tile.near.bake()}
}

test('the principal tower and lower neighbours in each Gaowan block keep separate silhouettes at every zoom',()=>{
  const world=new World('Salt-1XQQGTC',{cacheScale:.11}),town=site(world,0,70,-93)
  let previous
  for(const zoom of [14,16,19]){
    const fs=streetFeatures(world,centerBox(town.p,382),zoom)
    const towers=fs.filter(f=>f.kind==='area'&&f.tags['elsewhere:district']==='zh/finance/tower')
    const forms=new Map(),blocks=new Map()
    for(const f of towers){
      const a=architecture(world,f),{levels}=massing(f)
      const {form}=financeFinish(a,levels)
      if(!blocks.has(a.block))blocks.set(a.block,new Set())
      assert(!blocks.get(a.block).has(form),f.id)
      blocks.get(a.block).add(form)
      forms.set(f.id,form)
    }
    assert.equal(forms.size,12)
    assert(new Set(forms.values()).size>=10)
    if(previous)assert.deepEqual(forms,previous)
    previous=forms
  }
})

test('all eleven tower types retain the exact roof exclusion and place their frames on the same corners near and far',()=>{
  const key=row=>row.slice(0,3).map(Math.fround).join()
  const original=Math.cos(Math.PI/4),profiles=new Set()
  for(const [a,n] of cases)for(const [w,d] of [[14.8,14.4],[43,24]]){
    const {cap,far,indices,roof,detail}=render(a,n,w,d)
    const r=Math.max(...cap.bands.map(b=>b[1]+Math.abs(b[5]||0)))
    assert.equal(r*Math.cos(Math.PI/cap.sides),original*(.94/original))
    profiles.add(financeFinish(a,n).form)
    const corners=new Set()
    for(const batch of [roof,detail]){
      const {data}=batch
      assert(data.every(Number.isFinite))
      for(let i=0;i<data.length;i+=STRIDE){
        const pt=[data[i],data[i+2]]
        assert(Math.abs(dot(pt,u))<w*.5&&Math.abs(dot(pt,v))<d*.5)
        if(batch===roof)corners.add(key(data.slice(i,i+3)))
      }
    }
    assert(indices.every(k=>k>=0&&k<far.length))
    assert(indices.length/3<750)
    for(const row of far){
      const [x,h,z]=row
      assert(h>=base&&h<base+60)
      assert(Math.abs(dot([x,z],u))<w*.5&&Math.abs(dot([x,z],v))<d*.5)
      // The existing bridge gate has a deliberately wider halo on the horizon.
      if(cap.structure)assert(corners.has(key(row)))
    }
  }
  assert.equal(profiles.size,11)
})

function blocked({far,indices},level,radius){
  for(let i=0;i<indices.length;i+=3){
    const points=indices.slice(i,i+3).map(k=>far[k]),section=[]
    for(const [k,a] of points.entries()){
      const b=points[(k+1)%3]
      if((a[1]<level)===(b[1]<level))continue
      const t=(level-a[1])/(b[1]-a[1])
      section.push(dot([a[0]+t*(b[0]-a[0]),a[2]+t*(b[2]-a[2])],u))
    }
    if(Math.min(...section)<radius&&Math.max(...section)>-radius)return true
  }
  return false
}

test('the moon gate is open through the hall and the paired shafts meet only at the bridge',()=>{
  const moon=render(style(4<<20),32),pair=render(style(2<<20),32)
  const plinth=base+moon.cap.bands.at(-1)[0]
  const middle=(plinth+Math.max(...moon.far.map(v=>v[1])))*.5
  for(let i=-3;i<=3;i++)assert(!blocked(moon,middle+i,3))
  assert(blocked(moon,plinth+1,1))
  assert(!blocked(pair,plinth+5,1.95))
  assert(blocked(pair,plinth+9,1.95))
  assert(!blocked(pair,plinth+15,1.95))
})

test('folding ribs remain on the narrow mullions and ceiling slabs with reduced highway clearance',()=>{
  for(const [a,levels] of cases){
    const cols=7,len=26.4,dy=3.19,width=len/cols,limit=1.18
    const wall={q:(x,d)=>[x,d],levels,cols,len,y:0,dy,limit,clearAbove:6.1}
    let panels=0
    chineseFrames(a,wall,(a,b,c,d)=>{
      panels++
      const points=[a,b,c,d]
      assert(points.every(([,y,z])=>y>6.1&&z>0&&z<=limit))
      const x=points.map(p=>p[0]),y=points.map(p=>p[1])
      for(let i=0;i<levels;i++){
        if(Math.max(...y)<=i*dy+.5||Math.min(...y)>=(i+1)*dy-.44)continue
        for(let k=0;k<cols;k++)assert(Math.max(...x)<=k*width+.16||Math.min(...x)>=(k+1)*width-.16)
      }
    },true)
    assert(panels)
  }
})
