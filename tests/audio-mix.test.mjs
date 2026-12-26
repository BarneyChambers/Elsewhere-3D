import assert from 'node:assert/strict'
import test from 'node:test'
import {readFileSync} from 'node:fs'
import {Sound} from '../src/audio.js'
import {actionLimit,loopLimit,planCue} from '../src/audio-cues.js'
import {mixDefaults} from '../src/audio-mixer.js'
import {centre,spatial} from '../src/audio-space.js'
import {buildOrder,orderVehicle} from '../src/coach/catalogue.js'
import {infected} from '../src/horde.js'
import {makeFrame} from '../src/server-frame.js'
import {world} from './fixture.mjs'
import {device} from './audio-device.mjs'

const index=JSON.parse(readFileSync(new URL('../assets/audio/index.json',import.meta.url)))
const assets={index,action:'YQ==',place:'YQ=='}
const options=()=>({...mixDefaults,volume:.61,music:false,mute:false,captionMode:2})
const fixed=()=>.35

async function setup(){
  const s=new Sound(options(),fixed),ctx=device(),g=world()
  await s.attach(ctx,assets)
  return {s,g,m:s.mixer,ctx}
}
const voices=(m,event)=>[...m.voices].filter(v=>v.plan.event===event)

test('only actual opposed windups add a second local alert, with one shared observation',async()=>{
  for(const [positions,directions] of [
    [[[-1,0],[1,0],[0,-1],[0,1]],['Left','Right']],
    [[[0,-1],[0,1]],['Ahead','Behind']],
    [[[.85,.37],[.85,-.37]],['Rear right']],
    [[[-1,0],[5,0]],['Left']]
  ]){
    const {s,g,m}=await setup(),muted=new Sound({mute:true,captionMode:1})
    Object.assign(g,{ready:true,p:[0,0],y:0,clock:720,time:1,rain:0,volume:0})
    g.enemies=positions.map((p,i)=>Object.assign(infected('lunge/'+i,p,g.seedInt,true),
      {wait:0,sight:0,yaw:Math.atan2(-p[0],p[1]),dormant:true}))
    const reports=[],other=[],health=g.health
    g.sound=(event,p,amp,y,z)=>{
      if(event==='warning'){
        assert.ok(z.see&&!z.onFriend&&z.attack===1&&z.hp>0)
        reports.push([event,...p,y])
      }else other.push(event)
      s.play(event,g,p,amp,y,z)
      muted.play(event,g,p,amp,y,z)
    }
    g.horde.update(1/30)
    assert.equal(reports.length,directions.length)
    assert.equal(voices(m,'warning').length,reports.length)
    assert.deepEqual(other,['spotted'])
    for(const track of [s,muted]){
      const rows=track.captions.read().lines.filter(r=>r.text==='Infected lunge')
      assert.deepEqual(rows.map(r=>r.direction).sort(),directions.slice().sort())
    }
    const tx={}
    assert.deepEqual(makeFrame(g,tx).call,reports[0])
    assert.equal(makeFrame(g,tx).call,undefined)
    assert.equal(g.health,health)
    assert.ok(!Object.hasOwn(g.snapshot(),'lunge'))
  }
})

test('rejected reports do not spend warning time and one wave can lunge from both sides',async()=>{
  const {s,g,m,ctx}=await setup()
  const warn=(x,amp=1)=>s.play('warning',g,[x,0],amp)
  assert.ok(!warn(3400))
  assert.ok(warn(2)&&warn(-2))
  for(let i=0;i<250;i++)assert.ok(!warn(i%2?3:-3))
  assert.equal(voices(m,'warning').length,2)
  ctx.currentTime=.3
  assert.ok(warn(32)&&warn(2))
  assert.ok(!warn(1))
  s.opts.effects=0
  assert.ok(!warn(-1))
  s.opts.effects=.47
  assert.ok(warn(-1))
  assert.equal(voices(m,'warning').length,5)
  assert.ok(s.captions.read().lines.some(l=>l.text.startsWith('Infected lunge')))
})

test('equal priorities protect close attacks and nearby running contacts outlast incidental sounds',async()=>{
  const {m,g}=await setup(),warning=planCue('warning',g,centre,1,fixed)
  const far=spatial(g,[0,-49]),near=spatial(g,[0,-4])
  const pursuit=r=>planCue('pursuit',g,r,1,fixed)
  assert.ok(pursuit(near).priority>pursuit(far).priority)
  assert.ok(m.play(warning))
  const first=[...m.voices][0]
  for(let i=0;i<actionLimit;i++)assert.ok(m.play(warning,far))
  assert.ok(m.voices.has(first))
  assert.equal(m.voices.size,actionLimit)
  m.clear()
  for(let i=0;i<actionLimit;i++)assert.ok(m.play(warning))
  assert.ok(!m.play(warning,far))
  assert.ok(m.play(planCue('hurt',g,centre,1,fixed)))
  assert.equal(m.voices.size,actionLimit)
})

