import test from 'node:test'
import {buildOrder,orderVehicle} from '../src/coach/catalogue.js'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync} from 'node:fs'
import {spokenLine,orders,attackOrder,callRaidLine} from '../src/raid-lines.js'
import {Sound} from '../src/audio.js'
import {Mixer,mixDefaults,syncOffset,region} from '../src/audio-mixer.js'
import {planCue,cues,variation,channelOf,actionLimit,loopLimit,victim,handling} from '../src/audio-cues.js'
import {centre,spatial,distant,closestThreats,shore,hearth,drivingMix} from '../src/audio-space.js'
import {habitat,opening,roomSource,wildlife} from '../src/audio-field.js'
import {paneKey} from '../src/windows.js'
import {gunIds} from '../src/field-kit.js'
import {world,flat} from './fixture.mjs'
import {MAX_INFECTED,infected} from '../src/horde.js'
import {setWeather} from '../src/climate.js'

const src=new URL('../src/',import.meta.url)
const asset=name=>readFileSync(new URL('../assets/audio/'+name,import.meta.url))
const index=JSON.parse(asset('index.json'))
Object.assign(index.cues,JSON.parse(asset('wildlife.json')),JSON.parse(asset('calls.json')))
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
  assert(sets.length>=272)
  assert.equal(index.rate,32000)
  for(const name of ['action','place','wildlife','calls']){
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
      this.duration=duration;this.offset=offset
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

test('a centre hub thumps down the middle and paired tyres keep their own side',async()=>{
  const s=new Sound(fakeSettings(),random),ctx=audioContext()
  await s.attach(ctx,banks)
  for(const key of ['trike','sedan'])for(const i of [0,1,2,3]){
    const car={...orderVehicle(buildOrder('Ridge',key,2)),flats:[0,0,0,0]}
    car.flats[i]=1
    const g={p:[0,0],y:0,time:ctx.currentTime,camYaw:0,driving:car.id,vehicles:{[car.id]:car}}
    assert(s.play('flatBeat',g,g.p,.6))
    const pan=[...s.mixer.voices].at(-1).pan.pan.value
    assert.equal(Math.sign(pan),key==='trike'&&i>=2?0:i%2?1:-1)
    ctx.currentTime+=.5
  }
})

test('patrol signals use three short directional patterns within the original effects bank',async()=>{
  const s=new Sound(fakeSettings(),random),ctx=audioContext(),heights=[]
  await s.attach(ctx,banks)
  const g={p:[0,0],y:4,time:0,camYaw:0,raids:{},space:{cast(_p,_ear,_to,y){heights.push(y);return .7}}}
  g.sound=(event,...args)=>s.play(event,g,...args)
  const a={p:[-5,-4],y:7.3,hp:90}
  const played=kind=>{
    const before=s.mixer.voices.size
    assert.ok(callRaidLine(g,a,kind))
    const added=[...s.mixer.voices].slice(before)
    assert.equal(added.length,2)
    for(const v of added){
      assert.equal(v.follow,null)
      assert.equal(v.channel,'effects')
      assert.ok(v.pan.pan.value<0)
      assert.ok(v.priority<7)
      assert.ok(v.filter.frequency.value<1300)
    }
    g.time=ctx.currentTime+=3.3
    return added
  }
  const [investigate,gear]=played('investigate')
  const [search,answer]=played('search')
  const [back,cloth]=played('return')
  assert.equal(gear.plan.family,'gear')
  assert.equal(cloth.plan.family,'cloth')
  const take=region(index,s.mixer.banks,'call')
  for(const note of [investigate,search,answer,back]){
    assert.equal(note.plan.family,'call')
    assert.ok(note.source.offset>=take.offset)
    assert.ok(note.source.offset+note.source.duration<=take.offset+take.duration)
  }
  assert.ok(search.source.duration<investigate.source.duration)
  assert.ok(answer.start>search.start+search.source.duration/search.plan.rate)
  assert.ok(answer.plan.rate>search.plan.rate)
  assert.equal(back.source.offset,take.offset+.32)
  assert.ok(back.source.duration>investigate.source.duration)
  assert.deepEqual(heights,[8.51,8.51,8.51])
  assert.ok(s.play('call',g))
  assert.ok(s.play('raidWarning',g,a.p,1,a.y))
  s.opts.effects=0
  assert.equal(s.play('raidReturn',g,a.p,1,a.y),false)
  s.mixer.dispose()
})

test('a human challenge sounds twice through a door and escalates independently of the player whistle',async()=>{
  const s=new Sound(fakeSettings(),random),ctx=audioContext(),heights=[]
  await s.attach(ctx,banks)
  const g={p:[0,0],y:4,camYaw:0,space:{cast(from,ear,to,source){heights.push(source);return .73}}}
  const p=[0,-8]
  assert(s.play('call',g))
  assert(s.play('raidWarning',g,p,1,4))
  assert(!s.play('raidWarning',g,p,1,4))
  const calls=[...s.mixer.voices].filter(v=>v.plan.family==='call')
  assert.equal(calls.length,3)
  const [own,first,second]=calls
  assert(own.source.duration>1)
  assert.equal(first.source.duration,.27)
  assert.equal(second.source.duration,.27)
  assert(second.start>first.start+first.source.duration/first.plan.rate)
  assert(first.plan.rate<second.plan.rate)
  assert(first.priority>=9&&first.filter.frequency.value>=2540)
  assert.deepEqual(heights,[5.21])
  assert(s.play('raidHostile',g,p,1,4))
  const [rack,blast]=[...s.mixer.voices].slice(-2)
  assert.equal(rack.plan.family,'rack')
  assert.equal(blast.plan.family,'call')
  assert(blast.plan.rate>second.plan.rate)
  s.mixer.dispose()
})

test('every house order matches an offline voice and its direction, with a fallback on old banks',async()=>{
  const p=[4,-5],g={p:[0,0],y:0,camYaw:0,space:{cast:()=>.52}}
  assert.equal(spokenLine('unrecognised'),undefined)
  for(const text of [...orders,attackOrder]){
    const family=spokenLine(text)
    assert.ok(index.cues[family].length>0)
    assert.ok(index.cues[family].every(([name])=>name==='calls'))
    for(const v of [true,false]){
      const ctx=audioContext(),s=new Sound(fakeSettings(),random)
      await s.attach(ctx,v?{...banks,calls:'YQ=='}:banks)
      const event=text===attackOrder?'raidHostile':'raidWarning'
      assert.ok(s.play(event,g,p,1,0,{line:text}))
      const voices=[...s.mixer.voices]
      const spoken=voices.find(a=>a.plan.family===family)
      assert.equal(!!spoken,v)
      if(v){
        assert.ok(spoken.priority>=9)
        assert.ok(spoken.source.duration>.72&&spoken.source.duration<1.85)
        assert.ok(spoken.pan.pan.value>0)
        assert.ok(spoken.filter.frequency.value>=2500)
        assert.equal(spoken.follow,null)
        assert.ok(spoken.start>voices[0].start)
      }else assert.ok(voices.some(a=>a.plan.family==='call'))
      s.mixer.dispose()
    }
  }
})

test('moving getaway horns wait behind the loading cover, then follow one car across both notes',async()=>{
  const s=new Sound(fakeSettings(),random),ctx=audioContext(),g=world()
  g.readyAtSpawn()
  await s.attach(ctx,banks)
  const car={id:'street/4',getaway:true,driverHP:100,p:[9,-6],y:0,v:16,u:[-1,0],model:1}
  g.camYaw=0;g.p=[0,0];g.traffic.cars.set(car.id,car)
  const horns=()=>[...s.mixer.voices].filter(v=>v.plan.family==='horn')
  s.play('getawayHorn',g,car.p,1,car.y,car)
  s.update(g,false)
  assert.equal(horns().length,0)
  ctx.currentTime=.4;s.update(g,true)
  assert.equal(horns().length,2)
  const [tap,long]=horns()
  assert.equal(tap.follow,car);assert.equal(long.follow,car)
  assert(tap.source.duration<.2&&long.source.duration>.7)
  assert(long.start>tap.start+tap.source.duration/tap.plan.rate)
  assert(tap.pan.pan.value>0&&long.pan.pan.value>0)
  car.p=[-5,-6]
  ctx.currentTime=.61;s.update(g,true)
  assert(tap.pan.pan.value<0&&long.pan.pan.value<0)
  assert(!s.play('getawayHorn',g,car.p,1,car.y,car))
  assert(s.play('horn',g))
  assert.equal(horns().length,3)
  s.mixer.dispose()
})

test('each raider gets their own report, room slap and pain response without borrowing player foley',async()=>{
  for(const playerFirst of [true,false]){
    const s=new Sound(fakeSettings(),random),ctx=audioContext()
    await s.attach(ctx,banks)
    const gun='courier',g={p:[0,0],camYaw:0,y:0,room:{},space:{room:p=>p[1]<-4?{}:null},
      shotFX:{id:gun,surface:'wall',point:{p:[-2,-1]}}}
    const actors=[-1,1].map((side,i)=>({role:'sentry',seed:i,gun,hp:42,p:[5*side,-4],y:0}))
    if(playerFirst)assert(s.play(gun,g))
    for(const a of actors){
      const start=s.mixer.voices.size
      // The latest packet places the shot inside. The interpolating actor
      // is still a step outside the open doorway on this guest.
      assert(s.play(gun,g,[a.p[0],-5],1,a.y,a))
      assert(!s.play(gun,g,a.p,1,a.y,a))
      const voices=[...s.mixer.voices].slice(start)
      assert.equal(voices.length,2)
      const [report,slap]=voices
      assert.equal(report.plan.family,slap.plan.family)
      assert(slap.start>0&&slap.start<.07)
      assert(voices.every(v=>v.pan.pan.value*a.p[0]>0))
      assert(!report.follow)
    }
    if(!playerFirst)assert(s.play(gun,g))
    assert(!s.play(gun,g))
    assert([...s.mixer.voices].some(v=>v.start>.5),'the player still ejects a case')
    const a=actors[1]
    assert(s.play('raiderHit',g,a.p,.9,a.y,a))
    assert.equal([...s.mixer.voices].at(-1).plan.family,'hurtF')
    assert(s.play('hurt',g))
    assert.equal([...s.mixer.voices].at(-2).plan.family,'hurt')
    s.mixer.dispose()
  }
})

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

function installAudio(t,Context){
  for(const [key,value] of Object.entries({AudioContext:Context,GAME_FILES:{audio:banks}})){
    const old=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{value,configurable:true})
    t.after(()=>{if(old)Object.defineProperty(globalThis,key,old);else delete globalThis[key]})
  }
}

