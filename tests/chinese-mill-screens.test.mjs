import test from 'node:test'
import assert from 'node:assert/strict'
import {add,basis,dir,dot,polygon,sub} from '../src/geo.js'
import {writeFabric} from '../Elsewhere/src/fabric.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {outsideWall} from '../src/facade-space.js'
import {roofPlan} from '../src/roofline.js'
import {millFrame} from '../src/chinese-mill-eaves.js'
import {millOutline} from '../src/chinese-mill-ends.js'
import {millScreens,screenRun,exhaustSlot} from '../src/chinese-mill-screens.js'
import {worksBays} from '../src/works-bays.js'

const origin=[-19_994_217.298,12_787_654.7],q=basis(origin,dir(2.381))
const style={works:'zh',city:{lang:'zh'},quarter:{region:'zh',district:'mill',form:'works'},
  ink:0xb9342a,roof:0x3277b2,edge:0x235279,trim:0xe2dccc,tex:T.precast,seed:88,block:178}
function lot({cols=6,dx=4.3,depth=17,shape='flat',sign=1,levels=2,tex=T.precast,year=1954,dock}={}){
  const len=cols*dx
  const f=polygon('hall',[origin,q(len,0),q(len,depth*sign),q(0,depth*sign)],
    {building:'industrial','roof:shape':shape,'roof:material':'metal','building:levels':String(levels)})
  if(tex===T.brick)writeFabric(f.tags,{tradition:'chinese',wall:'brick',roof:shape,cover:'metal',type:'industrial',
    foundation:'raft',structure:'masonry',window:'louver',portal:'canopy',balcony:'none',
    ornament:'band',outlet:'vent',plan:'hall'},year,36,false,3.6)
  const roof=roofPlan(f),y=282.75,top=y+3.18*levels+.24
  const cuts=Array.from({length:cols},(_,k)=>({k,x:(k+.5)*dx,level:0,w:2.3,base:y+.81,h:.94}))
  const windows=cuts.filter(o=>dock?o.k<dock.first||o.k>=dock.last:Math.abs(o.x-len/2)>2.02)
  const glazing={levels:[windows.map(o=>({x:o.x,w:o.w,b:.81,h:o.h}))]}
  const w={...outsideWall(f,0,levels,[f]),cols,windows,glazing,y,top,mid:len/2,dw:1.42,
    title:'车间',number:46,front:!dock,dock,roof,fabric:{year}}
  const a={...style,tex}
  return {f,w,a,frame:millFrame(f,a,w)}
}
const tile=(w,Type=Batch)=>({base:new Type(origin),near:new Type(origin),h:()=>w.y})
function read(mesh,w){
  const {data,indices}=mesh.bake(),v=[]
  assert.ok(data.every(Number.isFinite))
  for(let i=0;i<data.length;i+=STRIDE){
    const p=[data[i],data[i+2]]
    assert.ok(Math.hypot(data[i+3],data[i+4],data[i+5])>.99)
    v.push({x:dot(p,w.u),z:dot(p,w.out),h:data[i+1],t:data[i+8]})
  }
  assert.ok(indices.every(i=>i>=0&&i<v.length))
  return v
}

test('grilles stand proud of existing piers but leave the real door, sign, upper glass and open roof clear',()=>{
  for(const sign of [-1,1])for(const cols of [5,6,7,8])for(const tex of [T.brick,T.precast,T.seam]){
    const {w,a,f,frame}=lot({cols,sign,tex})
    const t=tile(w),windows=tile(w),layout=tile(w,BatchLayout),original=structuredClone(w.glazing)
    const slot=exhaustSlot(w)
    assert.ok(slot&&slot.span>1.8&&slot.span<5.36)
    worksBays(windows,a,w,f)
    const panes=read(windows.base,w).filter(p=>p.t===T.frosted)
    assert.ok(panes.length>0)
    const glass=Math.min(...panes.map(p=>Math.abs(p.x-slot.x)))
    for(const target of [t,layout])millScreens(f,a,w,frame,target)
    assert.deepEqual(w.glazing,original)
    assert.ok(t.base.n+t.near.n<465)
    for(const role of ['base','near']){
      assert.equal(t[role].n,layout[role].n)
      assert.equal(t[role].indices.length,layout[role].indices.length)
      const points=read(t[role],w)
      if(role==='base'){
        const louvres=points.filter(p=>p.t===T.louver)
        assert.equal(louvres.length,4)
        assert.ok(louvres.every(p=>p.z>.225))
      }
      for(const p of points){
        assert.ok(![T.light,T.tube,T.frosted].includes(p.t))
        assert.ok(p.z>-.0001&&p.z<.495&&p.x>.85&&p.x<w.len-.85)
        if(p.h>w.top-.084){
          assert.ok(p.z>.045&&p.h<w.top+2.371)
        }else{
          assert.ok(p.h>w.y+4.57&&p.h<w.top-.79)
          assert.ok(Math.abs(p.x-slot.x)<glass-.062)
        }
      }
    }
  }
})

