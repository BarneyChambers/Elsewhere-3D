import test from 'node:test'
import assert from 'node:assert/strict'
import {Vector3} from 'three'
import {Game} from '../src/game.js'
import {celestial,forecast,lightning,sampleAtmosphere,seedClimate,setWeather,skies,MINUTES_PER_SECOND} from '../src/climate.js'
import {applyWeather,weatherUniforms,LampHalos} from '../src/weather.js'
import {toggleFlight} from '../src/flight.js'
import {advance,flat,world} from './fixture.mjs'

function checkNumber(actual,expected,epsilon=.000001){
  assert(Math.abs(actual-expected)<epsilon,actual+' vs '+expected)
}
test('local sun crosses east to west, moon phases evolve, midnight is continuous',()=>{
  for(const south of [0,-8e6,18e6]){
    for(const minute of [0,360,720,1080,1439]){
      const c=celestial(4235,minute,south)
      assert(c.sunrise>0&&c.sunrise<720&&c.sunset>720&&c.sunset<1440)
      if(minute===360)assert(c.sun[0]>.91)
      if(minute===1080)assert(c.sun[0]<-.91)
      if(minute===720)assert(c.day>.99)
      if(minute===0)assert(c.day<.01)
      checkNumber(Math.hypot(...c.sun),1)
      checkNumber(Math.hypot(...c.moon),1)
    }
  }
  const a=celestial(91,1439.99),b=celestial(91,1440.01)
  a.sun.forEach((v,i)=>checkNumber(v,b.sun[i],.0001))
  a.moon.forEach((v,i)=>checkNumber(v,b.moon[i],.0001))
  const newMoon=celestial(91,1440*14.765)
  checkNumber(Math.abs(celestial(91,0).phase-newMoon.phase),.5)
})

test('distinct fronts drift continuously with local humidity, altitude and temperature',()=>{
  const sample=new Set(),p=[-33.11,56321.81]
  let prev,moisture=0,arid=0
  for(let minute=0;minute<1440*9;minute++){
    const f=forecast(3622,minute,p,{moisture:.82,temperature:.66})
    const dry=forecast(3622,minute,p,{moisture:.04,temperature:.66})
    moisture+=f.rain;arid+=dry.rain
    if(prev){
      for(const key of ['clouds','rain','mist','storm'])checkNumber(f[key],prev[key],.078)
      checkNumber(f.wind[0],prev.wind[0],.3)
      checkNumber(f.wind[1],prev.wind[1],.3)
    }
    prev=f;sample.add(f.sky)
    if(f.rain>.5)sample.add(forecast(3622,minute,p,{moisture:.82,temperature:.03,biome:'ice'}).sky)
  }
  assert.deepEqual(sample,new Set(skies))
  assert(moisture>arid*1.35)
})

test('weather controls isolate photographs, reject survival edits and persist exploration settings',()=>{
  const g=world()
  const original=structuredClone(g.snapshot())
  assert.equal(setWeather(g,{minute:0,sky:'Storm',rate:20}),false)
  const photo=Object.create(g)
  photo.photo={game:g}
  for(const sky of skies){
    assert(setWeather(photo,{minute:30,sky}))
    assert.equal(photo.weather,sky)
    assert.equal(photo.dark,true)
    assert.equal(sampleAtmosphere(photo).sky,sky)
    if(sky==='Snow')assert(photo.snow>.9&&photo.packSnow>.8)
    if(sky==='Storm')assert(photo.rain>.9&&photo.wet>.8)
  }
  assert.deepEqual(g.snapshot(),original)
  const e=world({mode:'explore'})
  setWeather(e,{minute:620,rate:11,sky:'Storm'})
  advance(e,2)
  checkNumber(e.clock,620+22*MINUTES_PER_SECOND)
  const saved=structuredClone(e.snapshot())
  const resumed=new Game({p:e.p,seed:e.seed,yaw:e.yaw},{saved})
  resumed.integrate(flat())
  resumed.readyAtSpawn(true)
  assert.deepEqual(resumed.climateControl,e.climateControl)
  assert.deepEqual(resumed.weatherFlow,e.weatherFlow)
  assert.deepEqual(resumed.weatherMotion,e.weatherMotion)
  assert.deepEqual(sampleAtmosphere(resumed),sampleAtmosphere(e))
  setWeather(e,{rate:0})
  const before=e.clock,flow=e.weatherFlow.slice()
  advance(e,2)
  assert.equal(e.clock,before)
  assert.notDeepEqual(e.weatherFlow,flow)
  setWeather(e,{sky:'Auto',minute:1200,rate:120})
  assert.equal(e.climateControl.rate,60)
  assert.equal(e.climateControl.sky,'')
})

