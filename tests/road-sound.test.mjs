import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {Sound} from '../src/audio.js'
import {mixDefaults} from '../src/audio-mixer.js'
import {drivingMix,trafficMix} from '../src/audio-space.js'
import {tyreMix} from '../src/road-sound.js'
import {motorReach} from '../src/vehicle-noise.js'
import {roadSamples} from '../src/road-grip.js'
import {portalLength} from '../src/road-profile.js'
import {runningGear} from '../src/coach/plan.js'
import {buildOrder,orderVehicle} from '../src/coach/catalogue.js'
import {device} from './audio-device.mjs'
import {world} from './fixture.mjs'

const read=name=>JSON.parse(readFileSync(new URL('../assets/audio/'+name+'.json',import.meta.url)))
const index=read('index')
Object.assign(index.cues,read('engines'))
const assets={index,action:'YQ==',place:'YQ==',engines:'YQ=='}
const paved={kind:'line',tags:{highway:'primary',sidewalk:'no',width:6},roadSurface:'asphalt',p:[[0,-56],[0,56]]}
const passing=m=>[...m.loops.values()].filter(v=>v.key.startsWith('passing/'))
const events=(m,id)=>[...m.voices].filter(v=>v.plan.event===id)
const labels=s=>s.captions.read()?.lines.map(r=>r.text)||[]

function setup(){
  const g=world(),ctx=device()
  const s=new Sound({...mixDefaults,mute:false,music:false,ambience:0,captionMode:2},()=>.37)
  const ready=s.attach(ctx,assets),m=s.mixer
  const v={id:'car',p:[0,0],u:[0,-1],yaw:0,y:0,model:0,hp:97,fuel:54,v:21,rpm:4510,load:.73,
    gear:3,slip:0,rough:.002,surface:'asphalt',supported:[.25,.25,.25,.25]}
  g.vehicles[v.id]=v;g.driving=v.id;g.y=g.camYaw=g.packSnow=g.wet=0
  const tile=g.space.get(v.p)
  tile.env={biome:'temperate',temperature:.51,moisture:.44}
  tile.roads.push(paved)
  function sample(x=0,z=0){
    g.p=v.p=[x,z]
    const road=roadSamples(g,v,runningGear(v))
    Object.assign(v,{roadLabel:road.label,surface:road.surface,rough:road.rough})
    return tyreMix(g,v,drivingMix(v))
  }
  const tick=t=>{
    ctx.currentTime=g.time=t
    s.update(g,true)
    assert.equal(s.warning,'')
  }
  return {g,s,v,tile,ctx,m,sample,tick,ready}
}
async function car(){
  const rig=setup()
  await rig.ready
  await rig.m.prepareEngine()
  return rig
}
const peer=(id='other')=>({p:[-5,1],y:0,yaw:Math.PI/2,speed:18,velocity:[18,0],car:{id,model:4}})

test('rolling sound follows road speed above town pace and the mapped finish without affecting AI reach',async()=>{
  const {g,v,tile,sample}=await car()
  let last
  for(const speed of [3,12,18,28,44,60]){
    v.v=speed
    const before=motorReach(g),layer=sample().hard
    if(last)assert.ok(layer.gain>last.gain&&layer.pitch>last.pitch&&layer.cut>last.cut)
    assert.equal(motorReach(g),before)
    last=layer
  }
  assert.equal(tile.roads[0].roadSurface,'asphalt')
  const readings=[]
  for(const roadSurface of ['fresh_asphalt','patched_asphalt','cobblestone']){
    const rig=await car()
    rig.tile.roads[0]={...paved,roadSurface}
    readings.push(rig.sample())
    assert.equal(rig.v.surface,'asphalt')
  }
  const [fresh,patch,cobbles]=readings
  assert.ok(fresh.hard.cut<patch.hard.cut&&patch.hard.cut<cobbles.hard.cut)
  assert.equal(fresh.loose.gain,0)
  assert.ok(cobbles.loose.gain>patch.loose.gain&&patch.loose.gain>0)
})

