import test from 'node:test'
import assert from 'node:assert/strict'
import {celestial,horizon,MINUTES_PER_SECOND} from '../src/climate.js'
import {nightWatch,watchSeconds,nightRunner,pursuitLimit,NIGHT_AGGRESSION} from '../src/night-watch.js'
import {RUN_SPEED} from '../src/pace.js'
import {infected} from '../src/horde.js'
import {dist,heading,sub} from '../src/geo.js'
import {world,advance,flat} from './fixture.mjs'
import {validateSurvivor} from '../src/survivor-save.js'

test('night starts at the visible horizon for each seed, season and hemisphere',()=>{
  for(const seedInt of [0,1234567,4294967295])for(const day of [0,24,66,143,700]){
    for(const south of [-9000000,-389000,0,6170000,9910000]){
      const g={mode:'survival',seedInt,p:[0,south]}
      for(const sunset of [true,false]){
        const event=horizon(seedInt,day,south,sunset)
        assert(Math.abs(celestial(seedInt,event,south).sun[1])<1e-9)
        g.clock=event-MINUTES_PER_SECOND*24
        const before=nightWatch(g)
        assert.equal(before.night,!sunset)
        assert.equal(before.end,event)
        assert.equal(watchSeconds(g,before),24)
        g.clock=event-.000001
        assert.equal(watchSeconds(g,nightWatch(g)),1)
        g.clock=event
        const after=nightWatch(g)
        assert.equal(after.night,sunset)
        assert.equal(after.start,event)
        assert.equal(after.evening,day)
        assert(after.end>event&&after.end<event+1440)
      }
    }
  }
})

test('the countdown uses play seconds, stays on the same watch over midnight and follows a corrected clock',()=>{
  const g=world()
  g.clock=1080-MINUTES_PER_SECOND*12
  assert.equal(watchSeconds(g,nightWatch(g)),12)
  advance(g,2)
  assert.equal(watchSeconds(g,nightWatch(g)),10)
  g.clock=1439
  const tonight=nightWatch(g)
  assert(tonight.night)
  g.clock=1440
  assert.equal(nightWatch(g),tonight)
  g.clock=9*1440+630
  assert.equal(nightWatch(g).night,false)
  g.clock=1430
  assert.deepEqual(nightWatch(g),tonight)
  g.p[1]=8000000
  assert.notEqual(nightWatch(g).end,tonight.end)
  g.rules.population=0
  assert.equal(nightWatch(g),null)
  for(const mode of ['explore','horde'])assert.equal(nightWatch(world({mode})),null)
})

function run(g,seconds,rate=60){
  for(let i=0;i<Math.round(seconds*rate);i++){
    g.time+=1/rate
    g.horde.update(1/rate)
  }
}
function actor(clock,p,id='test',wall){
  const g=world({},flat(0,0,wall?[structuredClone(wall)]:[]))
  const z=infected(id,p,g.seedInt)
  g.clock=clock;g.enemies=[z];g.rain=g.volume=0
  z.yaw=heading(sub(g.p,z.p))
  z.sight=z.wait=z.stagger=0
  return {g,z}
}

test('at night hearing, reaction and pursuit memory scale by 2.5 while a wall still attenuates a footstep',()=>{
  assert.equal(NIGHT_AGGRESSION,2.5)
  const wall={a:[-20,5],b:[20,5],y:0,h:3,r:.13}
  for(const [clock,d,blocked,heard] of [
    [720,9,false,true],[720,10.1,false,false],
    [1200,24.9,false,true],[1200,25.1,false,false],
    [1200,11.8,true,true],[1200,12.1,true,false]
  ]){
    const {g,z}=actor(clock,[0,d],'ear',blocked&&wall)
    z.yaw=Math.PI
    g.horde.sounds.step={p:g.p.slice(),y:g.y,radius:10,motion:true,at:0,until:1}
    g.horde.sense(z,d,g)
    assert(!z.see)
    assert.equal(z.alert>0,heard,String(d))
  }
  for(const clock of [720,1200]){
    const {g,z}=actor(clock,[0,15])
    z.sight=1;z.alert=1;z.wait=1;z.memory=z.p.slice()
    run(g,.3)
    const scale=clock===720?1:2.5
    assert(Math.abs(z.sight-(1-.3*scale))<1e-8)
    assert(Math.abs(z.wait-(1-.3*scale))<1e-8)
    assert(Math.abs(z.alert-(1-.3/scale))<1e-8)
  }
})