test('denied output waits for one explicit retry, leaves warning captions live and respects mute',async t=>{
  const s=new Sound({...fakeSettings(),captionMode:1}),notices=[]
  let attempts=0
  installAudio(t,class{
    constructor(){
      attempts++
      if(attempts===1)throw Error('denied')
      return audioContext()
    }
  })
  s.onNotice=message=>notices.push(message)
  s.unlock()
  s.unlock()
  assert.equal(attempts,1)
  assert.match(s.warning,/Retry sound.*Sound captions/)
  const g=world()
  assert.equal(s.play('warning',g,[2,0]),false)
  assert(s.captions.read().lines.length)
  s.opts.mute=true
  s.volume()
  await s.retry()
  assert.equal(attempts,1)
  assert.equal(s.warning,'')
  s.opts.mute=false
  s.volume()
  assert(s.warning)
  await Promise.all([s.retry(),s.retry()])
  await s.mixer.ready
  assert.equal(attempts,2)
  assert.equal(s.warning,'')
  assert.equal(notices.at(-1),'')
  assert(s.mixer.banks.has('action'))
  assert.equal(s.opts.captionMode,1)
})

test('suspended sound reports a denied or stalled resume, then ignores stale results after focus loss',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const s=new Sound(fakeSettings()),ctx=audioContext()
  await s.attach(ctx,banks)
  ctx.state='suspended'
  ctx.resume=()=>Promise.reject(Error('denied'))
  await s.unlock()
  assert.match(s.warning,/paused sound/)
  let reject
  ctx.resume=()=>new Promise((_,r)=>{reject=r})
  const hung=s.retry()
  t.mock.timers.tick(4000)
  await hung
  assert.match(s.warning,/Retry/)
  const blocked=s.retry()
  s.active(false)
  await blocked
  ctx.resume=()=>{ctx.state='running'}
  s.active(true)
  reject(Error('late'))
  await Promise.resolve()
  assert.equal(s.warning,'')
  assert.equal(ctx.state,'running')
})

