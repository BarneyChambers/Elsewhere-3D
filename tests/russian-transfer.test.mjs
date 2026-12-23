import assert from 'node:assert/strict'
import test from 'node:test'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {officeBays,officeWall,towerSkyline} from '../src/commercial-towers.js'
import {facadeSpace} from '../src/facade-space.js'
import {outsideWall} from '../src/neighbourhood-view.js'
import {exchangeRibs} from '../src/russian-tower-walls.js'
import {pressedPanels} from '../src/russian-transfer.js'

const a={quarter:{region:'ru',district:'exchange',form:'tower'},ink:0x283a4b,trim:0xeae7d7,
  roof:0x485d68,c:0x4f7091,seed:3571,glazed:true}
const levels=32,dy=3.2,y=104.75,height=levels*dy
const shape=(variant,framed)=>({...a,variant,pattern:{tier:((framed?0:2)+4-variant)%4}})

test('each crest carries a different opaque transfer through the lower visible storeys',()=>{
  const forms=new Set()
  for(const variant of [0,1,2,3])for(const framed of [false,true]){
    const style=shape(variant,framed),len=42,cols=officeBays(len)
    const set=transferRise=>{
      const faces=[]
      exchangeRibs(style,{q:(x,d)=>[x,d],levels,dy,y,len,cols,transferRise},
        (...args)=>faces.push(args),false)
      return faces
    }
    const all=set(0),bare=set(height)
    assert.deepEqual(all.filter(v=>v[5]===T.tube),bare.filter(v=>v[5]===T.tube))
    const beams=all.filter(v=>v[5]===T.precast)
    assert(beams.length>=4)
    const first=beams.filter(v=>v[0][1]<y+dy*5)
    assert(first.length&&first.some(v=>Math.abs(v[1][0]-v[0][0])>3.15))
    forms.add(JSON.stringify(first.map(v=>v.slice(0,4))))
    for(const [l,r,s,t] of beams){
      assert(l[1]===r[1]&&s[1]===t[1]&&s[1]-r[1]>.8)
      assert(l[0]<r[0]&&s[2]>r[2]&&t[2]>l[2])
      assert(Math.abs((s[2]-r[2])-(t[2]-l[2]))<1e-9)
    }
  }
  assert(forms.size>=4)
})

test('neighbouring front and rear projections only meet above the lower roof, at street and horizon',()=>{
  const lot=(id,l,r,b,h,levels)=>({id,kind:'area',p:[[l,h],[r,h],[r,b],[l,b]],box:[l,b,r,h],
    tags:{building:'commercial','building:levels':String(levels)}})
  const f=lot('office',0,28,-22,0,levels),style=shape(1,true)
  for(const gap of [.22,1.93,2.21]){
    const blocks=[f,lot('front',.2,27.8,gap,gap+8,12),lot('rear',.2,27.8,-30-gap,-22-gap,15)]
    const far=[],indices=[],key=(x,y,z)=>[x,y,z].map(Math.fround).join()
    towerSkyline(f,style,y,height,levels,[0,0],(...v)=>far.push(v)-1,indices,blocks)
    const farSet=new Set(far.map(v=>key(...v)))
    for(const index of [0,2]){
      const w=outsideWall(f,index,levels,blocks)
      Object.assign(w,{dy,y,top:y+height,front:index===0,cols:officeBays(w.len)})
      const rise=facadeSpace(f,w,blocks,2.39).rise
      assert(rise>25&&rise<height-20)
      const tile={blocks,base:new Batch(),near:new Batch()}
      officeWall(tile,f,style,w)
      const {data}=tile.base.bake()
      let count=0
      for(let i=0;i<data.length;i+=STRIDE)if(data[i+8]===T.precast){
        count++
        assert(data[i+1]>y+rise)
        assert(farSet.has(key(data[i],data[i+1],data[i+2])))
      }
      assert(count>=8)
    }
  }
})

test('pressed copper and aggregate panels fold into the former metal sheet above its lamp',()=>{
  for(const len of [9.681,27.776,37.84])for(const dir of [-1,1]){
    const w={len,cols:officeBays(len),q:(x,z)=>[x,z*dir]}
    const m=new Batch(),layout=new BatchLayout()
    for(const batch of [m,layout])pressedPanels(batch,w,2,6.236,6.761,.731,.267)
    const {data,indices}=m.bake()
    assert.equal(data.length/STRIDE,layout.n)
    assert.equal(indices.length,layout.indices.length)
    assert(data.every(Number.isFinite))
    let deep=false
    for(let i=0;i<data.length;i+=STRIDE){
      const z=data[i+2]*dir
      assert(data[i]>=0&&data[i]<len+.001&&z>.463&&z<.732)
      assert(data[i+1]>6.235&&data[i+1]<6.762)
      assert.notEqual(data[i+8],T.tube)
      deep||=z<.465
    }
    assert(deep)
  }
})
