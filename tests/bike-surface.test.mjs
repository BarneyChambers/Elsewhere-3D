import test from 'node:test'
import assert from 'node:assert/strict'
import {world,flat,input} from './fixture.mjs'
import {buildOrder,orderVehicle} from '../src/coach/catalogue.js'
import {coachPlan} from '../src/coach/plan.js'
import {contactPlane,sidecarTyre,sidecarLoad} from '../src/cycles/contact.js'
import {roadSamples} from '../src/road-grip.js'
import {garagePanel} from '../src/garage-panel.js'
import {garageVisit,serviceBay} from '../src/garage.js'
import {driveStep} from '../src/chassis.js'
import {setWeather} from '../src/climate.js'
import {roadDirt} from '../src/road-dirt.js'
import {runningGear} from '../src/vehicle-surface.js'
import {validateSurvivor} from '../src/survivor-save.js'

const lane={kind:'line',tags:{highway:'primary',sidewalk:'no',width:8},roadSurface:'asphalt',p:[[0,-61],[0,61]]}
function rig(key='sidecar',x=0,speed=0,t=flat()){
 const g=world({mode:'explore',testKit:false},t),d=g.space.get([0,0])
 d.env={biome:'forest'};d.roads.push(lane)
 g.wet=g.rain=g.snow=g.packSnow=0
 const spec=key==='car'?{id:'car',model:1}:orderVehicle(buildOrder('Saddle',key),'qa')
 const v=g.vehicles[spec.id]={...spec,p:[x,0],u:[0,-1],y:0,yaw:0,v:speed,hp:100,fuel:86,type:'car',modified:true}
 g.driving=v.id;g.cache['boot/'+v.id]={};g.p=v.p.slice();g.speed=speed
 g.reindex()
 return {g,v,p:coachPlan(v)}
}
function leak(g,p,height=0){
 g.time=4
 const f={p,y:height+.17,at:1,clock:g.clock}
 g.leaks.add(f)
 return f
}

test('the actual sidecar hub reaches the verge before its passenger and carries its own load',()=>{
  for(const key of ['sidecar','outfit']){
    const {g,v,p}=rig(key,2.8,12)
    g.wet=1
    const wheel=sidecarTyre(p,v.p,v.u)
    assert.equal(wheel[0],v.p[0]+p.sideZ+.396)
    assert.equal(wheel[1],-p.rear-.308)
    assert(v.p[0]+p.sideZ<4&&wheel[0]>4)
    const empty=sidecarLoad(p,p.kg+74,false),loaded=sidecarLoad(p,p.kg+148,true)
    const sample=share=>contactPlane(g.space,v,p,g,share)
    const track=sample(empty)
    assert.equal(track.rear.name,'asphalt')
    assert.equal(track.front.name,'asphalt')
    assert.equal(track.outer.name,'mud')
    assert.equal(track.label,'Mixed')
    assert(loaded>empty&&loaded<.5)
    assert(sample(loaded).grip<track.grip&&track.grip<sample(0).grip)
    assert(sample(loaded).drag>track.drag)
    for(let i=0;i<60;i++)driveStep(g,input,1/60)
    assert.equal(v.roadLabel,'Mixed')
    assert(v.dirt[1]>.24&&!v.dirt[0]&&!v.dirt[2]&&!v.dirt[3])
    assert.equal(v.hp,100)
  }
})

test('outrigger support follows crossfall and refuses a missing deck or open water under its tyre',()=>{
  for(const hazard of ['water','void']){
    const {g,v,p}=rig('sidecar',2.8,6)
    const available=g.space.get.bind(g.space)
    g.space.height=point=>point[0]>4?.19:0
    const bank=contactPlane(g.space,v,p).roll
    assert(Math.abs(bank+Math.atan(.19/(p.sideZ+.396)))<1e-8)
    const before=v.p.slice()
    if(hazard==='void')g.space.get=point=>point[0]>4?null:available(point)
    else g.space.water=point=>point[0]>4
    driveStep(g,input,1/60)
    assert.deepEqual(v.p,before)
    assert.equal(v.v,0)
    if(hazard==='void')assert(g.waitingTerrain[0]>4)
  }
})