test('a playback exception releases the broken graph once and still captions the next warning',async()=>{
  const s=new Sound({...fakeSettings(),captionMode:1}),ctx=audioContext()
  await s.attach(ctx,banks)
  let closed=0
  ctx.close=()=>{closed++;return Promise.reject(Error('unavailable'))}
  ctx.createBufferSource=()=>{throw Error('detached')}
  assert.equal(s.play('ui'),false)
  assert.equal(s.mixer,null)
  assert.match(s.warning,/output unavailable/)
  const g=world()
  s.update(g,true)
  s.play('warning',g,[1,-2])
  assert(s.captions.read().lines.length)
  assert.equal(closed,1)
})

test('a failed loop or volume ramp cannot break the simulation or mutate player settings',async()=>{
  for(const path of ['loop','volume']){
    const opts=fakeSettings(),s=new Sound(opts),ctx=audioContext()
    await s.attach(ctx,banks)
    const before=structuredClone(opts)
    const denied=()=>{throw Error('device lost')}
    if(path==='loop'){
      ctx.createBufferSource=denied
      s.update(null,false)
    }else{
      s.mixer.master.gain.setTargetAtTime=denied
      s.volume()
    }
    assert.match(s.warning,/Retry sound/)
    assert.equal(s.mixer,null)
    assert.deepEqual(opts,before)
  }
})

