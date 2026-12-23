import test from 'node:test'
import assert from 'node:assert/strict'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {stoneGate} from '../src/chinese-lane-portals.js'
import {sweptEave} from '../src/chinese-roofs.js'
import {laneCanopy} from '../src/chinese-eaves.js'

const q=(x,z=0)=>[x,z],u=[1,0],len=9.18,mid=len*.5
const wall={front:true,open:true,facing:1,u,q,flip:1,len,mid,dw:1.42,y:0,levels:1,
  dy:3.42,top:3.42,pitched:true,gap:2.15,door:{fittedPortal:true}}
const style=entrance=>({lane:'shikumen',seed:96,variant:1,trim:0xd4caaf,ink:0x433123,
  roof:0x414342,pattern:{entrance,crown:7}})
const tile=C=>({base:new C(),near:new C()})
function inspect(batch,fn){
  const {data,indices}=batch.bake()
  const at=i=>Array.from(data.subarray(i*STRIDE,i*STRIDE+3))
  for(let i=0;i<indices.length;i+=3){
    const [a,b,c]=[0,1,2].map(k=>at(indices[i+k]))
    const [x,y,z]=b.map((v,k)=>v-a[k]),[u,v,w]=c.map((n,k)=>n-a[k])
    assert.ok(Math.hypot(y*w-z*v,z*u-x*w,x*v-y*u)>.00001,'collapsed coping or jamb face')
  }
  for(let i=0;i<batch.n;i++)fn(...at(i),data[STRIDE*i+8])
}

test('stone heads have solid returns and preserve both couplets, address, door and the adjacent shutter control',()=>{
  const shapes=new Set()
  for(let k=0;k<4;k++)for(const sign of [-1,1]){
    const a=style(k),w={...wall,flip:sign,bay:{offset:sign*3.291,w:3.26},door:{}}
    const t=tile(Batch),layout=tile(BatchLayout),labels=[]
    t.label=(...args)=>labels.push(args)
    stoneGate(t,a,w)
    stoneGate(layout,a,w)
    shapes.add(t.base.n)
    assert.deepEqual(labels.map(l=>l[5]).sort(),['春到幸福家','福临吉祥地'].sort())
    for(const band of ['base','near']){
      assert.equal(t[band].n,layout[band].n)
      inspect(t[band],(x,h,z)=>{
        assert.ok(Math.abs(x-mid)>w.dw*.5||h>2.37)
        if(Math.abs(x-mid)<.215&&h<2.542)assert.ok(z<.28)
        if(h>1.54&&h<1.87)assert.ok(Math.abs(x-mid-1.185)>.26)
        assert.ok(Math.abs(x-mid-w.bay.offset)>w.bay.w*.5+.415)
        assert.ok(z>0&&z<.471&&h<w.top-.303)
      })
    }
  }
  assert.ok(shapes.size>=3)
})

test('single-storey knee braces land beside the portal on even and odd rafter counts',()=>{
  for(const len of [5.84,8.88,10.53,14.093])for(const k of [0,1,2,3]){
    const w={...wall,len,mid:len*.5},a=style(k),g=tile(Batch)
    const stonePortal=stoneGate(g,a,w),t=tile(Batch)
    const {depth,lift}=laneCanopy(a,w)
    sweptEave(t,{...w,stonePortal,flare:0},w.mid,w.len,w.top-.029,depth,lift,a.roof,a.ink)
    const sides=new Set()
    inspect(t.near,(x,h,z,m)=>{
      if(m!==T.wood)return
      const dx=x-w.mid
      assert.ok(Math.abs(dx)>stonePortal.half+.061)
      if(Math.abs(dx)<stonePortal.half+.23)sides.add(Math.sign(dx))
    })
    assert.equal(sides.size,2)
    inspect(g.base,(_,h,z)=>{
      const t=z/depth
      const soffit=t<.47?-.121-(depth*.171+.007)*t/.47:-depth*(.171+.095*(t-.47)/.53)-.128
      assert.ok(h<w.top-.029+soffit-.012)
    })
  }
})