test('one loaded axle pair can move in and out of a verge without restarting the surviving layer',async()=>{
  const {g,v,m,sample,tick}=await car()
  sample(3)
  assert.equal(v.roadLabel,'Mixed')
  tick(0)
  const road=m.loops.get('road'),grass=m.loops.get('shoulder')
  assert.equal(road.plan.family,'tyre')
  assert.equal(grass.plan.family,'gravel')
  assert.ok(road.pan.pan.value<-.3&&grass.pan.pan.value>.3)
  for(let i=1;i<=45;i++){
    const left=i%2?.48:.02
    v.supported=[left,.5-left,left,.5-left]
    tick(i/24)
    assert.equal(road.level>grass.level,!!(i%2))
    assert.equal(m.loops.get('road'),road)
    assert.equal(m.loops.get('shoulder'),grass)
  }
  g.camYaw=Math.PI;tick(2)
  assert.ok(road.pan.pan.value>0&&grass.pan.pan.value<0)
  sample(5);tick(2.17)
  assert.equal(m.loops.get('road'),grass)
  assert.ok(!m.loops.has('shoulder')&&road.end)
  v.airborne=true;tick(2.21)
  assert.ok(!m.loops.has('road')&&grass.end)
})

test('the sheltered axle loses its spray and a water leak only hisses at wheel height',async()=>{
  const {g,v,tile,sample}=await car()
  tile.roads.push({...paved,tags:{...paved.tags,tunnel:'yes'},pass:{entrance:true},
    structure:{start:0},p:[[0,-portalLength],[0,-52]]})
  g.wet=1
  const outside=sample(0,5),half=sample(),covered=sample(0,-6)
  assert.ok(covered.hard.gain<half.hard.gain&&half.hard.gain<outside.hard.gain)
  assert.ok(covered.hard.cut<half.hard.cut&&half.hard.cut<outside.hard.cut)
  g.time=10
  const f={at:1,p:[0,-6],clock:g.clock,y:5.17}
  g.leaks=new Set([f])
  assert.equal(sample(0,-6).hard.gain,covered.hard.gain)
  f.y=.17
  assert.ok(sample(0,-6).hard.gain>covered.hard.gain)
  v.supported=[0,0,0,0]
  assert.equal(sample(0,-6),null)
})

test('airflow and chains survive power loss, while tyre contact follows lift and landing between scene ticks',async()=>{
  const {m,v,tick}=await car()
  v.chains=true;v.slip=.8
  tick(0)
  const road=m.loops.get('road'),air=m.loops.get('air'),links=m.loops.get('links')
  v.fuel=0;tick(.036)
  assert.equal(m.loops.get('road'),road)
  assert.equal(m.loops.get('air'),air)
  assert.equal(m.loops.get('links'),links)
  assert.ok(!m.loops.has('drive')&&!m.loops.has('throat'))
  assert.equal(events(m,'engineStop').length,1)
  v.airborne=true;tick(.072)
  for(const id of ['road','rubber','links'])assert.ok(!m.loops.has(id))
  assert.equal(m.loops.get('air'),air)
  v.airborne=false;tick(.122)
  assert.ok(m.loops.has('road')&&m.loops.has('links'))
  assert.equal(events(m,'engineStop').length,1)
})

test('a loose-surface slide uses a short gravel onset without chattering at the threshold',async()=>{
  const {v,m,tick}=await car()
  Object.assign(v,{surface:'gravel',slip:.83})
  tick(0)
  const onset=events(m,'skid')[0]
  assert.equal(onset.plan.family,'gravel')
  assert.ok(onset.plan.clip<.4)
  for(let i=1;i<50;i++){v.slip=i%2?.205:.225;tick(i/24)}
  assert.equal(events(m,'skid').length,1)
  v.slip=0;tick(2.2)
  v.surface='asphalt';v.slip=.89;tick(2.4)
  assert.equal(events(m,'skid').at(-1).plan.family,'skid')
})