test('a stalled audio bank times out, retries alone and discards late audio',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const ctx=audioContext(),s=new Sound(fakeSettings())
  const decode=ctx.decodeAudioData
  let done,calls=0
  ctx.decodeAudioData=()=>++calls===1?new Promise(resolve=>{done=resolve}):decode()
  const ready=s.attach(ctx,banks)
  await Promise.resolve()
  t.mock.timers.tick(12000)
  await ready
  assert.match(s.warning,/decoded/)
  const place=s.mixer.banks.get('place')
  assert(place)
  await s.retry()
  const action=s.mixer.banks.get('action')
  assert(action)
  done(await decode())
  await Promise.resolve()
  assert.equal(s.mixer.banks.get('place'),place)
  assert.equal(s.mixer.banks.get('action'),action)
  assert.equal(calls,3)
  assert.equal(s.warning,'')
})

test('doors and intact, boarded or broken glass control opening direction and voice filtering',()=>{
  const cut={x:3,w:1.63,b:.755,h:1.72}
  const wall={a:[-3,-2],room:'shop',wall:1,y:0,u:[1,0],out:[0,-1],rise:3.2,levels:[[cut]]}
  const g=world({},flat(0,0,[{a:wall.a,b:[3,-2],r:.055,h:3,y:0,glazing:wall}]))
  g.room={id:'shop',door:[4,0]};g.y=0
  const intact=spatial(g,[0,-3.1],0)
  assert(intact.obstructed)
  assert.equal(opening(g),null)
  assert(!spatial(g,[0,-2],1.41,false,true).obstructed)
  g.brokenPanes[paneKey(wall,cut,0)]=true;g.glassVersion++
  const broken=spatial(g,[0,-3.1],0)
  assert(!broken.obstructed&&broken.gain>intact.gain&&broken.cutoff>intact.cutoff)
  assert.deepEqual(opening(g).p,[0,-2])
  cut.boards=[[.453,.097]]
  const timber=spatial(g,[0,-3.1],0)
  assert(timber.obstructed&&timber.gain<intact.gain)
  assert.equal(opening(g),null)
  g.space.open.add('shop')
  const leak=opening(g)
  assert(leak.gain>0&&distant(g,leak.p).pan>.54)
  g.camYaw=Math.PI
  assert(distant(g,leak.p).pan<-.54)
  g.space.blocked.add('shop');assert.equal(opening(g),null)
})

