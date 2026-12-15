import test from 'node:test'
import assert from 'node:assert/strict'
import {Scene} from 'three'
import {input,flat,world} from './fixture.mjs'
import {resetCar} from '../src/car-impact.js'
import {padValues} from '../src/drive-input.js'
import {drivingMix} from '../src/audio-space.js'
import {RoadEffects} from '../src/road-effects.js'
import {vehicleFit} from '../src/vehicle-surface.js'
import {dist} from '../src/geo.js'

function car(model=0,speed=0){
  const g=world({mode:'explore'})
  for(let i=-1;i<=1;i++)for(let j=-1;j<=1;j++)if(i||j)g.integrate(flat(i,j))
  const v=g.vehicles.car={id:'car',p:[0,0],u:[0,-1],y:0,yaw:0,model,v:speed,hp:100,fuel:95,modified:true}
  g.driving=v.id;g.camYaw=g.yaw=0;g.reindex()
  function run(keys,seconds=1,hz=60,hook){
    for(let i=0;i<Math.round(hz*seconds);i++){
      g.tick++;g.time+=1/hz;g.motor({...input,...keys},1/hz)
      hook?.(v)
    }
  }
  return {v,g,run}
}

test('both pedal combinations spin the powered wheels, rev, consume fuel and launch on release',()=>{
  const pad=padValues({mapping:'standard',axes:[],buttons:{6:{value:1},7:{value:1}}})
  assert(pad.used&&pad.opposed)
  for(const keys of [{w:true,s:true},{w:true,jump:true},{pad},{pad:{gas:1,lock:true}}]){
    for(const model of [0,1,6]){
      const {v,g,run}=car(model)
      run(keys)
      assert(v.burnout>.98&&v.brake&&v.skid>.98&&v.load>.98)
      assert(v.rpm>5500&&v.rpm<6800&&v.gear===1&&v.fuel<95)
      assert(v.fuelLog.litres>.004&&v.fuelLog.litres<.012)
      assert.equal(v.burnAxles,model===0?1:model===1?2:3)
      for(let j=0;j<4;j++)assert.equal(v.wheelPhases[j]!==0,!!(v.burnAxles&(1<<(j>>1))))
      assert(drivingMix(v).squeal>.15)
      assert(g.speed<.001&&dist(v.p,[0,0])<.001&&g.stats.driven<.001)
      run({w:true},.64)
      assert(!v.burnout&&!v.brake&&v.v>4)
    }
  }
})

test('burnouts brake down from speed, leave reverse and drifts usable and stop on reset',()=>{
  const {v,run}=car(0,20)
  run({w:true,s:true},.25)
  assert(!v.burnout&&v.brake&&v.v<19&&v.v>12)
  run({w:true,s:true},3)
  assert(v.burnout>.98&&Math.abs(v.v)<.01)
  run({s:true},.72)
  assert(!v.burnout&&v.v<-1)
  run({w:true,jump:true},1)
  assert(v.burnout>.95)
  resetCar(v)
  assert(!v.burnout&&!v.burnAxles&&!v.slip)
  for(const f of [{hp:0},{fuel:0},{airborne:true,springY:3,heaveSpeed:3}]){
    const r=car()
    Object.assign(r.v,f);r.run({w:true,jump:true},.15)
    assert(!r.v.burnout)
  }
  const drift=car(0,22)
  drift.run({w:true,d:true,jump:true},.43)
  assert(!drift.v.burnout&&drift.v.skid>.9&&drift.v.rearTurn===0)
})

test('stationary smoke comes from the correct axle and does not exhaust trail storage',()=>{
  for(const model of [0,1,6]){
    const view={origin:[0,0],scene:new Scene(),quality:2,uniforms:{windVelocity:{value:{x:0,y:0}}}}
    const {g,v,run}=car(model),fx=new RoadEffects(view)
    g.wet=g.packSnow=0
    run({w:true,s:true},4,30,()=>fx.draw(view,g))
    assert.equal(fx.marks.length,model===6?4:2)
    assert(fx.tracks.visible&&fx.drops.length>15&&fx.drops.length<=208)
    for(const {a} of fx.marks)assert(Math.abs(a.p[1]+vehicleFit[model].axle[a.p[1]>0?0:1]-.163)<.01)
    const spots=fx.drops.filter(d=>d.size>=.55)
    assert(spots.length>=12)
    assert.equal(spots.some(q=>q.p[1]>0),model!==1)
    assert.equal(spots.some(q=>q.p[1]<0),model!==0)
  }
})

test('parking circles tighten both ways and steering eases with speed at 30 and 120 Hz',()=>{
  function turn(model,speed,hz){
    const {g,v,run}=car(model,speed)
    run({d:true},1.5,hz,()=>{v.v=speed})
    assert(Math.sign(v.spin)===Math.sign(speed))
    return {diameter:2*g.speed/Math.abs(v.spin),angle:v.wheelAngle}
  }
  for(const model of [0,2,5,9]){
    const a=turn(model,4,30),b=turn(model,-4,120),c=turn(model,4,120)
    assert(a.diameter<8.1&&b.diameter<8.1)
    assert(Math.abs(a.diameter-c.diameter)<.15)
    const d=turn(model,8,60),e=turn(model,20,60)
    assert(a.angle>.7&&a.angle>d.angle&&d.angle>e.angle&&e.angle<.135)
    assert(a.diameter<d.diameter&&d.diameter<e.diameter)
  }
})
