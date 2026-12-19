// Optional developer reference mix. Run from a scratch folder containing
// node-web-audio-api. It is never an input to a game build.
import {readFileSync,writeFileSync} from 'node:fs'
import {createRequire} from 'node:module'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {Sound} from '../../src/audio.js'
import {mixDefaults} from '../../src/audio-mixer.js'
import {setWeather,lightning} from '../../src/climate.js'
import {world,flat,input} from '../../tests/fixture.mjs'
import {infected,MAX_INFECTED} from '../../src/horde.js'

const {OfflineAudioContext}=await import(pathToFileURL(createRequire(resolve('package.json')).resolve('node-web-audio-api')))
globalThis.OfflineAudioContext=OfflineAudioContext
const motors=process.argv.includes('--cars')
const rate=48000,seconds=36,hz=motors?50:25
const output=new OfflineAudioContext(2,rate*seconds,rate)
const clock=new Proxy(output,{get(obj,key){
  // Offline contexts pause processing between scheduled updates. The
  // director sees an uninterrupted clock while each frame is assembled.
  if(key==='state')return 'running'
  const value=obj[key]
  return typeof value==='function'?value.bind(obj):value
}})
let seed=8814
const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296)
const data=name=>readFileSync(new URL('../../assets/audio/'+name,import.meta.url))
const assets={index:JSON.parse(data('index.json')),action:data('action.mp3').toString('base64'),place:data('place.mp3').toString('base64')}
Object.assign(assets.index.cues,JSON.parse(data('engines.json')))
assets.engines=data('engines.mp3').toString('base64')
Object.assign(assets.index.cues,JSON.parse(data('calls.json')))
assets.calls=data('calls.mp3').toString('base64')
const settings={...mixDefaults,volume:1,music:!motors,mute:false}
const sound=new Sound(settings,random)
await sound.attach(clock,assets)
await sound.mixer.prepareEngine()
if(sound.mixer.missing.size)throw Error('Audio bank unavailable')
const g=world({mode:'explore',testKit:false})
g.readyAtSpawn()
g.p=[0,0];g.y=0;g.enemies=[];g.vehicles.test={id:'test',model:0,fuel:63,hp:99,v:0}
g.space.get(g.p).env={biome:'forest',temperature:.61,moisture:.6}
setWeather(g,{minute:558,sky:'Clear'})
const crowd=Array.from({length:MAX_INFECTED},(_,i)=>infected('tour/'+i,[0,0],i,true))
const car=g.vehicles.test
const emit=(name,p,amp,y,source)=>sound.play(name,g,p,amp,y,source)
const actors={}
function steps(a,period,count,name){
  for(let i=0;i<count;i++)actors[(a+i*period).toFixed(2)]=()=>emit(name,[i%2?.19:-.19,.02],.914)
}
steps(1.1,.414,7,'grass')
steps(4.4,.437,4,'floor')
steps(13.9,.356,6,'splash')
steps(21.2,.304,6,'splash')
Object.assign(actors,{
  '.53':()=>sound.play('ui'),
  '1.00':()=>{g.speed=2.7},
  '3.85':()=>emit('door',[.81,-.93]),
  '4.31':()=>{g.room={id:'cabin'}},
  '5.91':()=>{g.speed=0},
  '6.06':()=>emit('pack'),
  '6.57':()=>emit('take',null,1,undefined,{item:'water'}),
  '6.96':()=>{g.equip.back='satchel';emit('wear')},
  '7.34':()=>emit('packClose'),
  '7.77':()=>emit('drink'),
  '8.84':()=>setWeather(g,{sky:'Storm'}),
  '11.28':()=>emit('radio'),
  '11.98':()=>emit('windowKnock',[-1.6,-1.3],.85,1.34),
  '12.19':()=>emit('groan',[-2.7,-2.3]),
  '12.83':()=>emit('shatter',[-1.6,-1.3],.82,1.34),
  '13.41':()=>{g.room=null;g.speed=4.6;emit('doorShut',[1,.8])},
  '14.52':()=>{g.enemies=crowd},
  '15.96':()=>emit('warning',[-2.3,-1.4]),
  '16.33':()=>emit('swing'),
  '16.47':()=>emit('strike',[-.48,-1.4]),
  '16.91':()=>emit('swing'),
  '17.08':()=>emit('heavy',[.46,-1.1]),
  '17.33':()=>emit('bodyFall',[.62,-1.8]),
  '17.68':()=>emit('warning',[1.84,.72]),
  '18.03':()=>emit('guard',[1.27,-.76]),
  '18.53':()=>{g.health=27;g.stamina=28;emit('hurt')},
  '19.05':()=>emit('sword'),
  '19.21':()=>emit('clang',[.56,-1.04]),
  '19.81':()=>emit('warden'),
  '20.02':()=>emit('hit',[-2.6,-2.8]),
  '20.54':()=>emit('burst'),
  '20.66':()=>emit('burst'),
  '20.79':()=>emit('burst'),
  '21.21':()=>emit('falcon'),
  '22.09':()=>emit('throw'),
  '22.72':()=>emit('comet'),
  '23.18':()=>emit('boom',[3.2,-7.2]),
  '23.55':()=>{g.enemies=[];g.health=78;g.stamina=74},
  '24.72':()=>emit('carOpen'),
  '25.33':()=>{g.driving=car.id;car.rpm=880;emit('carClose')},
  '27.46':()=>emit('shift'),
  '27.81':()=>emit('horn',null,.81),
  '28.36':()=>emit('shift'),
  '28.54':()=>emit('runover',[.6,-2.1]),
  '29.72':()=>emit('suspension'),
  '30.79':()=>{g.driving=null;g.speed=0;emit('carClose');setWeather(g,{minute:1324,sky:'Clear'})},
  '31.43':()=>{g.structures=[{type:'fire',until:g.clock+100,y:0,p:[-1.29,.32]}];emit('kindle')},
  '33.56':()=>emit('page')
})