test('critical continuous sources can enter an already full scene and stay without churn',async()=>{
  const {m}=await setup()
  const frame=()=>{
    m.begin()
    for(let i=0;i<loopLimit;i++)m.loop('wind/'+i,'wind',.042)
    m.loop('mob','mob',.09,1,1850,-.44,'effects')
    m.loop('motor','motor',.28,1.3,2750,0,'effects')
    m.loop('road','tyre',.19,1.23,3400,0,'effects')
    m.finish()
  }
  frame()
  const initial=[...m.loops.values()]
  assert.equal(initial.length,loopLimit)
  assert.ok(m.loops.has('mob')&&m.loops.has('motor')&&m.loops.has('road'))
  for(let i=0;i<75;i++)frame()
  assert.ok(initial.every(v=>m.loops.get(v.key)===v))
  m.clear()
  for(let i=0;i<50;i++)m.loop(0,'motor',.071,1,1860,0,'effects')
  assert.ok(m.loops.has(0)&&!m.voices.size)
  m.clear()
  assert.equal(m.loops.size,0)
})

test('an alert lowers the continuous bed with a timed release independent of user levels',async()=>{
  const {s,g,m,ctx}=await setup()
  s.opts.effects=.29;s.opts.ambience=.07;s.volume()
  m.loop('motor','motor',.13,1,2500,0,'effects')
  assert.equal(m.loops.get('motor').pan.outputs[0],m.bed)
  assert.equal(m.bed.outputs[0],m.bus.effects)
  assert.ok(s.play('warning',g,[380,0]))
  const targets=m.bed.gain.targets
  assert.equal(targets.length,0)
  assert.ok(s.play('warning',g,[-2,0]))
  const lunge=voices(m,'warning').at(-1)
  assert.ok(lunge.pan.outputs.includes(m.bus.effects)&&!lunge.pan.outputs.includes(m.bed))
  assert.equal(targets.length,2)
  assert.ok(targets[0].v<.6&&targets[1].v===1&&targets[1].t>.28)
  ctx.currentTime=.12
  assert.ok(s.play('heart',g))
  assert.equal(targets.length,2)
  assert.equal(m.bus.effects.gain.value,.29)
  assert.equal(m.bus.ambience.gain.value,.07)
  assert.equal(m.bus.score.gain.value,0)
})

test('a turning listener hears a fixed lure and a moving warning, even as a wall closes',async()=>{
  const {s,g,m}=await setup(),actor={p:[2,0],floorY:0}
  const alarm=[2,0]
  assert.ok(s.play('lure',g,alarm,1,0))
  assert.ok(s.play('warning',g,actor.p,1,0,actor))
  const [lure]=voices(m,'lure'),[attack]=voices(m,'warning')
  assert.ok(lure.pan.pan.value>0&&attack.pan.pan.value>0)
  g.camYaw=Math.PI;alarm[0]=actor.p[0]=-2
  g.space.cast=()=>.55
  m.move(g)
  assert.ok(lure.pan.pan.value<0&&attack.pan.pan.value>0)
  assert.ok(lure.filter.frequency.value<1500&&attack.filter.frequency.value>2500)
  assert.ok(lure.level<attack.level)
})

test('only scuffs on the broken frame stop and a closing door does not muffle itself',async()=>{
  const {s,g,m,ctx}=await setup()
  g.space.cast=()=>.98
  assert.ok(s.play('doorShut',g,[0,-2],1,0))
  assert.ok(voices(m,'doorShut')[0].filter.frequency.value>8000)
  assert.ok(s.play('bash',g,[0,-2]))
  const tail=[...m.voices].find(v=>v.plan.contact)
  assert.ok(tail)
  assert.ok(s.play('doorBreak',g,[0,-2],1,4.4))
  assert.ok(m.voices.has(tail))
  ctx.currentTime=.015
  assert.ok(!s.play('doorBreak',g,[0,-2],1,1.18))
  assert.ok(!m.voices.has(tail))
  assert.equal(tail.source.stopped,ctx.currentTime)
})

test('both seats hear the same powertrain and a street crash keeps its own range',async()=>{
  const results=[]
  for(const seat of ['driving','passenger']){
    const {s,g,m,ctx}=await setup()
    g[seat]='c';g.vehicles.c={id:'c',hp:98,fuel:68,model:0,v:15}
    s.update(g,true)
    assert.ok(m.loops.has('road')&&m.loops.has('drive'))
    assert.ok(s.play('crash',g,[26,0],1,0))
    ctx.currentTime=.34
    assert.ok(s.play('crash',g,[1.8,0],1,0))
    const [far,near]=voices(m,'crash')
    assert.ok(far.level<near.level*.25)
    results.push([far.level,near.level])
  }
  assert.deepEqual(results[0],results[1])
})

