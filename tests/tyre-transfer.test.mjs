import test from 'node:test'
import assert from 'node:assert/strict'
import {world,flat,input} from './fixture.mjs'
import {buildOrder,orderVehicle} from '../src/coach/catalogue.js'
import {roadHits} from '../src/road-plume.js'
import {poolRim} from '../src/road-water.js'
import {RoadEffects} from '../src/road-effects.js'
import {Scene} from 'three'

function stage(key='sidecar',quality=2,motion=true){
  const g=world({mode:'explore'}),view={origin:[0,0],quality,settings:{motion},scene:new Scene(),uniforms:{windVelocity:{value:{x:0,y:0}}}}
  const fx=new RoadEffects(view)
  const spec=key==='car'?{id:'car',model:0}:orderVehicle(buildOrder('Trail',key),'test')
  const v=g.vehicles[spec.id]={...spec,p:[0,5],u:[0,-1],y:0,yaw:0,hp:100,fuel:100,v:18}
  const road={roads:[]},mud={roads:[],env:{biome:'forest'},features:[]}
  const shed={...mud,origin:[65,65],garrison:{lots:[{type:'hangar',p:[0,-9],u:[1,0]}]}}
  g.wet=g.packSnow=0;g.p=v.p;g.time=4;g.speed=18;g.driving=v.id
  g.space.get=()=>road;g.space.height=()=>v.y;g.space.water=()=>false
  const go=(count,hz=60)=>{
    for(let i=0;i<count;i++){
      g.time+=1/hz;v.p[1]-=g.speed/hz
      fx.draw(view,g)
    }
  }
  return {g,v,view,fx,go,road,mud,shed}
}


test('one muddy outrigger leaves just one tapering track on wet asphalt, metered by distance',()=>{
  const ends=[]
  for(const hz of [30,60,120]){
    const {g,go,fx,mud,road}=stage()
    g.wet=1
    g.space.get=([x,z])=>x>1&&z>0?mud:road
    go(hz,hz)
    const trail=fx.marks.filter(m=>m.kind===8)
    const start=trail[0].a,end=trail.at(-1).b
    assert(trail.length>13&&trail.every(m=>Math.abs(m.b.p[0]-1.41)<.001))
    assert(Math.abs(start.p[1])<.3&&end.p[1]<-6&&end.p[1]>-8)
    assert(start.ink>.72&&end.ink<.12)
    assert(!fx.marks.some(m=>m.kind===7))
    ends.push(end.p[1])
  }
  assert(Math.max(...ends)-Math.min(...ends)<.31)
})

test('a sheltered floor receives distinct rain, grit and packed snow tracks',()=>{
  for(const kind of [7,9,10]){
    const {g,fx,view,go,road,shed}=stage('car')
    const loose={features:[],roads:[{p:[[0,-40],[0,40]],tags:{highway:'service',width:9},roadSurface:'gravel'}]}
    g.space.get=([,z])=>z>0?kind===9?loose:road:shed
    g.wet=kind===7?1:0;g.packSnow=kind===10?1:0
    go(49)
    const trail=fx.marks.filter(m=>m.kind===kind)
    assert(trail.length>12)
    assert(trail.every(m=>m.b.p[1]<0&&m.b.surface==='asphalt'))
    assert([7,9,10].filter(k=>k!==kind).every(k=>!fx.marks.some(m=>m.kind===k)))
    const n=fx.marks.length
    fx.draw(view,{p:g.p,photo:{game:g}})
    assert.equal(fx.marks.length,n)
    assert.equal(view.scene.children.length,2)
    g.clock+=60;go(1)
    assert.equal(fx.marks.length,0)
  }
})

