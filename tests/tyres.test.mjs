import test from 'node:test'
import assert from 'node:assert/strict'
import {flat,world} from './fixture.mjs'
import {dist,facing} from '../src/geo.js'
import {vehicleFit,runningGear} from '../src/vehicle-surface.js'
import {coachPlan} from '../src/coach/plan.js'
import {columns,writeState} from '../src/coach/finish.js'
import {buildOrder,orderVehicle} from '../src/coach/catalogue.js'
import {contactLoads,wheelSteer,rollWheels} from '../src/tyres.js'
import {clipWheel,flatCount,restoreTyre,rollFlat,worstTyre} from '../src/tyre-condition.js'
import {roadSamples} from '../src/road-grip.js'

function verge(model,side,speed=22){
  const g=world({mode:'explore',testKit:false},flat())
  const d=g.space.get([0,0])
  d.env={biome:'forest'}
  g.wet=1
  const x=-4*side
  d.roads.push({tags:{highway:'primary',sidewalk:'no',width:8},p:[[x,-51],[x,51]]})
  const v=g.vehicles.car={id:'car',p:[0,0],u:facing(0),y:0,yaw:0,model,v:speed,hp:100,fuel:95,modified:true}
  g.driving=v.id;g.camYaw=g.yaw=0;g.reindex()
  return {g,v}
}

test('grade, lateral transfer, twist and full extension move load between four contact patches',()=>{
  const {v,g}=verge(0,1)
  const patch=()=>{
    const road=roadSamples(g,v,vehicleFit[v.model])
    const on=contactLoads(v,road)
    assert.equal(on,!v.airborne)
    assert.ok(Math.abs(v.supported.reduce((a,b)=>a+b)-(on?1:0))<1e-8)
    assert.ok(v.supported.every(n=>Number.isFinite(n)&&n>=0))
    return road
  }
  v.flex=[0,0,0,0];v.frontLoad=.56;v.sideLoad=.5
  const flatGrip=patch().grip
  assert.ok(Math.abs(v.supported[0]-.22)<1e-9)
  assert.equal(v.supported[2],.28)
  v.sideLoad=.21
  assert.ok(patch().grip>flatGrip)
  v.sideLoad=.79
  assert.ok(patch().grip<flatGrip)
  v.sideLoad=.5
  v.flex=[.028,-.028,-.028,.028]
  patch()
  const [a,b,c,d]=v.supported
  assert.ok(a>b&&d>c)
  assert.ok(Math.abs(a+c-.5)<1e-8&&Math.abs(c+d-.56)<1e-8)
  v.flex[1]=-.167;patch()
  assert.equal(v.supported[1],0)
  v.airborne=true
  assert.equal(patch().grip,0)
})

function stop(model,side,hz=60,counter=0){
  const {g,v}=verge(model,side)
  for(let i=0;i<hz*4&&v.v>.2;i++){
    const steer=i/hz<counter
    const dt=1/hz
    g.time+=dt;g.tick++
    g.motor({s:true,d:steer&&side>0,a:steer&&side<0},dt)
  }
  assert.ok(Math.abs(v.v)<.21&&v.hp===100)
  return v
}
test('progressive braking on a wet shoulder pulls towards grip, permits correction and mirrors across the road',()=>{
  for(const model of [0,1,2,3]){
    const left=stop(model,1),right=stop(model,-1),both=stop(model,0)
    assert.ok(left.p[0]<-.5&&left.p[0]>-1.1&&left.yaw<-.041)
    assert.ok(Math.abs(left.p[0]+right.p[0])<.018)
    assert.ok(Math.abs(left.p[1]-right.p[1])<.02)
    assert.ok(Math.abs(left.yaw+right.yaw)<.002)
    assert.ok(Math.abs(both.p[0])<.01&&both.p[1]>left.p[1]+.6)
    assert.ok(-both.p[1]>24&&-both.p[1]<30)
    const corrected=stop(model,1,60,.078)
    assert.ok(Math.abs(corrected.p[0])<.55&&Math.abs(corrected.yaw)<.052)
    for(const hz of [30,120,144])assert.ok(dist(stop(model,1,hz).p,left.p)<.07)
  }
})
test('inside steering follows a tighter circle, outside discs travel farther and the handbrake locks only the rear',()=>{
  for(const fit of vehicleFit)for(const sign of [-1,1]){
    const angle=sign*.48
    const inside=wheelSteer(angle,fit,sign),outside=wheelSteer(angle,fit,-sign)
    assert.ok(Math.abs(inside)>Math.abs(angle)&&Math.abs(angle)>Math.abs(outside))
    const track=2*(fit.z-.11),span=fit.axle[1]-fit.axle[0]
    assert.ok(Math.abs(span*(1/Math.tan(outside)-1/Math.tan(inside))-track*sign)<1e-8)
    const v={wheelAngle:angle,spin:sign*.7,lateral:sign*.36}
    rollWheels(v,fit,.07,false,0,.5,1/120)
    const start=v.wheelPhases.slice()
    assert.ok(start.every(n=>n>0)&&(start[0]-start[1])*sign>0&&(start[2]-start[3])*sign>0)
    rollWheels(v,fit,.07,true,0,.5,1/120)
    assert.deepEqual(v.wheelPhases.slice(0,2),start.slice(0,2))
    assert.ok(v.wheelPhases[2]>start[2]&&v.wheelPhases[3]>start[3])
  }
})

