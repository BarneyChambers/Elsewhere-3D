import test from 'node:test'
import assert from 'node:assert/strict'
import {Batch,BatchLayout,STRIDE,T,cross3,minus} from '../src/mesh.js'
import {entryLight} from '../src/chinese-entry-lights.js'
import {gardenBays} from '../src/chinese-housing.js'

const q=(x,d=0)=>[x,d]
const wall={q,u:[1,0],index:0,mid:9,y:0,dy:3.18,dw:1.42,door:{},front:true,gap:2.15,levels:5}
function fit(type=2,form='row'){
  return {quarter:{region:'zh',district:'workUnits',form},seed:type<<13,variant:2,block:5435}
}

function sample(a,w,landing){
  const fresh=M=>({base:new M([0,0]),near:new M([0,0])})
  const tile=fresh(Batch),layout=fresh(BatchLayout)
  for(const target of [tile,layout])entryLight(target,a,w,2.385,.788,landing)
  const active=[],frame=[]
  let area=0
  for(const layer of ['base','near']){
    const {data,indices}=tile[layer].bake()
    assert.equal(data.length,layout[layer].n*STRIDE)
    assert.equal(indices.length,layout[layer].indices.length)
    for(let i=0;i<indices.length;i+=3){
      const [p,s,t]=Array.from(indices.slice(i,i+3),v=>data.slice(v*STRIDE,v*STRIDE+STRIDE))
      if(p[8]===T.tube){
        active.push(p,s,t)
        area+=Math.hypot(...cross3(minus(s,p),minus(t,p)))*.5
      }else frame.push(p,s,t)
    }
  }
  assert.ok(active.length)
  assert.ok(area<=(w.dw-.187)*.086+.0001)
  return {active,frame}
}

test('a single hexagonal lamp meets the beam on the side clear of the garage button',()=>{
  for(const offset of [-4.2,4.2]){
    const {active,frame}=sample(fit(),{...wall,bay:{offset}})
    for(const [x,y,d] of active){
      assert.ok((x-wall.mid)*Math.sign(offset)<-.94)
      assert.ok(y>2.37&&y<2.57&&d>.54&&d<.788)
    }
    assert.ok(frame.some(p=>p[1]>2.569))
    assert.ok(frame.some(p=>Math.abs(p[1]-2.515)<.0001))
    assert.ok(active.some(p=>Math.abs(p[1]-2.515)<.0001))
  }
})

test('the pierced landing has a protected diffuser on its actual centre or end pier',()=>{
  for(const type of [2,3])for(const cols of [5,8]){
    const a=fit(type,'walkup'),w={...wall,cols,len:cols*2.92}
    w.mid=w.len*.5
    const landing=gardenBays(a,w).unit.landing,{l,r}=landing
    const {active,frame}=sample(a,w,landing)
    const x=cols===8?w.mid:type===2?l+.067:r-.067
    const width=cols===8?.272:.134
    const depth=cols===8?.336:.353
    for(const p of [...active,...frame]){
      assert.ok(Math.abs(p[0]-x)<width*.5)
      assert.ok(p[1]>w.dy&&p[1]<w.dy+.81)
      assert.ok(p[2]>depth&&p[2]<depth+.019)
    }
  }
})

test('the concealed downlight survives on other addresses and pre-fitted doors',()=>{
  for(const [a,w] of [[fit(1),wall],[fit(),{...wall,door:{fittedPortal:true}}],[fit(),{...wall,door:{porch:{}}}]]){
    const {active,frame}=sample(a,w)
    assert.equal(frame.length,0)
    assert.equal(active.length,6)
    assert.ok(active.every(p=>Math.abs(p[1]-2.561)<.0001))
  }
})