test('habitat considers nearby loaded geography and water across a stream boundary',()=>{
  const site=flat()
  site.env={biome:'taiga'}
  site.features=[
    {kind:'line',tags:{railway:'rail',tunnel:'yes'},p:[[40,4],[63,4]]},
    {kind:'line',tags:{railway:'rail'},p:[[30,31],[63,31]]},
    {kind:'area',tags:{natural:'wood'},p:[[52,-5],[59,-5],[59,6],[52,5]]}]
  const g=world({},site),lake=flat(1,0)
  lake.features=[{kind:'area',tags:{water:'lake'},box:[64,-23,101,23],
    p:[[64,-23],[101,-23],[101,23],[64,23]]}]
  lake.shore=true;g.space.add(lake)
  g.p=[61.8,0]
  const scene=habitat(g)
  assert(scene.wooded&&scene.trees[0]===59&&scene.pool[0]===64)
  assert.equal(scene.yard[1],31)
  assert(shore(g).p[0]>g.p[0])
  g.space.remove(lake.key)
  assert.equal(habitat(g).pool,undefined);assert.equal(shore(g),null)
  const clear={rain:0,snow:0,degrees:16,day:.88,sun:[0,.24,0]}
  assert.equal(wildlife(clear),'chorus')
  assert.equal(wildlife({...clear,day:0}),'insects')
  for(const q of [{rain:.52},{snow:.28},{degrees:-2}])assert.equal(wildlife({...clear,...q}),'quiet')
})

test('room props and loot treatments match the selected furniture, surface and item',()=>{
  const room={id:'store',store:true,business:'electronics',salt:718,fittings:[]}
  assert.equal(roomSource(room),null)
  room.fittings.push({type:'table',p:[1.88,3.2]})
  assert.deepEqual(roomSource(room),{p:[1.88,3.2],event:'dial'})
  assert.equal(roomSource({...room,business:'library'}).event,'paperDraft')
  assert.equal(roomSource({...room,business:'auto',type:'tools'}).event,'looseMetal')
  assert.equal(planCue('floor',{room},centre,1).family,'pave')
  assert.equal(planCue('floor',{room:{store:false}},centre,1).family,'floor')
  const effects={water:'bottle',book:'paper',wire:'parts',coat:'cloth',rice:'wrapper',herbs:'grass',wood:'panel'}
  for(const [item,family] of Object.entries(effects)){
    assert.equal(handling({item}),family)
    assert.equal(planCue('take',null,centre,1,random,{item}).family,family)
    assert(index.cues[family].length>=2)
  }
  assert.equal(planCue('pack',null,centre,1,random,{container:'tools'}).family,'fastener')
  assert.equal(planCue('take',null,centre,1,random,{item:'unknown'}).family,'take')
})

test('a horde flushes cover once and wildlife recovers after quiet with music disabled',async()=>{
  const ctx=audioContext(),s=new Sound({...fakeSettings(),music:false},random)
  await s.attach(ctx,banks)
  const site=flat();site.env={biome:'forest',temperature:.64,moisture:.53}
  const g=world({mode:'explore'},site)
  g.readyAtSpawn();setWeather(g,{minute:702,sky:'Clear'})
  const tick=t=>{ctx.currentTime=t;s.update(g,true)}
  const count=id=>[...s.mixer.voices].filter(v=>v.plan.event===id).length
  for(let n=0;n<=20;n++)tick(n*.2)
  assert(count('bird'))
  g.enemies=Array.from({length:250},(_,i)=>infected('noise/'+i,[10+i%11,-2],i,true))
  tick(4.5);tick(5.5)
  assert.equal(count('bird'),0);assert.equal(count('answer'),0);assert.equal(count('wings'),1)
  assert(s.mixer.loops.has('mob'));assert(!s.mixer.loops.has('score'))
  assert(s.tension>.2)
  g.enemies=[];tick(7)
  assert(!s.mixer.loops.has('mob'));assert.equal(count('bird'),0)
  for(let n=36;n<=125;n++)tick(n*.2)
  assert.equal(count('bird'),1)
  g.flight={y:354};tick(25.3)
  assert(!s.field.active&&!s.mixer.loops.has('night'))
})

test('delayed contact tails stop on the affected frame when a window breaks',async()=>{
  const ctx=audioContext(),s=new Sound(fakeSettings(),random)
  await s.attach(ctx,banks)
  const g=world(),p=[1.6,-1]
  const contacts=()=>[...s.mixer.voices].filter(v=>v.plan.contact)
  assert(s.play('windowKnock',g,p,1,1.38))
  assert.equal(contacts()[0].plan.family,'scratch')
  ctx.currentTime=.122;s.play('shatter',g,p,1,1.39)
  assert.equal(contacts().length,0)
  ctx.currentTime=1;s.play('boardKnock',g,p,1,1.36)
  assert.equal(contacts()[0].plan.family,'wood')
  ctx.currentTime=2;s.play('bash',g,[-2,0])
  assert.equal(contacts().length,2)
  s.play('doorBreak',g,[-2,0],1,1.19)
  assert.equal(contacts().length,1)
})