test('time scrubbing moves the clouds repeatably and applies the same sky as the preview',()=>{
  const g=world({mode:'explore'})
  const scene=Object.create(g),live=g.weatherFlow.slice(),tide=g.space.waterClock
  scene.photo={game:g}
  setWeather(scene,{minute:390,sky:'Clear'})
  const dawn=scene.weatherFlow.slice()
  setWeather(scene,{minute:1060})
  const sunset=scene.weatherFlow.slice()
  assert.notDeepEqual(dawn,sunset)
  setWeather(scene,{sky:'Storm',minute:610})
  setWeather(scene,{sky:'Clear',minute:390})
  assert.deepEqual(scene.weatherFlow,dawn)
  setWeather(scene,{minute:1060})
  assert.deepEqual(scene.weatherFlow,sunset)
  assert.deepEqual(g.weatherFlow,live)
  assert.equal(g.space.waterClock,tide)
  setWeather(g,{minute:1060,sky:'Clear'})
  assert.equal(g.space.waterClock,1060)
  assert.deepEqual(g.weatherFlow,sunset)
})

test('weather and catchment integrate time skips, while untouched noclip keeps game time still',()=>{
  const g=world({mode:'explore'})
  g.readyAtSpawn();toggleFlight(g)
  const before=g.clock
  advance(g,1)
  assert.equal(g.clock,before)
  setWeather(g,{minute:720,sky:'Snow',rate:6})
  advance(g,1)
  checkNumber(g.clock,720+6*MINUTES_PER_SECOND)
  toggleFlight(g)
  assert(g.packSnow>.7)
  const barrel={type:'collector',litres:0,p:[0,0]}
  g.structures.push(barrel)
  setWeather(g,{minute:780,sky:'Rain',rate:1})
  g.sleep(240)
  assert.equal(g.date,'17:00')
  assert(barrel.litres>5)
  assert(g.wet>.8)
  setWeather(g,{minute:600,sky:'Auto'})
  seedClimate(g)
  assert.equal(g.weather,forecast(g.seedInt,600,g.p).sky)
})

test('thunder follows a bounded directional flash on the simulation clock',()=>{
  const g=world({mode:'explore'})
  setWeather(g,{minute:1100,sky:'Storm'})
  const ids=new Set()
  let high=0,delay,first
  for(let i=0;i<60*42;i++){
    g.time=i/60
    const bolt=lightning(g)
    if(!bolt)continue
    ids.add(bolt.id)
    assert(bolt.delay>1.5&&bolt.delay<6)
    if(bolt.flash>high){high=bolt.flash;first=g.time;delay=bolt.delay}
    if(bolt.age>1)assert.equal(bolt.flash,0)
  }
  assert(high>.97&&ids.size===2&&delay>1.5)
  g.time=first
  setWeather(g,{sky:'Clear'})
  assert.equal(lightning(g),null)
})

function makeUniforms(){
  const u=weatherUniforms()
  for(const key of ['day','rain','snow','wet','time','powder','fog'])u[key]={value:0}
  for(const key of ['sun','tintSun','horizon','zenith'])u[key]={value:new Vector3()}
  return u
}

test('time lapse moves the storm front quickly while near-field precipitation keeps its natural speed',()=>{
  const g=world({mode:'explore'})
  setWeather(g,{minute:720,sky:'Storm',rate:60})
  const start=g.weatherFlow.slice()
  advance(g,.1)
  const drift=Math.hypot(...g.weatherMotion.drift)
  const flow=Math.hypot(...g.weatherFlow.map((v,i)=>v-start[i]))
  checkNumber(drift,1.53,.01)
  checkNumber(flow,drift*60)
})

test('survey flight clears the weather above the clouds and reduced motion suppresses lightning',()=>{
  const g=world({mode:'explore'},{...flat(),env:{temperature:.58,moisture:.41,elevation:1430}})
  const u=makeUniforms()
  g.readyAtSpawn();toggleFlight(g)
  setWeather(g,{minute:720,sky:'Storm'})
  for(let i=0;i<21*60;i++){
    g.time=i/60
    if(lightning(g)?.flash>.95)break
  }
  applyWeather(u,g,[0,0],{})
  assert(u.flash.value>.95)
  assert(u.rain.value>.98)
  assert(u.deck.value.x>1430)
  assert(u.directSun.value<.12)
  applyWeather(u,g,[0,0],{motion:false})
  assert.equal(u.flash.value,0)
  applyWeather(u,g,[0,0],{motion:true,flashMode:1})
  assert.equal(u.flash.value,0)
  assert.equal(u.steadyLights.value,1)
  assert(u.rain.value>.98&&u.storm.value>.9&&lightning(g).flash>.95)
  applyWeather(u,g,[0,0],{motion:false,flashMode:2})
  assert(u.flash.value>.95)
  assert.equal(u.steadyLights.value,0)
  g.flight.y=u.deck.value.x+670
  applyWeather(u,g,[0,0],{})
  assert.equal(u.rain.value,0)
  assert.equal(u.flash.value,0)
  assert.equal(u.storm.value,0)
  assert.equal(u.mistLevel.value,0)
  assert(u.directSun.value>.97)
  u.weatherField.value.dispose()
})

