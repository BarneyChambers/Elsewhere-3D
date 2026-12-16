import {test} from 'node:test'
import assert from 'node:assert/strict'
import {PerspectiveCamera,Vector3,Vector4} from 'three'
import {world,input} from './fixture.mjs'
import {facing} from '../src/geo.js'
import {atWheel,driverEye} from '../src/cockpit.js'
import {carRotation} from '../src/driver.js'
import {trimGeometry} from '../src/fascia.js'
import {cabins} from '../src/cabin.js'
import {range} from '../src/range.js'
import {handling} from '../src/tuning.js'
import {dialScale,needles} from '../src/instruments.js'
import {blink,electrics,indicate,lampBits,lampPower,wiperAngle} from '../src/vehicle-electrics.js'

function seat(k,yaw=.62){
  const g=world({mode:'explore'})
  const v={p:[0,0],u:facing(yaw),yaw,model:k,id:'drive',y:0,hp:99,fuel:81,v:0,modified:true}
  g.driving=v.id;g.cockpit=true;g.vehicles[v.id]=v;g.yaw=g.camYaw=yaw
  g.reindex()
  return {v,g}
}

test('the road remains straight ahead from every sprung seat including far from origin',()=>{
  for(let k=0;k<cabins.length;k++){
    const {v,g}=seat(k,Math.PI*.561*k)
    const camera=new PerspectiveCamera(60,1.78,.065,8200)
    const {hip,sill,top}=cabins[k]
    const origin=[-4721531,7506048]
    v.p=[origin[0]+61.25,origin[1]-37.5];v.y=3348.341;v.ride=-.061
    v.pitch=.28;v.bank=-.158
    const q=carRotation(v)
    driverEye(camera,g,{origin,settings:{motion:true,fov:59}},0)
    const body=new Vector3(61.25,v.y+v.ride,-37.5)
    const expected=new Vector3(hip[0]-.016,sill+(top-sill)*.55,hip[2]).applyEuler(q).add(body)
    assert.ok(camera.position.distanceTo(expected)<.000001)
    const ahead=camera.getWorldDirection(new Vector3())
    assert.ok(ahead.dot(new Vector3(1,0,0).applyEuler(q))>.988)
    const geo=trimGeometry(k)
    const {surfaceData,position}=geo.attributes
    assert(geo.index.count/3<1400)
    const points=[0,0,0]
    camera.updateProjectionMatrix();camera.updateMatrixWorld()
    for(let j=0;j<position.count;j++){
      const p=new Vector3().fromBufferAttribute(position,j).applyEuler(q).add(body).project(camera)
      assert.ok(Number.isFinite(p.x+p.y+p.z))
      const m=surfaceData.getX(j)
      if(m===64){
        assert.ok(Math.abs(p.x)<.43&&p.y<-.12&&p.y>-.98)
        points[0]++
      }else if(m===65)points[1]++
      else if(m===79){
        assert(p.x<-.1&&p.x>-.96&&p.y<0&&p.y>-.99,'Stereo display in view for '+k+' at '+[p.x,p.y])
        points[2]++
      }
    }
    assert.deepEqual(points,[4,12,4])
    geo.dispose()
  }
})

test('driver view leaves photo, boarding, free flight and rear glance alone, and resumes after loading',()=>{
  const {v,g}=seat(3)
  assert.ok(atWheel(g))
  for(const override of ['board','dead','photo','flight','rearView','talking']){
    assert.ok(!atWheel({...g,[override]:true}),override)
  }
  g.camYaw+=2.33;g.pitch=1.22;g.time=2
  g.motor({...input,looking:true},.016)
  assert.ok(Math.abs(v.yaw-g.camYaw)<=1.651&&g.pitch<.875)
  for(let i=0;i<50;i++)g.motor({...input,w:true,d:true},.02)
  assert.ok(v.yaw>.66&&Math.abs(v.yaw-g.camYaw)<.011)
  assert.ok(v.metres>1&&v.metres===g.stats.driven)
  const copy=world({saved:JSON.parse(JSON.stringify(g.snapshot()))})
  assert.ok(atWheel(copy))
  assert.equal(v.metres,copy.vehicles.drive.metres)
  assert.deepEqual(needles(v,100),[1,v.rpm/8000,.01*v.fuel,.99])
})

test('indicators cancel on return, hazards survive the turn and a crash restarts their timer',()=>{
  const {v,g}=seat(0)
  v.gear=-1;v.v=-4;v.brake=true
  indicate(v,-1,g.time)
  assert.equal(lampBits(v,g.time,true,true),1+2+4+16)
  assert.equal(lampBits(v,g.time,false,false),4)
  assert.equal(blink(v,g.time+.4),0)
  v.steer=-.89;electrics(g,v,.02);v.steer=-.03;electrics(g,v,.02)
  assert.equal(v.signal,0)
  indicate(v,2,0)
  v.steer=.98;electrics(g,v,.02);v.steer=.01;electrics(g,v,.02)
  assert.equal(blink(v,0),2)
  indicate(v,2,10,true)
  assert.equal(blink(v,10),2);assert.equal(blink(v,22.01),0)
  assert.deepEqual(lampPower(v,10,new Vector4()).toArray(),[1,1,1,1])
  v.dents=[0,0,.83,0]
  assert(lampPower(v,10,new Vector4()).w<.1)
  g.toggleLight(true);assert(v.highBeam&&v.headlights)
  g.toggleLight();assert(!v.highBeam&&!v.headlights)
})

test('rain speeds up wiper cycles, returning to park after a shower',()=>{
  for(const hz of [24,60,144]){
    const {v,g}=seat(2)
    const sweep=rain=>{
      v.sweep=0;g.rain=rain;g.snow=0
      let peak=0,n=0
      for(let i=0;i<hz*10;i++){
        electrics(g,v,1/hz)
        peak=Math.max(peak,wiperAngle(v))
        if(!v.sweep)n++
      }
      assert(peak>1.679&&peak<1.712)
      return n
    }
    assert(sweep(1)>sweep(.14)*2)
    g.rain=0
    for(let i=0;i<hz*2;i++)electrics(g,v,1/hz)
    assert.equal(wiperAngle(v),.061)
  }
})

test('speedometer covers each trim and final drive without pinning the needle at the base-model limit',()=>{
  for(const {model,number:variant,name} of range)for(const final of [-3,0,3]){
    const v={model,variant,setup:[final,0,0,0,0],fuel:60,hp:97}
    const scale=dialScale(v),top=handling(v).max
    assert(scale>=top*3.6,name)
    const interval=scale<=200?20:scale<=300?30:40
    assert.equal(scale%interval,0,name)
    assert(scale/interval<=10,name)
    const speed=Math.min(top,180/3.6)
    assert(Math.abs(needles(v,speed)[0]*scale-speed*3.6)<.001,name)
    Object.assign(v,{hp:13,chains:true,speedLimit:21.1})
    assert.equal(dialScale(v),scale,name)
  }
})