test('car layers track engine load, gear changes, loose surfaces, drift and loss of contact',async()=>{
  const ctx=audioContext(),s=new Sound(fakeSettings(),random)
  await s.attach(ctx,banks)
  const g=world(),v={id:'drive-me',hp:90,fuel:12,model:1,v:15,rpm:5200,load:1,gear:2,surface:'asphalt',slip:0}
  g.vehicles[v.id]=v;g.driving=v.id
  const tick=t=>{ctx.currentTime=t;s.update(g,true)}
  const loops=s.mixer.loops
  const full=drivingMix(v),off=drivingMix({...v,load:0})
  assert(full.drive>off.drive&&full.cutoff>off.cutoff)
  tick(0)
  assert(loops.has('drive')&&!loops.has('rubber'))
  assert.equal(loops.get('road').plan.family,'tyre')
  v.rpm=3790;v.gear=3;v.lateral=5;v.slip=.79
  tick(.18)
  assert(loops.get('drive').source.playbackRate.value<full.highRate)
  const tyre=loops.get('rubber').gain.gain.value
  assert(tyre>.1)
  v.surface='gravel';tick(.32)
  assert.equal(loops.get('road').plan.family,'gravel')
  assert(loops.get('rubber').gain.gain.value<tyre)
  v.airborne=true;tick(.56)
  assert(loops.has('drive')&&!loops.has('road')&&!loops.has('rubber'))
  v.airborne=false;v.hp=0;tick(.77)
  assert(loops.has('road')&&!loops.has('drive'))
  v.v=v.lateral=0;tick(.93)
  assert(!loops.has('road')&&!loops.has('rubber'))
})

test('a door on the right lets weather in on the right, with dry shelter restored when boarded',async()=>{
  const ctx=audioContext(),s=new Sound({...fakeSettings(),music:false},random)
  await s.attach(ctx,banks)
  const g=world({mode:'explore'})
  g.readyAtSpawn();setWeather(g,{sky:'Rain'})
  g.room={id:'kitchen',door:[1.46,0]};g.camYaw=0
  const tick=t=>{ctx.currentTime=t;s.update(g,true)}
  const level=key=>s.mixer.loops.get(key).gain.gain.value
  tick(0)
  const sealed=level('rainR')
  assert(sealed>0&&s.mixer.loops.has('roofRain'))
  g.space.open.add(g.room.id);g.navVersion++;tick(.13)
  assert(level('rainR')>sealed*2&&level('rainR')>level('rainL')*1.3)
  g.camYaw=Math.PI;tick(.28)
  assert(level('rainL')>level('rainR')*1.3)
  g.space.blocked.add(g.room.id);g.navVersion++;tick(.44)
  assert.equal(level('rainR'),sealed)
})

test('the item and fixture metadata stays centred and does not masquerade as a moving emitter',async()=>{
  const ctx=audioContext(),s=new Sound(fakeSettings(),random)
  await s.attach(ctx,banks)
  const g=world({mode:'explore'})
  s.play('take',g,null,1,undefined,{item:'soda'})
  s.play('stow',g,null,1,undefined,{item:'wire'})
  s.play('pack',g,null,1,undefined,{container:'library'})
  const audible=[...s.mixer.voices]
  for(const family of ['bottle','cloth','stow','parts','paper']){
    assert(audible.some(v=>v.plan.family===family&&v.channel==='interface'))
  }
  g.camYaw=.528;s.mixer.move(g)
  assert(audible.every(v=>v.pan.pan.value===0))
})

const performanceCues=JSON.parse(asset('engines.json'))
const performanceBanks={...banks,index:{...index,cues:{...index.cues,...performanceCues}},engines:'YQ=='}
test('ten engines have independent idle, exhaust and intake loops in one guarded optional bank',()=>{
  const offsets=new Set()
  const raw=asset('engines.mp3')
  assert.equal(raw.subarray(0,3).toString(),'ID3')
  assert.ok(raw.length>0&&raw.length<1250000)
  for(const key of ['idle','exhaust','intake']){
    const rows=performanceCues[key]
    assert.equal(rows.length,10)
    for(const [name,offset,length] of rows){
      assert.equal(name,'engines')
      assert.equal(length,index.rate*2)
      offsets.add(offset)
    }
  }
  assert.equal(offsets.size,30)
  const all=Object.values(performanceCues).flat().sort((a,b)=>a[1]-b[1])
  let end=index.marker
  for(const [,offset,length] of all){
    assert.ok(offset-end>=.04*index.rate)
    assert.ok(length>0)
    end=offset+length
  }
  assert.ok(end/index.rate<80)
})