test('only the exposed side cakes up and a clean wet road gradually washes it off',()=>{
  const {g,v}=verge(0,1,12)
  const dt=1/60
  const go=(frames,w=true)=>{
    for(let i=0;i<frames;i++){
      g.time+=dt;g.tick++;g.motor({w},dt)
    }
  }
  go(48)
  assert.ok(v.dirt[0]===0&&v.dirt[1]>.27)
  const saved=structuredClone(g.snapshot())
  const next=world({saved},flat())
  assert.deepEqual(next.vehicles.car.dirt,v.dirt)
  v.p=[-4,-15];v.u=facing(0);v.yaw=0;v.lateral=v.spin=0
  const peak=v.dirt[1]
  g.rain=1;go(72)
  assert.ok(v.dirt[1]<peak*.938)
  assert.ok(v.dirt.every(n=>n>=0&&n<=1))
  g.rain=0;g.packSnow=1
  go(29)
  assert.ok(v.dirt[2]>.11&&v.dirt[3]>.11)
  const snow=v.dirt[3]
  g.packSnow=0
  go(18)
  assert.ok(v.dirt[3]<snow)
})

test('steering at the hubs and rolling tread follow the fitted wheelbase and each axle radius',()=>{
  for(const key of ['hotrod','dragster','citybus','monster','trike']){
    const v={...orderVehicle(buildOrder('Ridge',key,2)),wheelAngle:0,spin:0,lateral:0}
    const plan=coachPlan(v),fit=runningGear(v)
    rollWheels(v,fit,.4,false,0,.5,1/60)
    const rear=plan.rearRadius??(key==='hotrod'?plan.radius*1.115:plan.radius)
    const front=plan.frontRadius??plan.radius
    assert.ok(Math.abs(v.wheelPhases[0]*rear-.4)<1e-9)
    assert.ok(Math.abs(v.wheelPhases[3]*front-.4)<1e-9)
    v.wheelAngle=.42
    const data=new Float32Array(columns*4)
    writeState(data,0,plan,v,{running:true})
    assert.equal(data[20],Math.fround(wheelSteer(v.wheelAngle,fit,-1)))
    assert.equal(data[21],Math.fround(wheelSteer(v.wheelAngle,fit,1)))
    if(key==='trike'){
      assert.equal(data[21],Math.fround(v.wheelAngle))
      const {g}=verge(9,1)
      Object.assign(v,{u:[0,-1],p:[0,0],y:0})
      const road=roadSamples(g,v,fit)
      assert.deepEqual(road.xy[2],road.xy[3])
      assert.equal(road.xy[2][0],0)
    }else{
      const span=fit.axle[1]-fit.axle[0]
      assert.ok(Math.abs(span*(1/Math.tan(data[20])-1/Math.tan(data[21]))-2*plan.track)<1e-5)
    }
  }
})

test('a broadside slide covers ground without spinning the free wheels at full road speed',()=>{
  const {g,v}=verge(0,0,0)
  v.lateral=16
  g.motor({},1/120)
  assert.ok(g.stats.driven>.12)
  assert.ok(v.wheelPhases.every(n=>Math.abs(n)<.01))
})

test('one centre tyre takes a direct puncture, holds one load and needs one repair on a three-wheeler',()=>{
  const {g,v}=verge(9,0)
  Object.assign(v,orderVehicle(buildOrder('Ridge','trike',2)),{frontLoad:.54,sideLoad:.63,flex:[0,0,0,0]})
  const fit=runningGear(v),plan=coachPlan(v),front=fit.axle[1]
  for(const side of [-1,1])assert.equal(clipWheel(v,fit,front,side*plan.track,30),-1)
  assert.equal(flatCount(v),0)
  const intact=roadSamples(g,v,fit)
  assert.equal(clipWheel(v,fit,front,0,20),3)
  assert.equal(flatCount(v),1)
  const loss=v.flats[3]
  for(const old of [false,true]){
    if(old)v.flats=[0,0,loss,0]
    const road=roadSamples(g,v,fit)
    assert.ok(road.frontGrip<intact.frontGrip*.6)
    assert.equal(road.height[2],road.height[3])
    const crossfall=(bank,pitch)=>Math.tan(bank)/Math.cos(pitch)
    assert.ok(Math.abs(crossfall(road.rideBank,road.ridePitch)-crossfall(road.bank,road.pitch))<1e-9)
    contactLoads(v,road)
    assert.equal(v.supported[2],v.supported[3])
    assert.equal(road.splitGrip,0)
    assert.equal(road.splitDrag,0)
    const data=new Float32Array(columns*4)
    writeState(data,0,plan,v,{running:true})
    assert.equal(data[19],Math.fround(loss))
    rollFlat(g,v,.01,1/60,fit)
    assert.equal(worstTyre(v),3)
    assert.equal(flatCount(v),1)
    assert.ok(restoreTyre(v,3))
    assert.equal(v.flats,undefined)
    assert.equal(roadSamples(g,v,fit).frontGrip,intact.frontGrip)
  }
})
