import assert from 'node:assert/strict'
import test from 'node:test'
import {flat,world,input,advance} from './fixture.mjs'
import {GRID,SIZE,dist} from '../src/geo.js'
import {infected} from '../src/horde.js'
import {listen} from '../src/infected-hearing.js'
import {material} from '../src/audio-cues.js'
import {hearVisitor,privateSignals} from '../src/raid-signals.js'
import {speak} from '../src/company.js'
import {companionPose} from '../src/partner.js'

// A headless simulation never evaluates a boot pose or opens an output
// device. Collect detached motion samples across the actual game ticks.
function record(g){
  const motion=[],audio=[]
  g.sound=(id,p=g.p,amp=1,y=g.y)=>audio.push({id,p:p.slice(),amp,y,at:g.time})
  const step=(hz,keys)=>{
    g.update(1/hz,{...input,...keys})
    const e=g.horde.sounds.step
    if(e&&motion.at(-1)!==e)motion.push(e)
  }
  return {motion,audio,step}
}

test('the landing of a stationary jump reaches a blind listener beyond the initial push',()=>{
  for(const hz of [30,60,120]){
    const g=world(),{motion,audio,step}=record(g)
    const z=Object.assign(infected('land',[0,-11],g.seedInt),{dormant:true,yaw:0,sight:.61})
    g.enemies=[z];g.clock=720;g.ready=true;g.horde.cooldown=2
    step(hz,{jump:true})
    assert.ok(g.air)
    while(g.air&&g.time<1){
      assert.equal(motion.length,1)
      assert.ok(!z.alert)
      step(hz)
    }
    assert.equal(motion.length,2)
    const [push,land]=motion
    assert.ok(push.radius<11&&land.radius>11)
    assert.equal(push.at,audio[0].at)
    assert.equal(land.at,audio[1].at)
    assert.equal(land.y,0)
    for(let i=0;i<hz/4;i++)step(hz)
    assert.deepEqual(audio.map(c=>c.id),['jump','landing','investigate'])
    assert.ok(z.alert>0&&!z.see)
    assert.deepEqual(z.memory,land.p)
    assert.equal(motion.length,2)
    assert.equal(g.horde.sounds.events.length,0)
  }
})

test('a short sprint tap scuffs the actual surface once without announcing a full sprint',()=>{
  for(const hz of [24,60,120,144])for(const snow of [false,true]){
    const g=world(),{motion,audio,step}=record(g)
    g.packSnow=Number(snow)
    step(hz,{w:true,run:true})
    assert.equal(motion.length,0)
    for(let n=0;n<hz;n++)step(hz)
    assert.equal(motion.length,1)
    assert.ok(motion[0].radius>1&&motion[0].radius<4.5)
    assert.deepEqual(audio.map(s=>s.id),[snow?'snow':'grass'])
    assert.equal(audio[0].at,motion[0].at)
    assert.deepEqual(audio[0].p,motion[0].p)
    assert.equal(g.horde.sounds.step,null)
    for(let n=0;n<hz;n++)step(hz,{w:true,run:true})
    assert.ok(motion.at(-1).radius>17)
    assert.equal(audio.length,1,'full strides leave their sound to planted boots')
  }
  const g=world(),{motion,audio,step}=record(g)
  g.space.move=p=>p.slice()
  for(let i=0;i<60;i++)step(60,{w:i<30,run:true})
  assert.equal(motion.length,0)
  assert.equal(audio.length,0)
})

test('fence movement sounds at the launch, hand contact and landing, never on an airborne stride clock',()=>{
  const fence={a:[-4,-.66],b:[4,-.66],r:.054,y:0,h:1.9,fence:1.9}
  for(const hz of [30,60,120]){
    const g=world({},flat(0,0,[fence])),{motion,audio,step}=record(g)
    step(hz,{jump:true})
    const v=g.vault
    assert.equal(v.kind,'fence')
    for(let i=0;i<2*hz;i++)step(hz)
    assert.deepEqual(motion.map(e=>e.p),[v.start,v.ledge,v.land])
    assert.deepEqual(audio.map(c=>c.p),motion.map(e=>e.p))
    assert.deepEqual(audio.map(c=>c.at),motion.map(e=>e.at))
    assert.ok(motion[2].radius>motion[0].radius)
    assert.equal(motion[2].y,v.floor)
    assert.equal(g.horde.sounds.step,null)
  }
})

test('simulation and audible surfaces agree, with softer snow and grass and more carry on metal',()=>{
  const reach={}
  for(const [kind,setup] of [
    ['grass',{}],['snow',{packSnow:1}],['pave',{road:true}],['wet',{road:true,wet:.9}],
    ['floor',{room:{id:'house'}}],['roof',{support:'van'}]
  ]){
    const g=world()
    Object.assign(g,{speed:3,volume:10,rain:0,wet:0,packSnow:0},setup)
    if(setup.road)g.space.road=()=>({d:1})
    g.horde.sounds.sample(g)
    const e=g.horde.sounds.step
    reach[kind]=e.radius
    assert.equal(material(g),kind)
    assert.equal(e.sheltered,kind==='floor')
    g.footfall(g.p)
    assert.equal(g.horde.sounds.step,e)
    assert.equal(g.horde.sounds.events.length,0)
  }
  assert.ok(reach.snow<reach.grass&&reach.grass<reach.pave)
  assert.ok(reach.pave<reach.floor&&reach.floor<reach.wet&&reach.wet<reach.roof)
})