test('the engine bank decodes once, changes sample on car swap and tracks a shift between scene ticks',async()=>{
  const ctx=audioContext(),s=new Sound(fakeSettings(),random)
  await s.attach(ctx,performanceBanks)
  assert.equal(s.mixer.banks.has('engines'),false)
  const g=world(),v={id:'coupe',model:4,hp:100,fuel:93,v:22,rpm:5400,gear:3,load:1}
  g.vehicles.coupe=v;g.driving='coupe'
  const tick=t=>{ctx.currentTime=t;s.update(g,true)}
  tick(0)
  const promise=s.mixer.engines
  assert.ok(promise)
  assert.equal(s.mixer.prepareEngine(),promise)
  await promise
  assert.ok(s.mixer.banks.has('engines'))
  tick(.21)
  const loops=s.mixer.loops
  const drive=loops.get('drive'),intake=loops.get('throat')
  assert.equal(drive.plan.family,'exhaust')
  assert.equal(drive.plan.index,4)
  assert.equal(drive.source.playbackRate.value,intake.source.playbackRate.value)
  assert.ok(loops.get('air'))
  const rpm=drive.source.playbackRate.value
  const open=intake.gain.gain.value
  v.shift=.1;v.rpm=4100
  tick(.244)
  assert.equal(s.last,.21)
  assert.ok(drive.source.playbackRate.value<rpm)
  assert.ok(intake.gain.gain.value<open)
  const pops=()=>[...s.mixer.voices].filter(v=>v.plan.family==='overrun').length
  assert.equal(pops(),1)
  tick(.29);tick(.344);assert.equal(pops(),1)
  v.shift=0;v.rpm=4800;v.load=1;tick(.47)
  const outside=drive.filter.frequency.value
  g.cockpit=true;tick(.61)
  assert.ok(drive.filter.frequency.value<outside*.8)
  g.vehicles.hatch={...v,id:'hatch',model:9};g.driving='hatch';tick(.74)
  assert.equal(loops.get('drive').plan.index,9)
  assert.notEqual(loops.get('drive'),drive)
  Object.assign(g.vehicles.hatch,{gear:-1,v:-4.4,chains:true})
  tick(.93)
  assert.equal(loops.get('links').plan.family,'chainRoll')
  assert.equal(loops.get('transmission').plan.family,'whine')
  g.driving=null;tick(1.1)
  for(const key of ['motor','drive','throat','air','links','transmission'])assert.equal(loops.has(key),false,key)
  assert.ok(loops.size<=loopLimit)
})

test('an unsupported powertrain bank keeps the original engine mix and does not retry each frame',async()=>{
  const ctx=audioContext(),s=new Sound(fakeSettings(),random)
  await s.attach(ctx,performanceBanks)
  let count=0
  ctx.decodeAudioData=async()=>{count++;throw Error('unavailable')}
  const g=world()
  g.vehicles.old={id:'old',model:0,hp:100,fuel:12,v:17,rpm:4190,gear:2}
  g.driving='old'
  s.update(g,true)
  await s.mixer.engines
  for(let i=1;i<12;i++){
    ctx.currentTime=i*.137;s.update(g,true)
    assert.equal(s.mixer.loops.get('drive').plan.family,'drive')
  }
  assert.equal(count,1)
  assert.ok(s.mixer.missing.has('engines'))
})

test('muting sound before leaving a world releases its simulation and resumes title audio on unmute',async()=>{
  const ctx=audioContext(),opts=fakeSettings(),s=new Sound(opts,random)
  await s.attach(ctx,banks)
  const g=world({mode:'explore'})
  g.readyAtSpawn()
  s.update(g,true)
  assert.equal(s.game,g)
  opts.mute=true;s.volume()
  s.update(null,false)
  assert(!s.game)
  opts.mute=false;ctx.currentTime=1;s.update(null,false)
  assert(s.mixer.loops.has('west'))
})