test('the same attacker actually strikes more often at night without skipping the wind-up',()=>{
  const swings=[]
  for(const clock of [720,1200]){
    const {g}=actor(clock,[0,.97])
    const hits=[]
    g.bite=()=>hits.push(g.time)
    run(g,40)
    assert(hits.length>15)
    assert(hits[0]>.25)
    swings.push(hits.length)
  }
  assert(swings[1]>=2*swings[0]&&swings[1]<=3*swings[0],swings.join(' vs '))
})

test('a night sprint costs distance, survives a save and recovers only after slowing down',()=>{
  const finishes=[]
  for(const hz of [20,30,60,120]){
    const {g}=actor(1200,[0,0])
    let z
    for(let i=0;i<128&&(!z||!nightRunner(z));i++)z=infected('pacesetter/'+i,[30,18],g.seedInt)
    assert.ok(nightRunner(z))
    Object.assign(z,{sight:0,see:true,yaw:0,alert:11,memory:[30,6],memoryY:0})
    g.enemies=[z];g.horde.cooldown=99
    g.integrate(flat(0,-1));g.integrate(flat(0,-2))
    const top=pursuitLimit(z,true)
    let saved=false,previous=top
    for(let i=0;i<30*hz;i++){
      g.p=[30,z.p[1]-12]
      const from=z.p
      run(g,1/hz,hz)
      const next=pursuitLimit(z,true)
      assert.ok(next<=previous&&next>=z.pursuit)
      assert.ok(dist(from,z.p)<=previous/hz+1e-7)
      if(z.runMetres<80)assert.equal(next,top)
      if(!saved&&z.runMetres>106){
        const s=validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())))
        const copy=world({saved:s}).enemies[0]
        assert.equal(next,pursuitLimit(copy,true))
        assert.ok(next<top&&next>z.pursuit)
        for(const bad of [-1,141,NaN]){
          assert.throws(()=>validateSurvivor({...s,enemies:[{...s.enemies[0],runMetres:bad}]}),/infected|saved values/)
        }
        saved=true
      }
      previous=next
    }
    assert.ok(saved&&z.runMetres===140&&previous===z.pursuit)
    finishes.push(z.p[1])
    Object.assign(z,{alert:0,see:false,dormant:true,sight:50,speed:0})
    run(g,16,hz)
    assert.ok(!z.runMetres)
    assert.equal(pursuitLimit(z,true),top)
  }
  assert.ok(Math.max(...finishes)-Math.min(...finishes)<.06)
})

test('only the swift minority can catch a healthy sprint at night, with the original gait restored at dawn',()=>{
  const g=world()
  const sample=Array.from({length:2000},(_,i)=>infected('night-test/'+i,[0,16],g.seedInt))
  const swift=sample.filter(nightRunner)
  const rolls=Array.from({length:80},(_,i)=>({pursuit:RUN_SPEED*((i+20)/100)}))
  assert.equal(rolls.filter(nightRunner).length,16)
  assert(swift.length>340&&swift.length<460)
  for(const z of sample){
    assert.equal(pursuitLimit(z,false),z.pursuit)
    assert.equal(pursuitLimit(z,true)>RUN_SPEED,nightRunner(z))
  }
  for(const id of [swift[0].id,sample.find(z=>!nightRunner(z)).id]){
    const {g,z}=actor(1200,[0,25],id)
    const base=z.pursuit
    z.alert=11;z.see=true;z.memory=g.p.slice()
    const start=z.p
    run(g,1)
    assert(Math.abs(dist(start,z.p)-pursuitLimit(z,true))<.001)
    const resumed=world({saved:structuredClone(g.snapshot())})
    const loaded=resumed.enemies[0]
    assert.equal(pursuitLimit(loaded,true),pursuitLimit(z,true))
    assert.equal(loaded.pursuit,base)
    const dawn=z.p
    g.clock=1800
    run(g,1)
    assert(Math.abs(dist(dawn,z.p)-base)<.001)
    assert.equal(z.pursuit,base)
  }
})
