import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {fabricFor} from '../Elsewhere/src/fabric.js'
import {centerBox,centroid} from '../src/geo.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {architecture,massing} from '../src/regions.js'
import {streetFeatures} from '../src/street-lots.js'
import {officeBays,officeWall} from '../src/commercial-towers.js'
import {districtOutline,housingStyle,outsideWall} from '../src/neighbourhood-view.js'
import {windowStyles} from '../src/horizon-windows.js'
import {exchangeFinish} from '../src/russian-exchange.js'
import {officeAxis,officePortal} from '../src/russian-office-bays.js'
import {stoneOffice} from '../src/russian-offices.js'

const office={quarter:{region:'ru',district:'exchange',form:'office'},variant:3,tex:T.ashlar,
  seed:624,block:352,c:0xb3b2b1,trim:0xebe0da,ink:0x324153}
const glass={...office,glazed:true,tex:T.curtain}
const wall={index:0,q:(x,d)=>[x,d],cols:10,len:27,levels:7,y:0,dy:3.2,top:22.4,gap:2.15}

test('stone exchange walls use their actual bays without reclassifying glass, halls or concrete',()=>{
  assert.equal(housingStyle(office),windowStyles.stone)
  assert.equal(housingStyle(glass),undefined)
  assert.equal(housingStyle({...office,tex:T.precast}),undefined)
  assert.equal(housingStyle(office,{}),undefined)
  const historic=exchangeFinish(office,{year:1981}),current=exchangeFinish(office,{year:2003})
  assert.equal(officeAxis(office,wall,historic).first,3)
  assert.equal(officeAxis(office,wall,current).first,6)
  assert.equal(officeAxis({...office,seed:625},wall,current).first,1)
  for(const change of [{gap:1.39},{index:1},{cols:3},{levels:3}]){
    for(const a of [office,glass])assert.equal(officeAxis(a,{...wall,...change},current),undefined)
  }
})

test('the ministry frame and pressed panels stay within real piers, lintels and opposing clearances',()=>{
  for(const a of [office,glass])for(const year of [1982,2013])for(const levels of [4,7,10])for(const cols of [4,5,9,10,15]){
    const len=cols*(a.glazed?3.52:2.7),dy=3.19,gap=a.glazed?1.517:1.837
    const w={...wall,levels,len,cols,dy,top:levels*dy,gap}
    const t=exchangeFinish(a,{year}),axis=officeAxis(a,w,t)
    assert(axis&&axis.first>=1&&axis.last<=cols-1)
    const m=new Batch(),layout=new BatchLayout()
    for(const batch of [m,layout])officePortal(a,w,t,axis,(...args)=>batch.quad(...args),batch)
    const {data,indices}=m.bake()
    assert.equal(layout.n,data.length/STRIDE)
    assert.equal(layout.indices.length,indices.length)
    for(let i=0;i<indices.length;i+=3){
      const offsets=[0,1,2].map(k=>indices[i+k]*STRIDE)
      const xs=offsets.map(k=>data[k]),ys=offsets.map(k=>data[k+1])
      assert(offsets.every(k=>data[k+2]>0&&data[k+2]<gap*.48&&data[k+8]!==T.tube))
      assert(Math.min(...ys)>dy+.413&&Math.max(...ys)<w.top+.151)
      const l=Math.min(...xs),r=Math.max(...xs),b=Math.min(...ys),h=Math.max(...ys)
      for(let j=1;j<levels;j++){
        if(h<j*dy+(a.glazed?.5:.81)||b>j*dy+(a.glazed?dy-.44:2.51))continue
        for(let k=0;k<cols;k++){
          const x=(k+.5)*len/cols,half=a.glazed?(len/cols-.32)*.5:.84
          assert(r<x-half||l>x+half)
        }
      }
    }
  }
})

test('historic, rebuilt and glazed office fronts in Малинка retain every projected corner',()=>{
  const world=new World('Salt-1XQQGTC'),box=centerBox([3968000,-1349376],239)
  const fs=streetFeatures(world,box),far=streetFeatures(world,box,14)
  for(const [n,early,glazed] of [[4,true,false],[1,false,false],[3,false,true]]){
    const id='p0/74/-25/b1g6twrv~baababba/lot0-'+n
    const f=fs.find(g=>g.id===id),p=centroid(f.p),a=architecture(world,f,p),y=54.1
    const {levels,height,dy}=massing(f),fabric=fabricFor(f.tags)
    assert.equal(exchangeFinish(a,fabric).early,early)
    assert.equal(!!a.glazed,glazed)
    const w=outsideWall(f,0,levels,fs)
    Object.assign(w,{front:true,mid:w.len*.5,dw:1.42,y,dy,top:y+height,fabric,windows:[]})
    const tile={base:new Batch(p),near:new Batch(p),blocks:fs}
    if(a.glazed){
      w.cols=officeBays(w.len)
      officeWall(tile,f,a,w)
    }else stoneOffice(tile,f,a,w)
    const {data}=tile.base.bake(),key=(x,h,z)=>[x,h,z].map(Math.fround).join(),street=new Set()
    for(let k=0;k<data.length;k+=STRIDE)street.add(key(data[k],data[k+1],data[k+2]))
    const lot=far.find(g=>g.id===id),vertices=[],indices=[]
    districtOutline(lot,architecture(world,lot),y,height,levels,p,(...args)=>vertices.push(key(...args))-1,indices,far)
    assert.equal(vertices.length,glazed?32:28)
    assert(vertices.every(v=>street.has(v)))
    assert(indices.every(i=>vertices[i]!==undefined))
  }
})