test('local standing water reduces grip on the loaded wheel, never across decks or twice in rain',()=>{
  const {g,v}=rig('car')
  const sample=()=>roadSamples(g,v,runningGear(v))
  const dry=sample(),[x,z]=dry.xy[0],f=leak(g,[x-.82,z+.4],3)
  assert.equal(sample().grip,dry.grip)
  f.y=.17
  const mixed=sample()
  assert.deepEqual(mixed.patch.map(s=>s.pool||0),[1,0,0,0])
  assert.equal(mixed.frontGrip,dry.frontGrip)
  assert(mixed.rearGrip<dry.rearGrip)
  assert.equal(mixed.grip,.9555)
  g.wet=1
  const wet=sample()
  assert.equal(wet.rearGrip,wet.frontGrip)
  g.wet=0;g.time=48
  assert.deepEqual(sample().patch,dry.patch)
})

test('launch and full braking on dry asphalt, mixed shoulders and a pool agree at 30, 60 and 120 Hz',()=>{
  function travel(key,hz,brake,source){
    const x=source==='verge'?2.8:0
    const {g,v}=rig(key,x,brake?15:0)
    if(source==='pool')leak(g,[x,brake?-4:0])
    if(source==='verge'||source==='rain')g.rain=g.wet=1
    const keys={...input,jump:brake,w:!brake}
    for(let i=0;i<hz*(brake?3:1.5);i++){
      g.time+=1/hz
      driveStep(g,keys,1/hz)
    }
    if(brake)assert.equal(v.v,0)
    assert.equal(v.hp,100)
    return v.metres
  }
  for(const key of ['superbike','sidecar','car'])for(const brake of [true,false]){
    const distance=source=>{
      const run=hz=>travel(key,hz,brake,source)
      const m=run(60)
      assert(Math.abs(m-run(30))<.003&&Math.abs(m-run(120))<.003)
      return m
    }
    const dry=distance('dry'),pool=distance('pool'),rain=distance('rain')
    if(brake)assert(dry<pool&&pool<rain)
    if(!brake&&key==='superbike')assert(dry>pool&&pool>rain)
    if(key==='sidecar')assert(brake?distance('verge')>rain:distance('verge')<rain)
  }
})

test('packed snow survives a bike save, free workshop wash preserves the design, damage, fuel and luggage',()=>{
  for(const key of ['sidecar','superbike','citybike']){
    const t=flat(),pump={type:'garage',name:'Comet',station:'local',id:'pump',p:[2.593,0],centre:[0,0],u:[1,0],y:1.13,reserve:104,limit:1}
    t.fixtures=[pump]
    const {g,v}=rig(key,0,12,t)
    setWeather(g,{sky:'Snow'})
    for(let i=0;i<45;i++)driveStep(g,input,1/60)
    assert(v.dirt[2]>.16&&v.dirt[3]>.16)
    v.p=g.p=[0,0];v.v=g.speed=0;v.hp=73
    g.cache['boot/'+v.id]={parts:1}
    const saved=structuredClone(g.snapshot())
    validateSurvivor(saved)
    const restored=world({mode:'explore',testKit:false,saved},t)
    const bike=restored.vehicles[v.id]
    assert.deepEqual(bike.dirt,v.dirt)
    const panel=()=>garagePanel({game:restored,data:{pump}})
    const state=()=>[bike.hp,bike.fuel,bike.scheme,bike.id,garageVisit(restored,pump).stock,restored.cache['boot/'+v.id]]
    const before=structuredClone(state())
    assert.match(panel(),/data-do="bay:wash" >/)
    assert.ok(serviceBay(restored,pump,'wash'))
    assert.equal(bike.dirt,undefined)
    assert.match(panel(),/data-do="bay:wash" disabled/)
    assert.deepEqual(state(),before)
    assert(!serviceBay(restored,pump,'wash'))
  }
})

test('shelter, wax and local water affect the exposed side independently',()=>{
  const {v}=rig('sidecar',0,11)
  const canopy={name:'asphalt',covered:true}
  const lane={rear:canopy,front:canopy,outer:{name:'asphalt'}}
  const g={rain:1,degrees:0}
  v.dirt=[1,1,1,1]
  roadDirt(g,v,lane,0,2)
  assert.equal(v.dirt[0],1);assert.equal(v.dirt[2],1)
  assert(v.dirt[1]<1&&v.dirt[3]<1)
  g.rain=0;lane.outer.pool=1
  const before=v.dirt[1]
  roadDirt(g,v,lane,2,.15)
  assert(v.dirt[1]<before-.08&&v.dirt[0]>.99)
  const mud={name:'mud'}
  const road={front:mud,rear:mud}
  delete v.dirt
  const clean={...v,wax:20}
  for(let i=0;i<100;i++){
    roadDirt(g,v,road,.1,.01)
    roadDirt(g,clean,road,.1,.01)
  }
  assert(Math.abs(clean.wax-10)<.001)
  assert(clean.dirt[0]<v.dirt[0]*.15)
})
