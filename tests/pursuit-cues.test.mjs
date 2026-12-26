import assert from 'node:assert/strict'
import test from 'node:test'
import {infected,prepareHorde} from '../src/horde.js'
import {Sound} from '../src/audio.js'
import {planCue} from '../src/audio-cues.js'
import {centre} from '../src/audio-space.js'
import {captionRule} from '../src/captions.js'
import {signalPursuit} from '../src/pursuit-cues.js'
import {applyFrame,encodeFrame,makeFrame} from '../src/server-frame.js'
import {CoopWorld} from '../src/coop-world.js'
import {PursuitTrace} from '../tools/pursuit-trace.mjs'
import {world,flat} from './fixture.mjs'

const wall={a:[-38,-4],b:[38,-4],r:.08,h:3,y:0,door:'gate'}
function scene(walls=[],distance=10){
  const g=world({mode:'survival'},flat(0,0,structuredClone(walls)))
  const z=infected('watch',[0,0],g.seedInt)
  z.dormant=true;z.yaw=z.sight=0
  g.ready=true;g.enemies=[z];g.clock=720;g.rain=0;g.torch=false;g.volume=0
  g.p=[0,-distance]
  const trace=new PursuitTrace(z.id),calls=[]
  g.sound=(name,p)=>calls.push({name,p:p?.slice(),at:g.time})
  function run(ticks=1){
    let row
    for(let i=0;i<ticks;i++){
      g.time+=1/30;g.horde.update(1/30)
      row=trace.sample(g)
    }
    return row
  }
  return {g,z,calls,run,trace}
}

test('stationary sightings depend on actual range, daylight, torch, crouch, rain and masonry',()=>{
  for(const [distance,options,seen] of [
    [20,{},true],[20,{clock:0},true],[20,{crouch:true},false],[20,{clock:0,crouch:true},false],
    [37,{},false],[37,{clock:0},false],[37,{clock:0,rain:1},false],
    [23,{clock:0},false],[20,{clock:0,rain:1},false],
    [40,{clock:0},false],[40,{clock:0,torch:true},true],
    [28,{},true],[28,{rain:1},false],[28,{rain:1,torch:true},true]
  ]){
    const {g,z,run,calls}=scene([],distance)
    Object.assign(g,options)
    let row=run()
    if(seen&&!options.torch){
      assert.ok(z.focus&&!row.visible&&!z.alert&&!calls.length)
      for(let i=0;i<50&&!row.visible;i++)row=run()
    }
    assert.equal(row.clear,true)
    assert.equal(row.visible,seen,JSON.stringify(options))
    assert.equal(row.target.kind,seen?'sight':'idle')
    assert.equal(calls.length,Number(seen&&distance<=24))
  }
  const {g,calls,run}=scene([wall])
  g.torch=true
  const hidden=run(30)
  assert.ok(!hidden.visible&&!hidden.clear&&hidden.target.kind==='idle')
  assert.deepEqual(calls,[])
})

test('the last seen point stays fixed for eleven seconds, then a new sighting sounds once',()=>{
  const {g,z,calls,run,trace}=scene([wall])
  g.space.open.add('gate')
  const visible=run()
  g.space.open.delete('gate');g.navVersion++
  g.p=[10,-10];g.velocity=[4,0]
  const hidden=run(45)
  assert.equal(hidden.target.kind,'memory')
  assert.deepEqual(hidden.target.p,visible.target.p)
  assert.ok(!hidden.visible&&!hidden.clear)
  assert.equal(run(289).target.kind,'idle')
  const expired=trace.report().samples.find(r=>r.target.kind==='idle')
  assert.ok(Math.abs(expired.at-11)<=1/30+.00001)
  g.space.open.add('gate');g.navVersion++
  g.p=[z.p[0],z.p[1]-5]
  assert.equal(run(12).target.kind,'sight')
  assert.deepEqual(calls.map(c=>c.name),['spotted','spotted'])
})

test('a loud step leads to the heard position, a decoy releases attention only on expiry',()=>{
  const {g,run,calls}=scene([wall],8)
  g.volume=22
  const step=run()
  assert.ok(!step.visible&&step.target.kind==='memory')
  assert.deepEqual(step.target.p,[0,-8])
  g.p=[18,-8];g.volume=0
  assert.deepEqual(run(18).target.p,[0,-8])
  assert.equal(calls[0].name,'investigate')

  const lured=scene([],12)
  lured.g.horde.hear([4,0],47,1.6,true)
  const turning=lured.run(30)
  assert.ok(turning.visible&&turning.target.kind==='lure')
  assert.deepEqual(turning.target.p,[4,0])
  // Turning towards the lure put the survivor behind the listener.
  // Expiry releases it to search, without revealing the hidden target.
  const search=lured.run(30)
  assert.ok(!search.visible&&search.target.kind==='search')
  assert.deepEqual(lured.z.memory,[4,0])
  assert.deepEqual(lured.calls.map(c=>c.name),['investigate'])
  lured.g.p=[lured.z.p[0],lured.z.p[1]-4]
  assert.equal(lured.run(10).target.kind,'sight')
  assert.deepEqual(lured.calls.map(c=>c.name),['investigate','spotted'])
})