test('the exhaust follows the real loading shutter, and yields to specialist fascias and occupied bays',()=>{
  const {w}=lot({cols:8,dx:4.33,dock:{first:2,last:3}})
  const slot=exhaustSlot(w)
  assert.ok(slot&&Math.abs(slot.x-2.5*4.33)<.00001)
  assert.ok(slot.b>w.y+4.35)
  assert.equal(exhaustSlot({...w,dock:undefined}),undefined)
  const {w:front}=lot()
  for(const fields of [
    {store:true},{factory:'cannery'},{title:''},{number:''},{bay:{}},
    {windows:[]},{windows:[{level:1}]},{windows:[{retail:true}]},{top:front.y+3.42}
  ])assert.equal(exhaustSlot({...front,...fields}),undefined)
  assert.equal(exhaustSlot({...w,windows:[...w.windows,{x:slot.x,w:2.3}]}),undefined)
})

test('pierced shoulders avoid a low company emblem, roof gables and separate wing returns',()=>{
  for(const sign of [-1,1]){
    const {f,w,frame}=lot({sign,levels:1})
    const [l,r]=screenRun(f,w,frame)
    assert.ok(l[1]<w.mid-3.6&&r[0]>w.mid+3.6)
    assert.equal(screenRun(f,{...w,len:16},frame),undefined)
    assert.equal(screenRun(f,{...w,index:2},frame),undefined)
    assert.equal(screenRun(f,{...w,roof:{...w.roof,parts:[w.roof]}},frame),undefined)
    for(const shape of ['sawtooth','barrel','skillion','monitor']){
      const front=lot({shape,depth:38,sign})
      assert.equal(screenRun(front.f,front.w,front.frame),undefined)
    }
    const mono=lot({shape:'skillion',sign})
    assert.ok(screenRun(mono.f,mono.w,mono.frame))
    const roof={...mono.w.roof,ps:[...mono.w.roof.ps]}
    roof.ps[3]=mono.w.q(0)
    assert.equal(screenRun(mono.f,{...mono.w,roof},mono.frame),undefined)
  }
})

test('walkable and two skyline budgets retain the same open stepped crown on both wall windings',()=>{
  for(const levels of [1,2])for(const sign of [-1,1])for(const tex of [T.seam,T.brick,T.precast]){
    const {f,w,frame,a}=lot({levels,sign,tex}),t=tile(w)
    millScreens(f,a,w,frame,t)
    const near=read(t.base,w).filter(p=>p.h>w.top-.084)
    const peak=Math.max(...near.map(p=>p.h))
    let count=Infinity
    for(const range of [317,692,891]){
      const eye=add(origin,w.out,range),v=[],ix=[]
      millOutline(f,a,levels,w.roof,w.top,[f],eye,(dx,h,dz)=>{
        const p=add(sub(eye,origin),[dx,dz])
        return v.push({x:dot(p,w.u),z:dot(p,w.out),h})-1
      },ix,w.top-w.y)
      assert.ok(ix.every(i=>i>=0&&i<v.length))
      assert.ok(v.length<count&&v.length<324)
      count=v.length
      if(range>856){assert.equal(count,0);continue}
      assert.ok(Math.abs(Math.max(...v.map(p=>p.h))-peak)<.0001)
      const screen=v.filter(p=>p.x>.95&&p.x<w.len-.95&&p.h>w.top+.099)
      assert.ok(screen.length>=20)
      for(const p of screen)assert.ok(near.some(g=>Math.hypot(g.x-p.x,g.z-p.z,g.h-p.h)<.0001))
    }
  }
})

test('the cast screen keeps actual open diamonds across the street after near detail drops',()=>{
  for(const sign of [1,-1]){
    const {f,w,frame,a}=lot({sign}),t=tile(w)
    millScreens(f,a,w,frame,t)
    const v=read(t.base,w),close=(x,y)=>Math.abs(x-y)<.0001
    const screen=v.filter(p=>close(p.z,.292)&&p.h>w.top)
    const x0=Math.min(...screen.map(p=>p.x)),b=Math.min(...screen.map(p=>p.h))
    const h=Math.max(...screen.map(p=>p.h)),y=(b+h)*.5
    const tips=screen.filter(p=>close(p.h,h))
    const x=Math.min(...tips.map(p=>p.x))
    assert.ok(x>x0+.45&&x<x0+.82)
    for(const [s,r] of [[x0,y],[x,h],[x,b],[2*x-x0,y]]){
      assert.ok(screen.some(p=>close(p.x,s)&&close(p.h,r)))
      if(close(s,x)){
        // The top and bottom beams straddle the opening in plan.
        const rim=v.filter(p=>close(p.h,r)&&!close(p.z,.292))
        for(const side of [-1,1])for(const depth of [-1,1])
          assert.ok(rim.some(p=>side*(p.x-s)>0&&depth*(p.z-.292)>0))
      }else{
        // The left bearing is solid and the right divider is planar.
        const jamb=v.filter(p=>close(p.x,s)&&p.h>w.top)
        assert.ok(jamb.some(p=>p.h<r-.4)&&jamb.some(p=>p.h>r+.4))
      }
    }
    const area=(a,b)=>(a.x-x)*(b.h-y)-(a.h-y)*(b.x-x)
    const {indices}=t.base.bake()
    for(let i=0;i<indices.length;i+=3){
      const [p,q,r]=indices.slice(i,i+3)
      const sides=[area(v[p],v[q]),area(v[q],v[r]),area(v[r],v[p])]
      if(Math.abs(sides[0]+sides[1]+sides[2])<.0001)continue
      assert.ok(Math.min(...sides)<0&&Math.max(...sides)>0,'blocked diamond')
    }
  }
})