test('entry spray splits around the steered tyre, scales by quality and honours reduced motion',()=>{
  for(const quality of [0,1,2])for(const motion of [true,false]){
    const {g,v,go,fx,view}=stage('superbike',quality,motion)
    g.leaks.add({p:[0,0],y:.17,at:1,clock:g.clock})
    v.wheelAngle=.32
    go(9)
    const spray=fx.drops.filter(d=>d.streak)
    assert.equal(spray.length,motion?4+3*quality:0)
    if(motion){
      const side=d=>d.speed[0]*Math.cos(.32)+d.speed[1]*Math.sin(.32)
      assert(spray.some(d=>side(d)>1)&&spray.some(d=>side(d)<-1))
      assert(spray.every(d=>d.lift>0&&d.flight>0))
    }
    const count=fx.drops.length
    fx.draw(view,g);fx.draw(view,{p:g.p,photo:{game:g}})
    assert.equal(fx.drops.length,count)
    go(28)
    assert(fx.marks.length>18&&fx.marks.every(m=>m.kind===7&&m.b.p[1]<-1.6))
    if(!motion)assert.equal(fx.drops.length,0)
    assert.equal(view.scene.children.length,2)
    assert(!('film' in v))
  }
})

test('steep hydrant spill follows the ground at each spoke and clips to its own deck',()=>{
  const f={p:[3,5],y:2.17}
  const height=([x,z])=>2+.74*(x-3)-.19*(z-5)
  const rim=poolRim({get:()=>true,height},f,1.67)
  assert.equal(rim.length,8)
  for(const [x,y,z] of rim){
    assert(Math.abs(y-.017-height([x,z]))<1e-6)
    assert(Math.abs(y-.017-2)<=.45)
  }
  assert(rim.some(([x])=>x>3.4)&&rim.some(([, ,z])=>z>6.5))
})

test('wet wheel memory cannot bridge a jump, dismount, stopped vehicle, transfer or another deck',()=>{
  for(const scenario of ['air','stop','leave','travel','deck']){
    const {g,v,go,fx,mud,road}=stage('citybike')
    g.wet=1;g.space.get=()=>mud
    go(8)
    assert(fx.film[0].reserve>.85)
    g.space.get=()=>road;g.wet=0
    if(scenario==='air')v.airborne=true
    if(scenario==='stop')g.speed=0
    if(scenario==='leave')g.driving=null
    if(scenario==='travel')v.p[1]-=80
    if(scenario==='deck')v.y+=4
    go(2)
    v.airborne=false;g.driving=v.id;g.speed=18
    go(12)
    assert(!fx.marks.some(m=>m.kind>=7),scenario)
  }
})

function shunt(hz,key='superbike',weather='dry',speed=22){
  const order=buildOrder('Bike probe',key),d=flat()
  const bike={...orderVehicle(order,'bike/'+order.stamp),p:[0,-10],yaw:0,y:0}
  d.cycles=[bike]
  d.features.push({kind:'line',tags:{highway:'primary',width:12},roadSurface:weather==='mud'?'gravel':'asphalt',p:[[0,-55],[0,55]]})
  const g=world({mode:'explore'},d)
  const a=g.vehicles.v={id:'v',p:[0,0],v:speed,yaw:0,u:[0,-1],model:0,hp:100,fuel:80,y:0}
  g.driving=a.id;g.reindex()
  const b=g.vehicles[bike.id]
  let early=false
  for(let i=0;i<4*hz;i++){
    g.wet=weather==='mud'?1:0;g.packSnow=weather==='snow'?1:0;g.rain=g.snow=0
    g.update(1/hz,input)
    if(b.fall&&b.dirt)early=true
  }
  return {g,b,hits:roadHits(g),early}
}

test('a struck bike only stains the sliding flank, finishes falling and retires at every rate',()=>{
  for(const key of ['superbike','citybike'])for(const weather of ['dry','mud','snow']){
    const ends=[]
    for(const hz of [30,60,120]){
      const {g,b,hits,early}=shunt(hz,key,weather)
      assert.deepEqual(hits.map(c=>c.kind),['strike','land'])
      assert(!early&&!b.fall&&!b.rolling&&!g.fallingBikes.size&&!g.rolling.size)
      assert(Math.abs(b.tip)>1)
      if(weather==='dry')assert.equal(b.dirt,undefined)
      else{
        const index=(b.tip>0?1:0)+(weather==='snow'?2:0)
        assert(b.dirt[index]>.21)
        assert(b.dirt.every((n,i)=>i===index||n===0))
      }
      ends.push([...b.p,b.tip,b.hp,...b.dirt||[]])
    }
    assert(ends.flat().every((n,i)=>Math.abs(n-ends[0][i%ends[0].length])<.005))
  }
})