test('trained creeping in trainers has a very short reach, including on a private host',()=>{
  const guest=world(),host=world()
  const {audio}=record(host)
  guest.equip.feet='trainers';guest.crouch=true;guest.packSnow=1;guest.skill=()=>10
  host.packSnow=1
  for(let i=0;i<12;i++){guest.time+=1/60;guest.walk({...input,w:true,slow:true},1/60)}
  guest.horde.sounds.sample(guest)
  const e=guest.horde.sounds.step
  assert.ok(e.radius>.66&&e.radius<.7)
  const sender={g:guest,elapsed:1,following:true,nearby:true,peer:{},outbox:[]}
  const packet=privateSignals(sender)
  assert.equal(packet.data.noise.length,6)
  packet.commit()
  assert.equal(privateSignals(sender),undefined)
  const receiver={g:host,peer:{p:guest.p,y:guest.y},elapsed:1}
  hearVisitor(receiver,packet.data)
  const [clue]=host.horde.sounds.events
  assert.ok(clue.motion&&Math.abs(clue.radius-e.radius)<.006)
  assert.equal(audio.length,1)
  assert.equal(audio[0].id,'snow')
  assert.deepEqual(audio[0].p,clue.p)
  assert.ok(dist(clue.p,e.p)<.008)
  const heard=dx=>listen(host,{p:[dx,clue.p[1]]},0,[clue])
  assert.equal(heard(.55),clue)
  assert.equal(heard(.81),undefined)
  receiver.elapsed+=.2
  packet.data.noise[3]=.15
  hearVisitor(receiver,packet.data)
  assert.equal(host.horde.sounds.events.length,1)
  assert.equal(audio.length,1)
  advance(guest,1.1)
  assert.ok(!guest.horde.sounds.step)
})

test('a private visitor leaves one live engine source, never a trail or a bounced message',()=>{
  const g=world(),peer={p:[0,0],y:0,car:{id:'visitor-car'}}
  const w={g,peer,elapsed:0,following:true,nearby:true,outbox:[]}
  for(let i=0;i<7;i++){
    peer.p=[3*i,0];w.elapsed=g.time=i*.12
    hearVisitor(w,{noise:[...peer.p,0,97,false,true]})
    assert.equal(g.horde.sounds.events.length,1)
    const e=g.horde.sounds.events[0]
    assert.equal(e.vehicle,peer.car.id)
    assert.deepEqual(e.p,peer.p)
    assert.equal(privateSignals(w),undefined)
  }
})

test('a following companion contributes one quiet stride independent of rendered boot poses',()=>{
  const d=flat()
  d.doors.push({id:'11',name:'Eleven',out:[0,1],kind:'home',p:[0,-9],y:0},
    {id:'12',name:'Twelve',out:[0,1],kind:'home',p:[37,-29],y:0})
  const g=world({mode:'explore'},d)
  g.readyAtSpawn()
  advance(g,1.7,{w:true});advance(g,.28)
  assert.ok(speak(g,'join'))
  const a=g.partner,{audio,step}=record(g),s=g.horde.sounds
  g.crouch=true;g.equip.feet='trainers';g.skill=()=>10
  const strides=new Set()
  for(let i=0;i<150;i++){
    step(60,{w:true,slow:true})
    if(!s.events.length)continue
    assert.equal(s.events.length,1)
    const e=s.events[0]
    assert.ok(e.world&&e.motion&&!e.vehicle&&e.radius<1)
    if(!strides.has(e)){
      assert.deepEqual(e.p,a.p)
      assert.notEqual(e.p,a.p)
      assert.equal(e.y,a.y)
      strides.add(e)
    }
  }
  assert.ok(strides.size>=3&&strides.size<=6)
  a.y=4
  const pose=companionPose(g,a),e=s.events.at(-1)
  pose.footfall(a.p,1)
  assert.equal(audio.at(-1).y,4)
  assert.equal(s.events.at(-1),e)
  a.y=0
  advance(g,2.1)
  assert.equal(s.events.length,0)
})

test('a river carries an idle survivor without footsteps and strokes sound at water level',()=>{
  const size=(GRID+1)**2
  const d=Object.assign(flat(),{shore:new Uint8Array(SIZE**2).fill(1),heights:new Float32Array(size).fill(-2),
    riverDepth:new Float32Array(size).fill(2),riverFlow:new Uint8Array(size)})
  const g=world({},d),{motion,audio,step}=record(g)
  g.clock=4320
  for(let i=0;i<125;i++)step(60)
  assert.ok(g.swimming&&g.p[0]>1.7&&g.y<-.85)
  assert.deepEqual(audio.map(c=>c.id),['splash'])
  assert.equal(motion.length,1)
  assert.equal(g.horde.sounds.step,null)
  for(let i=0;i<110;i++)step(60,{w:true})
  assert.equal(motion.length,3)
  assert.ok(motion.every(e=>Math.abs(e.y)<1e-6))
  assert.deepEqual(motion.map(e=>e.at),audio.map(c=>c.at))
})

test('dead survivors, passengers and occupied seats do not keep sampling a stale sprint',()=>{
  for(const state of [{passenger:'ride'},{dead:true},{seat:{phase:'idle'}},{board:{pickup:true}}]){
    const g=world()
    Object.assign(g,{volume:25,sprint:true,speed:5},state)
    g.horde.sounds.sample(g)
    assert.ok(!g.horde.sounds.step)
  }
})