let peakVoices=0,peakLoops=0,prev=-1
// A/B listening test using the actual powertrain. Exercise four cars on
// the same road with identical controls, first in chase, then in the cab.
let lane,section=-1
function audition(t){
  const next=Math.floor(t/9),at=t%9
  if(section!==next){
    section=next
    const model=[4,2,5,9][section],id='road'+model
    lane=world({mode:'explore',testKit:false})
    for(let i=-1;i<=1;i++)for(let j=1;j>=-4;j--)if(i||j)lane.integrate(flat(i,j))
    setWeather(lane,{minute:558,sky:'Clear'})
    lane.driving=id
    lane.vehicles[id]={id,model,p:[0,0],u:[0,-1],v:0,y:0,yaw:0,hp:100,fuel:96}
    lane.cockpit=section>=2
    lane.reindex()
    lane.sound=(...args)=>emitCar(lane,...args)
  }
  lane.time=t;lane.tick++
  if(at<8.35){
    lane.motor({...input,w:at>1.46&&at<5.32,s:at>5.93&&lane.vehicles[lane.driving].v>.42,d:at>5.81&&at<6.47,
      jump:at>6.02&&at<6.42||at>6.5&&lane.vehicles[lane.driving].v<=.42},1/hz)
    if(at>5.515&&at<5.535)console.log('Model',lane.vehicles[lane.driving].model,'reached',Math.round(lane.speed*3.6),'km/h')
  }
  // Lower the fader before changing cars, never cut a loop mid-period.
  settings.volume=clampFade(Math.min(at/.09,(9-at)/.61))
  sound.volume()
  sound.update(lane,true)
  peakVoices=Math.max(peakVoices,sound.mixer.voices.size)
  peakLoops=Math.max(peakLoops,sound.mixer.loops.size)
}
function emitCar(game,name,p,amp,y,source){sound.play(name,game,p,amp,y,source)}
function frame(t){
  if(motors)return audition(t)
  const intro=t<.923
  // Start the in-game clock early enough to hear the seeded bolt at 10 s.
  g.time=t+strike-10
  if(g.enemies.length){
    let contacts=0
    for(const [i,z] of g.enemies.entries()){
      const arc=i*2.39996+t*.137
      const range=Math.max(1.34,12.7-(t-14.5)*4.01)+i*.176
      z.p=[Math.cos(arc)*range,Math.sin(arc)*range]
      z.speed=range>1.94?4.8:.58
      if(range<5)contacts++
    }
    g.horde.pressure=contacts
  }else g.horde.pressure=0
  if(g.driving){
    // Script the new chassis telemetry, including upshifts, a slide and
    // the change from a wet road onto the gravel shoulder.
    car.v=Math.max(0,Math.min(21,(t-26.41)*9.76,(30.54-t)*13.52))
    car.load=+(t>26.41&&t<28.77)
    car.gear=t<27.46?1:t<28.36?2:3
    car.rpm=874+car.load*440+car.v*[0,497,285,205][car.gear]
    car.handbrake=t>28.81&&t<29.44
    car.slip=car.handbrake?.973:0
    car.lateral=car.handbrake?4.8:0
    car.surface=t<29.44?'asphalt':'gravel'
    g.speed=car.v
  }
  for(const [timestamp,act] of Object.entries(actors))if(+timestamp>prev&&+timestamp<=t)act()
  sound.update(intro?null:g,!intro)
  if(t>=34.36){
    settings.volume=clampFade((35.89-t)/1.53)
    sound.volume()
  }
  peakVoices=Math.max(peakVoices,sound.mixer.voices.size)
  peakLoops=Math.max(peakLoops,sound.mixer.loops.size)
  prev=t
}
function clampFade(x){return Math.min(1,Math.max(0,x))**1.42}
let strike=0
for(let i=10;i<42;i+=.015){
  const b=lightning({...g,time:i},1)
  if(b&&b.age>b.delay&&b.age<b.delay+.04){strike=i;break}
}
if(!strike)throw Error('No weather cue')
frame(0)
const tasks=[]
for(let i=1;i<seconds*hz;i++){
  tasks.push(output.suspend(i/hz).then(()=>{frame(output.currentTime);return output.resume()}))
}
const audio=await output.startRendering()
await Promise.all(tasks)
if(audio.length!==rate*seconds)throw Error('Incomplete audio')
const bytes=Buffer.alloc(44+audio.length*4)
bytes.write('RIFF',0);bytes.writeUInt32LE(bytes.length-8,4);bytes.write('WAVEfmt ',8)
bytes.writeUInt32LE(16,16);bytes.writeUInt16LE(1,20);bytes.writeUInt16LE(2,22)
bytes.writeUInt32LE(rate,24);bytes.writeUInt32LE(rate*4,28)
bytes.writeUInt16LE(4,32);bytes.writeUInt16LE(16,34);bytes.write('data',36);bytes.writeUInt32LE(bytes.length-44,40)
let peak=0,energy=0
for(let c=0;c<2;c++){
  const x=audio.getChannelData(c)
  for(let i=0;i<x.length;i++){
    if(!Number.isFinite(x[i])||Math.abs(x[i])>=1)throw Error('Bad sample at '+i)
    peak=Math.max(peak,Math.abs(x[i]))
    energy+=x[i]**2
    bytes.writeInt16LE(Math.round(x[i]*32767),44+4*i+2*c)
  }
}
console.log({seconds,peakVoices,peakLoops,peakDB:20*Math.log10(peak),rmsDB:10*Math.log10(energy/(2*audio.length))})
writeFileSync(process.argv[2]||'tour.wav',bytes)
