import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {Sound} from '../src/audio.js'
import {Mixer,mixDefaults,syncOffset,region} from '../src/audio-mixer.js'
import {planCue,cues,variation,channelOf,actionLimit,loopLimit,victim} from '../src/audio-cues.js'
import {centre,spatial,closestThreats,shore,hearth,drivingMix} from '../src/audio-space.js'
import {gunIds} from '../src/field-kit.js'
import {world} from './fixture.mjs'
import {MAX_INFECTED,infected} from '../src/horde.js'
import {setWeather} from '../src/climate.js'

const src=new URL('../src/',import.meta.url)
const asset=name=>readFileSync(new URL('../assets/audio/'+name,import.meta.url))
const index=JSON.parse(asset('index.json'))
const fakeSettings=()=>({...mixDefaults,volume:.5,mute:false,music:true})
const random=()=>.48

test('every emitted game cue has a named recording and a valid mix plan',()=>{
  const used=new Set([...gunIds,'parry','guard','grass','snow','splash','floor','roof','climb',
    'strike','heavy','shove','aimIn','aimOut','eat','drink','refill','carOpen','carClose','doorShut',
    'dodge','landing','drop','pour','stow','take','wear','equip','warning','bodyFall','build'])
  for(const name of readdirSync(src)){
    if(!name.endsWith('.js'))continue
    const js=readFileSync(new URL(name,src),'utf8')
    for(const hit of js.matchAll(/\b(?:sound|audio\.play)(?:\?\.)?\(\s*'([^']+)'/g))used.add(hit[1])
  }
  for(const name of used)assert(Object.hasOwn(cues,name),name)
  for(const name of Object.keys(cues)){
    const q=planCue(name,{},centre,1,random)
    assert(index.cues[q.family]?.length,name+' · '+q.family)
    assert(q.priority>0&&q.priority<=10&&q.spacing>0&&q.rate>0&&q.gain>0,name)
    assert(Object.hasOwn(mixDefaults,channelOf(name)))
  }
  assert.equal(planCue('wat',{},centre,1),null)
  assert.equal(planCue('splash',{swimming:true},centre,1).family,'swim')
  assert.equal(planCue('hurt',{outfit:'female-mechanic'},centre,1).family,'hurtF')
  assert.equal(planCue('pursuit',{packSnow:.76},centre,1).family,'snow')
})

test('banks have continuous guard bands, source credits and independently addressable variations',()=>{
  const sets=Object.values(index.cues).flat()
  assert(sets.length>=210)
  assert.equal(index.rate,32000)
  for(const name of ['action','place']){
    const raw=asset(name+'.mp3')
    assert.equal(raw.subarray(0,3).toString(),'ID3')
    assert(raw.length<1500000)
    const rows=sets.filter(a=>a[0]===name).sort((a,b)=>a[1]-b[1])
    let end=index.marker
    for(const [,start,length] of rows){
      assert(start-end>=index.rate*.04)
      assert(length>0)
      end=start+length
    }
    assert(end/index.rate<160)
  }
  for(const family of ['grass','pave','wet','snow','roof','floor','groan','warning']){
    assert(index.cues[family].length>=6)
    const last=index.cues[family].length-1
    for(let previous=0;previous<=last;previous++){
      for(const r of [0,.25,.5,.749,.99])assert.notEqual(variation(last+1,previous,()=>r),previous)
    }
  }
  const refs=JSON.parse(readFileSync(new URL('../tools/audio/sources.json',import.meta.url),'utf8'))
  const credits=asset('credits.txt').toString()
  const files=new Set()
  for(const source of refs){
    assert.equal(source.license,'CC0-1.0')
    assert(credits.includes(source.source)&&credits.includes(source.credit))
    for(const item of source.files){
      assert(!files.has(item.id));files.add(item.id)
      assert.match(item.sha256,/^[0-9a-f]{64}$/)
    }
  }
  assert(files.size>=180)
})

test('the sync marker compensates for encoder delay and resampling',()=>{
  for(const rate of [32000,44100,48000,96000]){
    const shift=.027
    const data=new Float32Array(rate)
    const at=Math.round((index.marker/index.rate+shift)*rate)
    data[at]=1
    const audio={sampleRate:rate,duration:150,getChannelData:()=>data}
    const delta=syncOffset(audio,index)
    assert(Math.abs(delta-shift)<1/rate)
    const banks=new Map([['action',{audio,shift:delta}]])
    const clip=region(index,banks,'step')||region(index,banks,'pave')
    assert(Math.abs(clip.offset-index.cues.pave[0][1]/index.rate-shift)<1/rate)
    assert.equal(region(index,banks,'rain'),undefined)
    audio.duration=.2
    assert.equal(region(index,banks,'pave'),undefined)
  }
})

test('relative position separates front, rear, floors, walls, open doors and the cabin',()=>{
  const g=world()
  g.y=0
  const front=spatial(g,[0,-4]),rear=spatial(g,[0,4])
  assert(front.cutoff>rear.cutoff)
  assert(spatial(g,[4,0]).pan>0&&spatial(g,[-4,0]).pan<0)
  g.camYaw=Math.PI
  assert(spatial(g,[4,0]).pan<0)
  g.camYaw=0
  const above=spatial(g,[0,-2],3.27),below=spatial(g,[0,-2],-3.27)
  assert(above.cutoff<front.cutoff&&below.cutoff<above.cutoff)
  assert(spatial(g,[0,-20]).gain<front.gain)
  g.driving='c'
  assert(spatial(g,[0,-4]).gain<front.gain)
  g.driving=null
  let blocked=true
  g.space.cast=()=>blocked?.421:1
  const door=spatial(g,[0,-4]),warning=spatial(g,[0,-4],0,true)
  assert(door.obstructed&&door.gain<warning.gain&&warning.cutoff>door.cutoff)
  blocked=false
  assert.equal(spatial(g,[0,-4]).gain,front.gain)
  assert.equal(spatial(g,g.p),centre)
})

test('a 250-actor crowd uses the closest voice per side and a moving contact',()=>{
  const g=world()
  g.enemies=Array.from({length:MAX_INFECTED},(_,i)=>infected('audio/'+i,[5+i%21,0],i,true))
  g.enemies[6].p=[-2.3,0];g.enemies[1].p=[1.3,0];g.enemies[31].p=[1.5,0]
  g.enemies[31].speed=4
  g.enemies[2].p=[.25,0];g.enemies[2].hp=0
  const q=closestThreats(g)
  assert.equal(q.left,g.enemies[6]);assert.equal(q.right,g.enemies[1])
  assert.equal(q.moving,g.enemies[31]);assert.equal(q.count,249)
  g.camYaw=Math.PI
  assert.equal(closestThreats(g).left,g.enemies[1])
  const local=planCue('roof',g,centre,1),remote=planCue('roof',g,spatial(g,[2.3,0]),1)
  assert(local.priority>remote.priority&&local.key!==remote.key)
})

test('world sounds depend on the running vehicle, local water, and a live fire',()=>{
  const v={id:'A',hp:100,fuel:3,v:0,model:1}
  const parked=drivingMix(v)
  const moving=drivingMix({...v,v:14})
  assert(parked.rate<moving.rate&&moving.rate<2.8)
  assert(!parked.road&&moving.road>.12)
  assert.equal(drivingMix({...v,fuel:0}),null)
  assert(drivingMix({...v,v:9,brake:true}).skid)
  assert(!drivingMix({...v,v:-2,brake:true}).skid)
  const g=world()
  assert.equal(shore(g),null)
  g.space.get=()=>({shore:true});g.space.water=p=>p[0]>6
  assert(shore(g).p[0]>6&&shore(g).gain<1)
  g.swimming=true
  assert.equal(shore(g).gain,1)
  g.structures=[{type:'fire',until:g.clock-1,p:[1,0]},{type:'fire',until:g.clock+25,p:[4,2]}]
  assert.equal(hearth(g),g.structures[1])
})

// The graph mock exercises scheduling and lifecycle deterministically in
// Node. tools/audio/listen.mjs is the separate full PCM rendering check.
function audioContext(){
  const param=()=>({value:0,setTargetAtTime(x){assert(Number.isFinite(x));this.value=x},cancelScheduledValues(){}})
  const gain=()=>({gain:param(),connect(node){return node},disconnect(){}})
  return {
    currentTime:0,state:'running',sampleRate:32000,destination:{},
    createGain:gain,
    createWaveShaper:gain,
    createBiquadFilter:()=>({...gain(),frequency:param(),Q:param()}),
    createStereoPanner:()=>({...gain(),pan:param()}),
    createConvolver:gain,
    createBuffer:(ch,n)=>({getChannelData:()=>new Float32Array(n)}),
    createBufferSource:()=>({...gain(),playbackRate:param(),start(t,offset,duration){
      assert(t>=0&&offset>0)
      if(this.loop)assert(this.loopEnd>this.loopStart)
      else assert(duration>0)
    },stop(){this.onended?.()}}),
    createDynamicsCompressor:()=>({...gain(),ratio:param(),threshold:param(),knee:param(),attack:param(),release:param()}),
    async decodeAudioData(){return {sampleRate:32000,duration:160,getChannelData:()=>new Float32Array(11000)}},
    async resume(){this.state='running'},async suspend(){this.state='suspended'}
  }
}
const banks={index,action:'YQ==',place:'YQ=='}

test('voices have hard admission limits, critical priority, independent controls and a mute path',async()=>{
  const ctx=audioContext(),opts=fakeSettings(),m=new Mixer(ctx,opts,banks,random)
  await m.ready
  const warning=planCue('warning',{},centre,1),bird=planCue('bird',{},centre,1)
  for(let i=0;i<actionLimit;i++)assert(m.play(warning))
  assert(!m.play(bird))
  assert.equal(m.voices.size,actionLimit)
  assert(!victim(m.voices,1))
  assert(m.play(planCue('hurt',{},centre,1)))
  assert.equal(m.voices.size,actionLimit)
  m.begin()
  for(let i=0;i<100;i++)m.loop('west'+i,'wind',.15)
  assert.equal(m.loops.size,loopLimit)
  m.begin();m.finish();assert.equal(m.loops.size,0)
  opts.ambience=.23;opts.interface=.64;opts.score=.42;opts.music=false
  m.volume();assert.equal(m.bus.ambience.gain.value,.23)
  assert.equal(m.bus.interface.gain.value,.64);assert.equal(m.bus.score.gain.value,0)
  opts.mute=true;m.volume()
  assert.equal(m.master.gain.value,0);assert.equal(m.voices.size,0);assert(!m.play(warning))
  opts.mute=false;opts.music=true;m.volume()
  assert.equal(m.bus.score.gain.value,.42);assert(m.play(bird))
  m.dispose()
})

test('title, outdoor storm, shelter, vehicle and pause transition without duplicate loops or thunder',async()=>{
  const ctx=audioContext(),s=new Sound(fakeSettings(),random)
  await s.attach(ctx,banks)
  const g=world({mode:'explore'})
  g.readyAtSpawn()
  setWeather(g,{sky:'Storm'})
  s.update(null,false);assert(s.mixer.loops.has('west'))
  ctx.currentTime=.3;s.update(g,true)
  assert(s.mixer.loops.has('rainL'))
  g.room={id:'house'}
  ctx.currentTime=.5;s.update(g,true)
  assert(s.mixer.loops.has('roofRain'))
  const air={rain:.64,above:0,wind:[2,4],bolt:{bearing:1,age:2.31,delay:2,id:302},storm:.96}
  const thunder=()=>[...s.mixer.voices].filter(v=>v.plan.event==='thunder').length
  ctx.currentTime=1;s.environment(g,1,air);const first=thunder()
  assert(first>=1)
  ctx.currentTime=3;s.environment(g,3,air);assert.equal(thunder(),first)
  g.room=null;g.driving='car';g.vehicles.car={hp:48,fuel:36,v:11,model:2,id:'car'}
  ctx.currentTime=4;s.update(g,true)
  const motor=s.mixer.loops.get('motor')
  assert(motor&&s.mixer.loops.has('road'))
  ctx.currentTime=6;s.update(g,true);assert.equal(s.mixer.loops.get('motor'),motor)
  s.update(g,false)
  assert(!s.mixer.loops.has('motor'));assert(!s.mixer.loops.has('rainL'));assert.equal(thunder(),0)
  s.active(false);s.active(false)
  assert.equal(s.mixer.voices.size+s.mixer.loops.size,0)
  assert(!s.play('step',g))
  s.active(true);s.update(g,true)
  assert(s.mixer.loops.has('road'))
})

test('a missing codec or bank leaves the other bus and simulation available',async()=>{
  const ctx=audioContext(),s=new Sound(fakeSettings())
  await s.attach(ctx,{...banks,action:'!!'})
  assert(s.mixer.missing.has('action'))
  assert(!s.play('ui'))
  assert(s.play('bird',world()))
  assert(!s.play('unknown'))
})