test('rain and snow both use the occupied footprint, relative to the current renderer origin',()=>{
  const g=world({mode:'explore'}),u=makeUniforms()
  const x=-7542272,z=3219968
  g.room={p:[[x+2,z],[x+9,z+1],[x+3,z+6]],box:[x+2,z,x+9,z+6],top:4.5}
  for(const sky of ['Rain','Snow']){
    setWeather(g,{minute:620,sky})
    applyWeather(u,g,[x,z],{})
    assert.equal(u.roofCount.value,3)
    assert.deepEqual(u.roofBounds.value.toArray(),[2,0,9,6])
    assert.deepEqual(u.roofEdges.value[2].toArray(),[3,6,2,0])
    assert.equal(u.roofHeight.value,4.5)
  }
  g.room=null
  applyWeather(u,g,[x,z],{})
  assert.equal(u.roofCount.value,0)
  u.weatherField.value.dispose()
})

test('the camera stays dry across split-level stairs and until it clears the open back door',()=>{
  const g=world({mode:'explore'}),u=makeUniforms()
  const house={p:[[0,0],[7,0],[7,12],[0,12]],box:[0,0,7,12],top:6}
  g.room={p:[[0,0],[7,0],[7,5],[0,5]],box:[0,0,7,5],top:4,shelter:house}
  setWeather(g,{minute:620,sky:'Rain'})
  const check=n=>{
    applyWeather(u,g,[0,0],{})
    assert.equal(u.roofCount.value,n)
    if(n)assert.deepEqual(u.roofBounds.value.toArray(),house.box)
  }
  g.p=[3,4];g.y=1
  check(4)
  g.room=null;g.p=[3,6]
  check(4)
  g.p=[3,14];g.aim={p:[3,11]}
  check(4)
  g.aim.p=[3,12.5]
  check(0)
  u.weatherField.value.dispose()
})

test('lamp halos follow the same powered fixtures at night and require no draws during the day',()=>{
  const day={value:0}
  const batch=new LampHalos({day})
  const lights=[{kind:'lamp',p:[313,11],y:5.8},{kind:'room',p:[310,11],y:3},{kind:'lamp',p:[812,21],y:5.8}]
  const tiles=[{group:{visible:true},d:{lights}}]
  batch.sync(tiles,[309,10],[256,0])
  assert(batch.visible)
  assert.equal(batch.geometry.drawRange.count,1)
  assert.equal(batch.geometry.attributes.position.getX(0),57)
  day.value=1
  batch.sync(tiles,[309,10],[256,0])
  assert.equal(batch.visible,false)
  assert.equal(batch.geometry.drawRange.count,0)
  batch.geometry.dispose()
  batch.material.dispose()
})

test('wind field stays phase-locked across rebases and every light palette remains finite',()=>{
  const g=world({mode:'explore'})
  const u=makeUniforms()
  for(const sky of skies){
    for(const minute of [0,340,420,720,1040,1140,1230]){
      setWeather(g,{minute,sky})
      const origin=[-10381952,10101888]
      applyWeather(u,g,origin,{})
      const previous=u.cloudUV.value.clone()
      applyWeather(u,g,[origin[0]+128,origin[1]-128],{})
      const shift=u.cloudUV.value.clone().sub(previous)
      checkNumber(shift.x-128/8192,Math.round(shift.x-128/8192))
      checkNumber(shift.w+128/16384,Math.round(shift.w+128/16384))
      for(const {value} of Object.values(u)){
        if(typeof value==='number')assert(Number.isFinite(value))
        if(value?.toArray)assert(value.toArray().every(Number.isFinite))
      }
      if(minute===0)assert(u.directSun.value===0)
      if(minute===720&&sky==='Storm')assert(u.directSun.value<.12)
      if(minute===720&&sky==='Clear')assert(u.directSun.value>.96)
    }
  }
  u.weatherField.value.dispose()
})

