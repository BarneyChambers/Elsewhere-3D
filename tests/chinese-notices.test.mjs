import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Batch,STRIDE,T} from '../src/mesh.js'
import {add,dot,normal,sub} from '../src/geo.js'
import {chineseHouseSigns,printedSheet} from '../src/chinese-notices.js'
import {chineseDisplay} from '../src/chinese-streets.js'

const center=[-17656043.07474836,10329031.085320545],u=[-.9780950473381951,-.20815878163674473]
const mid=4.443156363335035,y=148.2192807899752
const wall={len:mid*2,holes:[{x:mid-2.962,w:1.547},{x:mid,w:1.42,door:true},{x:mid+2.962,w:1.472}]}
const posts=[-1,1].map(s=>[mid+1.481*s-.087,mid+1.481*s+.087])
function frontage(flip){
  const tile={base:new Batch(center),near:new Batch(center),letters:[],label(...args){this.letters.push(args)}}
  const q=(x,z)=>add(add(center,u,x-mid),normal(u),z*flip)
  return {tile,frame:{q,u,flip,y}}
}

function paper(data,origin=center){
  const result=[]
  for(let i=0;i<data.length;i+=STRIDE){
    if(data[i+8]!==T.paper)continue
    const p=[origin[0]+data[i],origin[1]+data[i+2]],a=sub(p,center)
    result.push({x:dot(a,u),z:dot(a,normal(u)),h:data[i+1]-y,v:data[i+7]})
  }
  return result
}

test('evacuation orders and the existing number fit opposite piers on both windings',()=>{
  for(const side of [-1,1]){
    const {tile,frame}=frontage(side)
    chineseHouseSigns(tile,frame,wall,posts,mid,'41',true)
    assert.deepEqual(tile.letters.map(a=>a[5]),['疏散通知','按信号撤离','应急广播 88.4 FM','41'])
    for(const [p,,h,w,,text,,face] of tile.letters){
      assert.equal(face,side)
      const offset=dot(sub(p,center),u)*(text==='41'?1:-1)
      assert.ok(offset-w/2>.98&&offset+w/2<1.375)
      assert.ok(h>y+1.064,'lettering overlaps the utility meter')
    }
    const stock=paper(tile.base.bake().data)
    assert.equal(stock.length,4)
    assert.ok(stock.every(p=>p.v>=.1799&&p.v<=.6431&&p.z*side>.124))
  }
})

test('a pier lost to glazing or a notice case sends the number above the door and leaves glass clear',()=>{
  const {tile,frame}=frontage(1)
  chineseHouseSigns(tile,frame,wall,[[0,mid-.91],[mid+.91,wall.len]],mid,'012',true)
  assert.equal(tile.letters.length,1)
  const [p,,h,,,text]=tile.letters[0]
  assert.equal(text,'012')
  assert.ok(h>=y+2.37&&Math.abs(dot(sub(p,center),u))<.001)
  assert.equal(paper(tile.base.bake().data).length,0)
})

test('public cases differentiate their cards and keep seal ink off radio instructions',()=>{
  for(let i=0;i<4;i++){
    const {tile,frame}=frontage(-1)
    printedSheet(tile,frame,mid,.23,y+.87,.321,.623,i)
    assert.ok(paper(tile.base.bake().data).every(p=>p.v>=.1799&&p.v<=.6431))
    const data=tile.near.bake().data
    const seal=data.some((value,j)=>j%STRIDE===8&&value===T.screen)
    assert.equal(seal,!tile.letters.some(a=>a[5].includes('88.4')))
  }
  for(const seed of [4,5,6,7]){
    const {tile,frame}=frontage(1)
    const w={...frame,open:true,front:true,store:true,len:mid*2,mid,dw:1.42}
    const ok=chineseDisplay(tile,{chinese:'avenue',pattern:{},ink:0x334748,seed},w,[wall.holes[1]])
    assert.ok(ok)
    const titles=tile.letters.map(a=>a[5]).filter(t=>['居民须知','疏散通知','应急广播','安全提示'].includes(t))
    assert.equal(titles.length,4)
    assert.equal(new Set(titles).size,4)
  }
})

test('a real lilong frontage keeps its evacuation sheet between the meter, post and door surround',()=>{
  const d=new Land(new World('Halcyon')).generate(-137938,80695,0,'explore')
  const stock=paper(d.base.data,d.origin).filter(p=>Math.abs(p.x)<2.3&&Math.abs(p.z)<.4)
  assert.equal(stock.length,4)
  assert.ok(stock.every(p=>p.x>-1.36&&p.x<-.99&&p.h>1.064&&p.z<-.12))
  for(const text of ['疏散通知','按信号撤离','应急广播 88.4 FM','41'])assert.ok(d.labels.some(l=>l.text===text))
})