test('the boost follows the actual bumpers of a long coach and excludes a neighbouring compact',async()=>{
  const {s,g,m,ctx}=await setup()
  const drive=key=>{
    const car=orderVehicle(buildOrder('Windward',key))
    g.driving=car.id;g.vehicles[car.id]={...car,p:[0,0],u:[0,1],y:0}
  }
  const at=(p,y=0)=>{
    ctx.currentTime+=.4
    assert.ok(s.play('crash',g,p,1,y))
    return voices(m,'crash').at(-1).level
  }
  drive('double')
  const body=at([0,-4.5]),side=at([2.6,0]),deck=at([0,0],3.2)
  assert.ok(body>side&&body>deck)
  drive('micro')
  assert.ok(at([0,-4.5])<body)
  assert.ok(at([0,-1.3])>side)
})

test('decoding allows a fresh warning through a full queue but never replays stale actions',async()=>{
  const ctx=device(),s=new Sound(options(),fixed),g=world()
  const ready=s.attach(ctx,assets),m=s.mixer
  s.play('doorBreak',g,[0,-3],1,1.21)
  ctx.currentTime=.51
  for(let i=0;i<18;i++)s.layer('pave',.07+i*.001)
  for(let i=0;i<20;i++)s.play('warning',g,[2,0])
  assert.equal(m.pending.length,8)
  await ready
  assert.equal(voices(m,'warning').length,1)
  assert.equal(voices(m,'doorBreak').length,0)
  assert.equal(m.pending.length,0)
  assert.equal(m.voices.size,8)
})

test('pausing or changing survivor during decoding drops pending attacks but keeps menu clicks',async()=>{
  for(const pause of [true,false]){
    const ctx=device(),s=new Sound(options(),fixed),g=world()
    const ready=s.attach(ctx,assets),m=s.mixer
    s.update(g,true)
    s.play('warning',g,[2,0])
    s.play('radio',g)
    s.play('ui')
    assert.ok(m.pending.some(q=>q.plan.event==='warning'))
    s.update(pause?g:world(),!pause)
    await ready
    assert.equal(voices(m,'warning').length,0)
    assert.equal(voices(m,'ui').length,1)
    assert.equal(voices(m,'radio').length,Number(pause))
    assert.equal(s.warning,'')
  }
})

test('setting the master or effects to zero keeps captions and spends no recording choices',async()=>{
  for(const key of ['volume','effects']){
    const {s,g,m}=await setup()
    s.opts[key]=0;s.volume()
    s.random=()=>assert.fail('sampled silent output')
    assert.ok(!s.play('warning',g,[-1,0]))
    assert.equal(s.captions.read().lines[0].text,'Infected lunge')
    assert.equal(m.voices.size,0)
    assert.equal(s.warning,'')
  }
})

test('device interruption drops playing and delayed cues while preserving captions and the current mix',async()=>{
  for(const event of [true,false]){
    const {s,g,m,ctx}=await setup(),settings={...s.opts}
    ctx.currentTime=.4;s.update(g,true)
    s.play('bash',g,[2,0],1,1.21)
    s.play('warning',g,[2,0])
    const running=[...m.voices,...m.loops.values()]
    assert.ok(running.some(v=>v.start>ctx.currentTime))
    if(event)ctx.change('interrupted')
    else{ctx.state='suspended';s.update(g,true)}
    assert.match(s.warning,/paused sound/)
    assert.equal(m.master.gain.value,0)
    assert.ok(running.every(v=>v.source.stopped===.4))
    assert.ok(!s.play('doorBreak',g,[-4,0],1,1.2))
    assert.equal(m.voices.size+m.loops.size,0)
    assert.ok(s.captions.read().lines.some(l=>l.direction==='Left'))
    ctx.change('running')
    assert.equal(s.warning,'')
    assert.equal(m.voices.size,0)
    assert.equal(m.master.gain.value,s.opts.volume)
    assert.ok(s.play('warning',g,[2,0]))
    assert.deepEqual(s.opts,settings)
    ctx.change('closed')
    assert.equal(ctx.callbacks.size,0)
    assert.equal(s.mixer,null)
    assert.match(s.warning,/output unavailable/)
  }
})

test('a hardware return during decode cannot replay the queue or override mute',async()=>{
  const ctx=device(),s=new Sound(options(),fixed)
  const ready=s.attach(ctx,assets),m=s.mixer
  s.play('warning',world(),[1,0])
  assert.equal(m.pending.length,1)
  ctx.change('interrupted')
  s.opts.mute=true;s.volume()
  ctx.change('running')
  await ready
  assert.equal(m.pending.length+m.voices.size,0)
  assert.equal(m.master.gain.value,0)
  assert.equal(s.warning,'')
})

test('a late tab suspension resumes once without pretending to lose the audio device',async t=>{
  t.mock.timers.enable({apis:['setTimeout']})
  const {s,ctx}=await setup(),notice=[]
  s.onNotice=message=>notice.push(message)
  let finish,resumes=0
  ctx.suspend=()=>new Promise(resolve=>{finish=()=>{ctx.change('suspended');resolve()}})
  ctx.resume=()=>{resumes++;ctx.change('running')}
  s.active(false)
  t.mock.timers.tick(160)
  s.active(true)
  finish()
  await Promise.resolve()
  assert.equal(resumes,1)
  assert.equal(ctx.state,'running')
  assert.deepEqual(notice,[])
})