test('a pack call requires a real listener and does not spread through a sightless chain',()=>{
  const {g,run,calls}=scene([{...wall,a:[1,-4]}])
  const others=[4,9].map(x=>Object.assign(infected('group/'+x,[x,0],1),{dormant:true,sight:0,yaw:0}))
  g.enemies.push(...others)
  run()
  const [near,far]=others
  assert.ok(!near.see&&near.alert>0&&near.alert<=4.2)
  assert.deepEqual(near.memory,[0,0])
  assert.notDeepEqual(near.memory,g.p)
  assert.ok(!far.see&&!far.alert)
  assert.deepEqual(calls.map(c=>c.name),['packCall'])
})

test('the three calls use distinct voices or pitch bands, remain captioned on mute and yield to a lunge',()=>{
  const {g,z,calls}=scene()
  const muted=new Sound({mute:true,captionMode:1})
  const names=['investigate','spotted','packCall','warning']
  for(const name of names){
    muted.captions.reset(g)
    muted.play(name,g,z.p,1,0)
    assert.equal(muted.captions.read().lines[0].text,captionRule(name)[0])
  }
  for(const a of names)for(const b of names)if(a!==b){
    const lo=planCue(a,g,centre,1,()=>0),hi=planCue(a,g,centre,1,()=>1)
    const low=planCue(b,g,centre,1,()=>0),high=planCue(b,g,centre,1,()=>1)
    assert.ok(lo.family!==low.family||low.rate>hi.rate||lo.rate>high.rate)
  }
  for(let i=0;i<250;i++)signalPursuit(g.horde,z,names[i%3],0)
  signalPursuit(g.horde,z,'warning',0)
  signalPursuit(g.horde,z,'spotted',0)
  assert.deepEqual(calls.map(c=>c.name),['investigate','spotted','warning'])
  assert.ok(!Object.hasOwn(g.snapshot(),'call'))
})

test('a dedicated cue plays once on a valid frame, expires and never changes the actor channel',()=>{
  const {g,run,z}=scene(),client=scene(),tx={},rx={}
  run()
  const f=JSON.parse(encodeFrame(g,tx).raw)
  assert.deepEqual(f.call,['spotted',0,0,0])
  for(const call of [['hit',0,0,0],['spotted',NaN,0,0],['warning',1,0],['warning',1,2,0,3],null]){
    assert.throws(()=>applyFrame(client.g,{...f,call},rx),/Invalid actor/)
    assert.equal(rx.last,undefined)
  }
  assert.ok(applyFrame(client.g,f,rx))
  assert.ok(!applyFrame(client.g,f,rx))
  assert.deepEqual(client.calls.map(c=>c.name),['spotted'])
  assert.equal(makeFrame(g,tx).call,undefined)
  z.p=[0,-9.1];z.wait=0
  run()
  const next=makeFrame(g,tx)
  assert.equal(next.call[0],'warning')
  assert.ok(applyFrame(client.g,next,rx))
  assert.deepEqual(client.calls.map(c=>c.name),['spotted','warning'])
  g.time+=.5
  assert.equal(makeFrame(g).call,undefined)
})

test('a nearby guest hears an accepted snapshot once, even after a deferred send',()=>{
  const host=scene(),guest=scene()
  let ready=false,last
  const leader=new CoopWorld(host.g,{host:true,send:packet=>{
    if(!ready)return false
    last=packet
  }})
  const follower=new CoopWorld(guest.g,{host:false,send(){}})
  const pose={p:guest.g.p,y:0}
  follower.update(.13,pose)
  host.run()
  leader.update(.13,pose)
  ready=true
  leader.update(.13,pose)
  assert.equal(last.call[0],'spotted')
  follower.receive(last);follower.receive(last)
  assert.deepEqual(guest.calls.map(c=>c.name),['spotted'])
  follower.receive({kind:'snapshot',seq:2,call:['spotted',100,0,0]})
  follower.receive({kind:'snapshot',seq:3,call:['hurt',0,0,0]})
  assert.equal(guest.calls.length,1)
})

test('nearby dedicated observers hear the same lunge across simulation seats, a separate floor remains quiet',()=>{
  const {g,z}=scene(),near=scene().g,upstairs=scene().g,far=scene().g
  g.seatId='host'
  upstairs.y=8;far.p=[0,30];near.time=200
  prepareHorde([g,near,upstairs,far],[{a:z,owner:g,source:g}])
  signalPursuit(g.horde,z,'warning',0)
  const listener={}
  assert.deepEqual(makeFrame(near,listener).call,['warning',0,0,0])
  assert.equal(makeFrame(near,listener).call,undefined)
  assert.equal(makeFrame(upstairs).call,undefined)
  assert.equal(makeFrame(far).call,undefined)
  signalPursuit(near.horde,{p:[3,4]},'warning',0)
  signalPursuit(g.horde,z,'warning',0)
  assert.deepEqual(makeFrame(near,listener).call,['warning',3,4,0])
})