test('exiting cuts short a starter even during decode and retains the outgoing car as the stop location',async()=>{
  for(const pending of [false,true]){
    const {s,g,m,v,ready,tick}=setup()
    if(!pending)await ready
    v.v=0;v.rpm=930;tick(0)
    if(pending)assert.ok(m.pending.some(p=>p.plan.event==='engineStart'))
    else assert.equal(events(m,'engineStart').length,1)
    g.p=[1.6,0];g.driving=null;tick(.041)
    await ready
    assert.equal(events(m,'engineStart').length,0)
    const stops=events(m,'engineStop')
    assert.equal(stops.length,1)
    assert.equal(stops[0].follow,v)
    assert.ok(stops[0].pan.pan.value<0)
    assert.equal(s.car,null)
  }
})

test('joining or leaving a driver at idle keeps one engine, while actual power loss is heard and captioned',async()=>{
  const {s,g,v,m,tick}=await car()
  v.v=0;v.rpm=925
  g.driving=null
  const driver={...peer(v.id),p:v.p,speed:0,velocity:[0,0]}
  g.peers=[driver,{...driver,passenger:v.id,car:null}];g.peer=driver
  tick(0)
  assert.equal(passing(m).length,1)
  g.passenger=v.id;tick(.31)
  assert.equal(passing(m).length,0)
  assert.ok(m.loops.has('motor'))
  assert.equal(events(m,'engineStart').length,0)
  assert.ok(!labels(s).includes('Engine starts'))
  g.passenger=null;tick(.62)
  assert.equal(passing(m).length,1)
  assert.ok(!m.loops.has('motor'))
  assert.equal(events(m,'engineStop').length,0)
  assert.ok(!labels(s).includes('Engine stops'))
  g.passenger=v.id;tick(.97)
  v.fuel=0;tick(1.3)
  assert.equal(events(m,'engineStop').length,1)
  assert.ok(labels(s).includes('Engine stops'))
  v.fuel=30;tick(2)
  assert.equal(events(m,'engineStart').length,1)
  assert.ok(labels(s).includes('Engine starts'))
})

test('muted ignition changes do not replay on return',async()=>{
  for(const key of ['mute','effects','volume']){
    const {s,v,m,tick}=await car()
    tick(0)
    const before=s.opts[key]
    s.opts[key]=key==='mute'?true:0;s.volume()
    v.fuel=0;tick(.23)
    s.opts[key]=before;s.volume();tick(.51)
    assert.equal(events(m,'engineStop').length,0)
    assert.ok(m.loops.has('road')&&!m.loops.has('drive'))
    assert.ok(labels(s).includes('Engine stops'))
  }
})

test('a late device or effects slider cannot revive an old starter',async()=>{
  const {g,v}=setup()
  v.v=0;v.rpm=925
  const s=new Sound({...mixDefaults,mute:true,volume:.7,music:false},()=>.37)
  s.update(g,true)
  const ctx=device()
  s.opts.mute=false
  await s.attach(ctx,assets)
  const m=s.mixer
  await m.prepareEngine()
  s.update(g,true)
  assert.equal(events(m,'engineStart').length,0)
  assert.ok(m.loops.has('motor'))
  g.driving=null;ctx.currentTime=.25;s.update(g,true)
  g.driving=v.id;ctx.currentTime=.9;s.update(g,true)
  assert.equal(events(m,'engineStart').length,1)
  s.opts.effects=0;s.volume()
  v.fuel=0;ctx.currentTime=1.07;s.update(g,true)
  s.opts.effects=.9;s.volume();ctx.currentTime=1.2;s.update(g,true)
  assert.ok(!events(m,'engineStart').length&&!events(m,'engineStop').length)
  assert.ok(!m.loops.has('motor'))
})

