import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {Batch,BatchLayout,STRIDE,T} from '../src/mesh.js'
import {add,basis,dir,dist,dot,lerp,polygon,sub} from '../src/geo.js'
import {roofPlan} from '../src/roofline.js'
import {outsideWall} from '../src/facade-space.js'
import {millFrame,millEaves} from '../src/chinese-mill-eaves.js'
import {millEnd,millOutline} from '../src/chinese-mill-ends.js'
import {worksGable} from '../src/works-bays.js'

const origin=[-14_991_429.131,5_905_614.82],axis=dir(.631),q=basis(origin,axis)
const style={works:'zh',city:{lang:'zh'},quarter:{region:'zh',district:'mill',form:'works'},
  ink:0xb9342a,roof:0x3277b2,edge:0x235279,trim:0xe2dccc,tex:T.precast,seed:88,block:178}
const tile=(Type=Batch)=>({base:new Type(origin),near:new Type(origin),paths:[]})
function lot(sign=1,levels=2,len=28,shape='sawtooth'){
  const f=polygon('hall',[origin,q(len,0),q(len,sign*25),q(0,sign*25)],{
    building:'industrial','building:levels':String(levels),'roof:shape':shape,'roof:material':'metal'})
  const roof=roofPlan(f),height=levels*3.18+.24,y=294.12
  const wall=index=>({...outsideWall(f,index,levels,[f]),front:index===0,y,top:y+height,roof,fabric:{year:1942}})
  return {f,roof,wall,w:wall(0),height}
}
function mesh(m,w){
  const {data,indices}=m.bake(),points=[],faces=[]
  assert.ok(data.every(Number.isFinite))
  assert.ok(indices.every(v=>v>=0&&v<data.length/STRIDE))
  for(let i=0;i<data.length;i+=STRIDE){
    const a=[data[i],data[i+2]]
    assert.ok(Math.hypot(data[i+3],data[i+4],data[i+5])>.99,'collapsed web')
    points.push({x:dot(a,w.u),z:dot(a,w.out),h:data[i+1],t:data[i+8]})
  }
  for(let i=0;i<indices.length;i+=3)faces.push([points[indices[i]],points[indices[i+1]],points[indices[i+2]]])
  return {points,faces}
}

test('corner facings remain on solid jambs and the truss clears all clerestories in either winding',()=>{
  for(const sign of [1,-1])for(const levels of [1,2])for(const tex of [T.brick,T.precast,T.seam]){
    for(const len of [9.05,22.55,37.16,51.48])for(const gap of [1.38,2.15]){
      const {f,w}=lot(sign,levels,len),a={...style,tex},t=tile(),layout=tile(BatchLayout)
      w.gap=gap
      const count=Math.floor(len/4.5),dx=len/count
      w.windows=Array.from({length:count},(_,k)=>({x:(k+.5)*dx,w:2.3,base:w.y+.81,h:.94}))
      const original=structuredClone(w.windows)
      millEaves(f,a,w,t)
      millEaves(f,a,w,layout)
      assert.deepEqual(w.windows,original)
      for(const key of ['base','near']){
        assert.equal(t[key].n,layout[key].n)
        assert.equal(t[key].indices.length,layout[key].indices.length)
        assert.ok(t[key].n>0&&t[key].n<350)
        const {points,faces}=mesh(t[key],w)
        for(const p of points){
          assert.ok(p.x>0&&p.x<len&&p.z>0&&p.z<gap*.48)
          if(p.h<w.y+2.65)assert.ok(p.z<.23&&Math.min(p.x,len-p.x)<.59)
          if(p.h>w.top)assert.ok(p.z>.024,'roof access')
        }
        for(const face of faces){
          if(face.every(p=>p.x<.65)||face.every(p=>p.x>len-.65))continue
          assert.ok(face.every(p=>p.h>w.top-(levels===2?.747:.253)),'opening')
        }
      }
    }
  }
})

function contact(p,[a,b,c]){
  const area=(a,b,c)=>(b.x-a.x)*(c.z-a.z)-(b.z-a.z)*(c.x-a.x)
  const d=area(a,b,c)
  if(Math.abs(d)<.00001)return false
  const u=area(p,b,c)/d,v=area(a,p,c)/d,w=1-u-v
  return Math.min(u,v,w)>-.00002&&Math.abs(p.h-a.h*u-b.h*v-c.h*w)<.0001
}