test('a deep snowpack stops drawing short grass on either side of a streaming seam',async()=>{
  const {patchBounds}=await import('../src/meadow.js')
  const {buriedAt}=await import('../src/frost.js')
  for(const quality of [1,2])for(const x of [-64,0,64]){
    assert(patchBounds(x,0,quality,0))
    assert(patchBounds(x,0,quality,buriedAt-.01))
    assert.equal(patchBounds(x,0,quality,buriedAt),null)
    const g=world({mode:'explore'})
    setWeather(g,{sky:'Snow'})
    assert.equal(patchBounds(x,0,quality,g.packSnow),null)
    setWeather(g,{sky:'Rain'})
    assert(patchBounds(x,0,quality,g.packSnow))
  }
})

test('clear midday separates a pale horizon from blue overhead light and a warmer sun',()=>{
  const g=world({mode:'explore'}),u=makeUniforms()
  setWeather(g,{minute:720,sky:'Clear'})
  applyWeather(u,g,[0,0],{})
  const {horizon:{value:rim},zenith:{value:blue},tintSun:{value:sun},cloudBase:{value:base}}=u
  assert.ok(Math.max(...rim)-Math.min(...rim)<.135)
  assert.ok(blue.z>blue.y&&blue.y>blue.x&&blue.z<rim.z)
  assert.ok(sun.x>sun.z&&base.x<rim.x&&base.z>base.x)
  const clear=u.fog.value
  setWeather(g,{minute:720,sky:'Storm'})
  applyWeather(u,g,[0,0],{})
  assert.ok(u.fog.value>clear*2)
  u.weatherField.value.dispose()
})

test('snow returns skylight to shaded faces and wet soil absorbs it without changing the sky',()=>{
  const g=world({mode:'explore'}),u=makeUniforms()
  setWeather(g,{minute:720,sky:'Clear'})
  const fill=(wet,snow)=>{
    g.wet=wet;g.packSnow=snow
    applyWeather(u,g,[0,0],{})
    return [u.groundFill.value.clone(),u.skyFill.value.clone()]
  }
  const [dry,sky]=fill(0,0),[rain,overhead]=fill(1,0),[snow]=fill(1,1)
  assert.deepEqual(overhead,sky)
  assert.ok(rain.length()<dry.length())
  assert.ok(snow.distanceTo(sky)<dry.distanceTo(sky))
  assert.deepEqual(fill(0,0),[dry,sky])
})

test('ground mist follows smoothed elevation and preserves the clear-air and street fog budgets',()=>{
  const g=world({mode:'explore'}),u=makeUniforms()
  setWeather(g,{minute:720,sky:'Mist'})
  g.weatherMotion={altitude:61,drift:[0,0]}
  const f=applyWeather(u,g,[0,0],{})
  assert.equal(u.lowMist.value.x,63.5)
  assert(f.mist>0&&u.lowMist.value.y>0&&u.lowMist.value.y<u.fog.value)
  const base=u.fog.value
  applyWeather(u,g,[-8192,8192],{})
  assert.equal(u.fog.value,base)
  assert.equal(u.lowMist.value.x,63.5)
  setWeather(g,{minute:720,sky:'Clear'})
  applyWeather(u,g,[0,0],{})
  assert.equal(u.lowMist.value.y,0)
  u.weatherField.value.dispose()
})

test('low sun under rain keeps a warm rim, cool cloud undersides and usable ground light',()=>{
  const g=world({mode:'explore'}),u=makeUniforms()
  const {sunset,sunrise}=celestial(g.seedInt,720,g.p[1])
  for(const minute of [sunrise+7,sunset-7]){
    setWeather(g,{minute,sky:'Rain',level:1})
    const sky=applyWeather(u,g,[0,0],{})
    assert.ok(sky.rain>.5)
    const rim=u.horizon.value,base=u.cloudBase.value,edge=u.cloudEdge.value
    assert.ok(rim.x-rim.z>.32,'horizon keeps its warm colour')
    assert.ok(base.z-base.x>.045&&base.y<.26,'cool storm shelf')
    assert.ok(edge.x-base.x>.4&&edge.x-edge.z>.15,'lit cloud edges')
    assert.ok(u.skyFill.value.x>.44&&u.skyFill.value.z>u.skyFill.value.x)
    assert.ok(u.directSun.value<.1,'the disc stays veiled')
  }
  for(const minute of [0,720]){
    setWeather(g,{minute,sky:'Rain'})
    applyWeather(u,g,[0,0],{})
    assert.equal(u.twilight.value,0)
    assert.ok(u.horizon.value.z>u.horizon.value.x)
  }
  u.weatherField.value.dispose()
})