test('a remote driver remains one moving offscreen source on both sides of a fast pass',async()=>{
  const {s,g,m,tick}=await car()
  g.driving=null
  const driver=peer()
  g.peer=driver
  tick(0)
  const [voice]=passing(m),rate=voice.source.playbackRate.value
  assert.ok(voice.pan.pan.value<0)
  assert.equal(voice.plan.family,'exhaust')
  assert.equal(voice.plan.index,4)
  driver.p=[5,1];tick(.035)
  assert.equal(s.last,0)
  assert.equal(passing(m)[0],voice)
  assert.ok(voice.pan.pan.value>0&&voice.source.playbackRate.value<rate)
  g.camYaw=Math.PI;tick(.071)
  assert.ok(voice.pan.pan.value<0)
  g.peers=[driver,driver,{...driver,passenger:driver.car.id,car:null}]
  tick(.12)
  assert.equal(passing(m).length,1)
  g.peers=[];g.peer=null;tick(.156)
  assert.equal(passing(m).length,0)
  assert.ok(voice.source.stopped>.156&&voice.source.stopped<.3)
})

test('a busy convoy preserves three independent playheads until a clearly nearer car arrives',async()=>{
  const {m,g,tick}=await car()
  g.driving=null
  const fleet=g.traffic.cars
  for(let i=0;i<30;i++)fleet.set(i,{id:i,p:[0,-6-i*.17],v:17,u:[0,1],y:0,model:4})
  tick(0)
  const original=passing(m)
  assert.equal(original.length,3)
  assert.equal(new Set(original.map(v=>v.source.offset)).size,3)
  assert.ok(original.every(v=>v.source.offset>=v.source.loopStart&&v.source.offset<v.source.loopEnd))
  for(let i=1;i<=30;i++){
    fleet.get(3).p[1]=i%2?-6.26:-6.54
    tick(i/24)
    const fleetVoices=passing(m)
    assert.equal(fleetVoices.length,3)
    assert.ok(fleetVoices.every((v,i)=>v===original[i]))
  }
  fleet.get(3).p=[0,-1.44];tick(1.39)
  assert.equal(passing(m).length,3)
  assert.ok(m.loops.has('passing/3'))
  assert.equal(original.filter(v=>v.end).length,1)
})

test('paused, unseated, stopped, out-of-range and shared poses cannot manufacture a second motor',async()=>{
  const {g}=await car()
  const driver=peer()
  g.driving=null;g.peer=driver
  for(const state of [{dead:true},{paused:true},{passenger:'other'},{p:[52,0]},{y:-15},
    {car:{...driver.car,board:{exit:true}}},{speed:0,car:{...driver.car,board:{seated:.24}}}]){
    g.peer={...driver,...state}
    assert.equal(trafficMix(g).length,0)
  }
  g.peer=driver
  g.traffic.cars.set('other',{id:'other',p:[4,0],y:0,v:17,u:[0,1]})
  assert.equal(trafficMix(g).length,1)
  g.serverReplica=true;g.vehicles.other={id:'other',hp:0,fuel:20}
  assert.equal(trafficMix(g)[0].kind,'rolling')
  driver.speed=0
  assert.equal(trafficMix(g).length,0)
  g.passenger='other';driver.speed=20
  assert.equal(trafficMix(g).length,0)
})

test('passing bicycles and battery bikes avoid combustion sounds, including the common-bank fallback',async()=>{
  const {s,g,m,ready,tick}=setup()
  await ready
  g.driving=null;g.peer=peer()
  g.peer.car=orderVehicle(buildOrder('Windward','fixed'))
  tick(0)
  assert.equal(passing(m)[0].plan.family,'tyre')
  g.peer.car=orderVehicle(buildOrder('Windward','electric'))
  tick(.16)
  assert.equal(passing(m)[0].plan.family,'tyre')
  await m.prepareEngine()
  tick(.31)
  assert.equal(passing(m)[0].plan.family,'whine')
  assert.equal(s.warning,'')
})