test('every steel diagonal and bearing lands on the folded sheet over its own bay',()=>{
  for(const sign of [-1,1])for(const len of [12.27,27.07,54.79])for(const tex of [T.brick,T.precast,T.seam]){
    const {w,f}=lot(sign,2,len),a={...style,tex},t=tile(),{d}=millFrame(f,a,w)
    millEaves(f,a,w,t)
    const {points,faces}=mesh(t.base,w),near=mesh(t.near,w).points
    const seats=(v,delta)=>v.filter(p=>Math.abs(p.z-d+delta)<.00001&&p.h>w.top-.59)
    const tips=seats(near,.081).filter((_,i)=>i%2===1)
    const knees=seats(points,.051)
    assert.equal(knees.length,2*(Math.floor(len/4.5)+1))
    assert.equal(tips.length,3*Math.floor(len/4.5))
    for(const p of [...knees,...tips]){
      assert.ok(faces.some(f=>contact(p,f)),'weld clear of soffit')
    }
  }
})

test('an occupied drive, rising verge, service shutter or tight return vetoes a projecting frame',()=>{
  const {f,w,wall}=lot(1,1)
  const path={id:'street',p:[w.q(-2,2.43),w.q(w.len+1,-.22)],tags:{highway:'service'}}
  for(const [face,host] of [
    [wall(1)],[{...w,store:true}],[{...w,gap:1.36}],[{...w,bay:{offset:1.33,w:2.9},mid:.6}],
    [{...w,holes:[{x:2.15,w:3.46}]}],[{...w,dock:{first:0,last:1}}],
    [w,{h:p=>w.y+(dot(sub(p,origin),axis)>w.len*.81?1.04:0)}],[w,{paths:[path]}]
  ]){
    const t={...tile(BatchLayout),...host}
    millEaves(f,style,face,t)
    assert.equal(t.base.n+t.near.n,0)
  }
  for(const host of [{port:true},{highwayStop:true},{campus:'school'},{wing:true}]){
    const t=tile()
    millEnd(t,{...f,...host},style,w)
    assert.equal(t.base.n+t.near.n,0)
  }
})

test('the same pier caps and rain edges survive skyline rebasing at workshop and freight entrances',()=>{
  for(const sign of [-1,1])for(const shape of ['flat','skillion','sawtooth','barrel','monitor']){
    const {f,roof,w,wall,height}=lot(sign,2,33,shape),t=tile()
    for(let i=0;i<4;i++){
      worksGable(t,style,wall(i))
      millEnd(t,f,style,wall(i))
    }
    const near=mesh(t.base,w).points
    for(const range of [304,662,892]){
      const eye=add(origin,w.out,range),v=[],ix=[]
      millOutline(f,style,2,roof,w.top,[f],eye,(a,h,b)=>{
        const p=add(sub(eye,origin),[a,b])
        return v.push({x:dot(p,w.u),z:dot(p,w.out),h})-1
      },ix,height)
      assert.ok(ix.every(i=>i>=0&&i<v.length))
      if(range>856){assert.equal(v.length,0);continue}
      assert.ok(v.length>0&&v.length<350)
      assert.ok(v.some(p=>p.z>.47&&p.h>w.top+.7))
      for(const p of v)assert.ok(near.some(t=>Math.hypot(p.x-t.x,p.h-t.h,p.z-t.z)<.0001))
    }
  }
})

test('two Changkou workshops keep their road-to-room walks and original dispatch records through replay',()=>{
  const land=new Land(new World('Elsewhere',{cacheScale:.042})),cell=[42,290,0,'explore']
  const d=land.generate(...cell),space=new Space()
  assert.deepEqual(d.base,land.generate(...cell,'coarse').base)
  assert.deepEqual(d.near,land.generate(...cell,'near'))
  space.add(d)
  for(const [address,number,stock] of [
    ['b1b02e0p~aaab/lot4-5','64 号','Returned parcels'],['bsfuqna~bbaa/lot1-6','75 号','Fruit delivery']
  ]){
    const id='p1/0/2/'+address,door=d.doors.find(o=>o.id===id)
    assert.equal(d.containers.find(o=>o.id===id+'/dispatch').name,stock)
    assert.ok(d.labels.some(o=>o.text===number))
    assert.ok(space.solid(door.p,door.y))
    space.open.add(id)
    const road=add(door.p,door.out,2.08),inside=add(door.p,door.out,-1.27)
    let p=road,h=space.ground(p,door.y)
    for(const [a,b] of [[road,inside],[inside,road]])for(let j=1;j<=32;j++){
      const goal=lerp(a,b,j/32)
      p=space.move(p,sub(goal,p),h,.34,1.74)
      assert.ok(dist(p,goal)<.012)
      h=space.ground(p,h)
    }
  }
})
