import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {site} from '../Elsewhere/src/network.js'
import {architecture,massing} from '../src/regions.js'
import {officeCrown,towerSkyline} from '../src/commercial-towers.js'
import {cityRoof,distantRoof,raisedRoof} from '../src/city-roofs.js'
import {boulevardRibs} from '../src/arabian-towers.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {centerBox,centroid,dot,normal,polygon,unit} from '../src/geo.js'

const p=[-12171218,3330994],base=327.5
const palette=[{port:true,hot:true},{port:true},{hot:true},{arid:true},{humid:true},{frozen:true},{}]
const tower=(variant,seed,city)=>({variant,seed,city,block:1559,quarter:{region:'ar',district:'boulevard',form:'tower'}})
const key=(x,y,z)=>[x,y,z].map(Math.fround).join()

test('open crowns stay inside the working roof and retain each surveyed mast',()=>{
  const forms=new Set(),trims=new Set()
  const plan={u:unit([.49,.81]),span:28,depth:19}
  for(const levels of [23,30,31,32,33,34,39,47,56])for(let k=0;k<8;k++){
    const variant=k%4,a=tower(variant,(k<<17)+(k<<12),palette[k%palette.length])
    const {u,span,depth}=plan
    const accent=officeCrown(a,p,plan,levels)
    const {bands,sides,feature,form,finish,frame}=accent
    forms.add(form)
    trims.add(finish.trim)
    const reserve=2*Math.cos(Math.PI/sides)*Math.max(...bands.map(b=>b[1]+Math.abs(b[5]||0)))
    assert.equal(reserve,1.88)
    assert.equal(feature==='mast',variant===0||variant===3||variant===1&&levels>=30)
    const corners=[],indices=[]
    distantRoof(accent,base,p,(...v)=>corners.push(v)-1,indices)
    const tile={base:new Batch(p),near:new Batch(p)},wire={base:new BatchLayout(),near:new BatchLayout()}
    for(const t of [tile,wire])raisedRoof(t,accent,base)
    const skin=new Set()
    for(const batch of ['base','near']){
      assert.equal(tile[batch].n,wire[batch].n)
      assert.equal(tile[batch].indices.length,wire[batch].indices.length)
      const {data}=tile[batch].bake()
      assert(data.every(Number.isFinite))
      for(let j=0;j<data.length;j+=STRIDE){
        const point=[data[j],data[j+2]]
        assert(Math.abs(dot(point,u))<=span*.47+.001&&Math.abs(dot(point,normal(u)))<=depth*.47+.001)
        if(batch==='base')skin.add(key(data[j],data[j+1],data[j+2]))
      }
    }
    const mast=feature==='mast'?5:0,rings=bands.length*sides
    const strips=bands.filter(b=>b[2]===T.tube).length*sides*2
    assert.equal(corners.length>rings+strips+mast,!!frame)
    assert(corners.length<520&&indices.every(i=>i>=0&&i<corners.length))
    for(const [i,v] of corners.entries()){
      const [x,y,z]=v
      assert(Math.abs(dot([x,z],u))<span*.48&&Math.abs(dot([x,z],normal(u)))<depth*.48)
      assert(y>=base&&y<base+60)
      if(i<rings||i>=rings+strips&&i<corners.length-mast)assert(skin.has(key(x,y,z)),form)
    }
    const ratio=[1.164,(a.seed>>>12)%3||levels>=30?1.158:1.05,.653+.183*(1+Math.cos(Math.PI/8)),.993]
    const peak=((levels>=30?21:11)+variant*1.43)*ratio[variant]
    const beacon=mast?Math.min(24,peak*1.04):0
    assert(Math.abs(Math.max(...corners.map(q=>q[1]))-base-peak-beacon)<.001)
  }
  assert(forms.size>=5&&trims.size>=5)
})

test('service bands and vertical flutes clear low roofs and the full entrance storey',()=>{
  for(const levels of [24,30,31,32,33,34,39,47,56])for(let k=0;k<6;k++){
    const a=tower(k%4,k<<17,palette[k])
    const y=154.75,dy=3.27,len=26.2
    for(const clearAbove of [0,22.18,(levels-1)*dy-.81,levels*dy]){
      const w={q:(x,d=0)=>[x,d],levels,y,dy,len,cols:7,clearAbove}
      const detailed=new Set(),sky=[]
      for(const detail of [true,false]){
        boulevardRibs(a,w,(a,b,c,d)=>{
          for(const [x,h,z] of [a,b,c,d]){
            assert(h>=y+Math.max(clearAbove,5)&&h<=y+levels*dy+.001)
            assert(x>=-1.21&&x<=len+1.21&&z>=0&&z<=1.21)
            if(detail)detailed.add(key(x,h,z))
            else sky.push(key(x,h,z))
          }
        },detail)
      }
      assert.equal(sky.length===0,clearAbove===levels*dy)
      assert(sky.every(v=>detailed.has(v)))
    }
  }
})

test('the five tall office siblings in Jabal al-Aman carry distinct roofs across zooms',()=>{
  const world=new World('Salt-1XQQGTC',{cacheScale:.12}),town=site(world,0,382,-153)
  const box=centerBox(town.p,397),forms=new Set()
  let control
  for(const zoom of [14,16,19]){
    const seen=new Map()
    for(const f of world.query(box,zoom)){
      if(f.kind!=='area'||f.tags['elsewhere:district']!=='ar/boulevard/tower')continue
      const a=architecture(world,f),{levels}=massing(f)
      if(a.variant!==1||levels<30)continue
      const cap=cityRoof(f,centroid(f.p),a,levels).accent
      seen.set(f.id,[cap.form,cap.finish,cap.bands])
      forms.add(cap.form)
    }
    assert.equal(seen.size,5)
    if(control)assert.deepEqual(seen,control)
    control=seen
  }
  assert(forms.size>=4)
})

test('the bevel clears the eaves of a coplanar harbour shopfront',()=>{
  const f=polygon('tower',[[0,0],[24,0],[24,21],[0,21]],{building:'commercial'})
  const g=polygon('shop',[[-22,0],[-.18,0],[-.18,20],[-22,20]],{building:'commercial','building:levels':8})
  const a={...tower(1,10,{port:true}),ink:0x343439,roof:0x404a49}
  const edge=blocks=>{
    const points=[]
    towerSkyline(f,a,0,92.8,29,[0,0],(...v)=>points.push(v)-1,[],blocks)
    const ends=points.filter(([x,y,z])=>x<-.18&&z===0&&y>0)
    assert(ends.length)
    return Math.min(...ends.map(v=>v[1]))
  }
  assert(edge([f])<7)
  assert(edge([f,g])>massing(g).height+3)
})
