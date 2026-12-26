import test from 'node:test'
import assert from 'node:assert/strict'
import {flat,world,advance} from './fixture.mjs'
import {Flow,infected} from '../src/horde.js'
import {alertTurn,chooseCue,motionTrack} from '../src/infected-motion.js'
import {dist,heading,random,sub,turn} from '../src/geo.js'
import {wanderStreet} from '../src/infected-search.js'

function street(solids=[],p=[0,0],force=false){
  const g=world({mode:'explore'},flat(0,0,solids)),z=infected('listener',p,7,force)
  g.enemies=[z];g.p=[-50,0];g.volume=0;g.clock=720
  z.sight=0;z.yaw=0
  return {g,z}
}
function run(g,seconds){
  for(let i=0;i<seconds*60;i++){g.time+=1/60;g.horde.update(1/60)}
}

test('quiet street occupants keep their individual bearings instead of spotting someone behind them',()=>{
  const {g}=street()
  g.p=[0,17]
  const headings=[-.63,0,.51]
  g.enemies=headings.map((yaw,i)=>Object.assign(infected('idle/'+i,[(i-1)*3,0],7),{yaw,wander:4}))
  run(g,1)
  assert.deepEqual(g.enemies.map(z=>z.yaw),headings)
  assert.ok(g.enemies.every(z=>!z.alert&&!z.see))
  g.p=[0,-17]
  run(g,.3)
  assert.ok(g.enemies.every(z=>z.see&&z.alert>0))
})

test('a new wander starts with a pivot, without walking backwards towards the next stop',()=>{
  const {g,z}=street()
  z.memory=[0,7];z.wander=4
  run(g,.25)
  assert.deepEqual(z.p,z.home)
  assert.ok(z.yaw>1)
  run(g,.75)
  assert.ok(z.p[1]>.2&&z.p[1]<.4&&Math.abs(z.yaw-Math.PI)<.01)
})

test('quiet street routes check the whole leg and wait when boxed in or unloaded',()=>{
  const wall=(a,b)=>({a,b,r:.07,y:0,h:1.72})
  const barrier=wall([-8,-1.8],[8,-1.8])
  const {g,z}=street([barrier])
  z.wander=7
  const q=g.space
  let moved=0
  for(let i=0;i<100;i++){
    const p=wanderStreet(q,z,0,random(i))
    if(dist(p,z.p)>1)moved++
    assert.ok(p[1]>-1.45&&q.cast(z.p,.81,p,.81,.29)>.999)
  }
  assert.ok(moved>90)
  for(const rule of ['get','water','height']){
    const space=Object.create(q)
    space[rule]=p=>dist(z.p,p)>.43&&dist(z.p,p)<1.21?(rule==='get'?undefined:1):q[rule](p)
    assert.deepEqual(wanderStreet(space,z,0,random(47)),z.p)
  }
  const corners=[[-1,-1],[1,-1],[1,1],[-1,1]]
  const box=street(corners.map((p,i)=>wall(p,corners[(i+1)%4])))
  box.z.wander=0
  run(box.g,15)
  assert.deepEqual(box.z.p,box.z.home)
  assert.equal(box.z.speed,0)
})

test('a quiet walker eases into an individual pace and leaves its route on a fresh cue',()=>{
  for(const hz of [24,60,120]){
    const {g,z}=street()
    z.pace=2.2;z.wander=8;z.memory=[0,-6]
    const other=infected('second',[6,0],77)
    Object.assign(other,{pace:4.6,yaw:0,wander:8,memory:[6,-6]})
    g.enemies.push(other)
    const tick=()=>{g.time+=1/hz;g.horde.update(1/hz)}
    tick()
    assert.ok(z.p[1]<0&&-z.p[1]*hz<.3)
    for(let i=1;i<hz*2;i++)tick()
    assert.ok(-z.p[1]>.7&&-z.p[1]<.9&&other.p[1]<z.p[1]-.18)
    const report=[0,8]
    g.horde.hear(report,30,1)
    for(let i=0;i<hz;i++)tick()
    assert.deepEqual(z.memory,report)
    assert.ok(z.alert>0&&!z.see&&Math.abs(turn(z.yaw,Math.PI))<.08)
  }
})

test('a sound behind the listener turns the body before the first step, at every update rate',()=>{
  const starts=[]
  for(const hz of [30,60,120]){
    const {g,z}=street(),phase=z.phase,source=[0,-12]
    z.dormant=true;z.yaw=Math.PI
    g.horde.hear(source,24,1)
    let first
    for(let i=1;i<=hz;i++){
      const from=z.p
      g.time+=1/hz;g.horde.update(1/hz)
      assert.deepEqual(z.memory,source)
      assert.ok(!z.see&&z.alert>0)
      if(!first&&dist(from,z.p)>1e-6){
        first=g.time
        assert.ok(Math.abs(turn(z.yaw,heading(sub(z.p,from))))<.3)
      }
      if(!first)assert.equal(z.phase,phase)
    }
    assert.ok(first>.54&&first<.8&&z.p[1]<-.25)
    assert.equal(z.notice,undefined)
    starts.push(first)
  }
  assert.ok(Math.max(...starts)-Math.min(...starts)<.05)
})

test('an off-axis sighting gives a late first frame the correct glance and survives a mid-turn save',()=>{
  for(const sign of [-1,1]){
    const {g,z}=street()
    g.p=[sign*9,-4]
    run(g,.15)
    assert.ok(z.see&&z.notice&&z.yaw*sign>0)
    assert.deepEqual(z.p,z.home)
    const saved=JSON.parse(JSON.stringify(g.snapshot()))
    const copy=world({saved}),[other]=copy.enemies
    for(const a of [z,other]){
      const track=motionTrack(a)
      assert.equal(chooseCue(a,track,g.time),alertTurn+(sign>0?1:0))
      assert.ok(Math.abs(g.time-track.started-z.notice.age)<1e-6)
      assert.equal(track.length,z.notice.duration)
    }
    run(g,.8);run(copy,.8)
    assert.deepEqual(other.p,z.p)
    assert.equal(other.yaw,z.yaw)
    assert.equal(z.notice,undefined)
    assert.ok(dist(z.p,z.home)>.5)
  }
})

test('a pack call draws glances and staggered steps to its source without sharing a target',()=>{
  const {g,z}=street()
  g.p=[0,-13]
  const neighbours=[-4,4].map(x=>Object.assign(infected('caller/'+x,[x,0],7),{sight:2,yaw:Math.PI}))
  g.enemies.push(...neighbours)
  run(g,1/60)
  assert.ok(z.see)
  const report=z.p.slice()
  assert.notDeepEqual(report,g.p)
  g.p=[32,0]
  const starts=[]
  for(const a of neighbours){
    assert.ok(!a.see&&a.notice.age<0)
    assert.equal(a.notice.bearing,heading(sub(z.home,a.p)))
    assert.deepEqual(a.memory,report)
    starts.push(a.notice.duration-a.notice.age)
  }
  assert.ok(Math.abs(starts[0]-starts[1])>.02)
  run(g,1.3)
  for(const a of neighbours){
    assert.deepEqual(a.memory,report)
    assert.ok(!a.notice&&dist(a.p,report)<dist(a.home,report)-.25)
  }
})

test('closing to immediate reach interrupts a glance and an active wave never waits for one',()=>{
  const {g,z}=street()
  g.p=[0,-12];z.wait=0
  run(g,.1)
  assert.ok(z.notice)
  g.p=[0,-1.1]
  run(g,1/60)
  assert.ok(!z.notice&&z.attack>0)
  const wave=street([], [0,0],true)
  wave.g.p=[0,-12]
  run(wave.g,.1)
  assert.equal(wave.z.notice,undefined)
  assert.ok(Math.abs(wave.z.p[1]+.1*wave.z.pursuit)<1e-6)
})

test('direct sight confirms a sound early and a visible torch draws an immediate response',()=>{
  const {g,z}=street()
  g.horde.hear([9,0],18)
  run(g,.05)
  assert.ok(z.notice&&!z.see)
  g.p=[0,-12];z.sight=0
  run(g,.22)
  assert.ok(z.see&&!z.notice&&z.p[1]<-.1)
  assert.deepEqual(z.memory,g.p)
  const lit=street()
  lit.g.p=[0,-12];lit.g.torch=true
  run(lit.g,.1)
  assert.ok(lit.z.see&&!lit.z.notice&&lit.z.p[1]<-.1)
})

test('a crash draws the pack to the impact even when the survivor and a quieter sound are elsewhere',()=>{
  const {g,z}=street(),impact=[13,0]
  g.horde.hear(impact,64,1.5)
  impact[0]=-20
  g.horde.hear([-3,0],5)
  run(g,1)
  assert.deepEqual(z.memory,[13,0])
  assert.ok(z.p[0]>1)
  assert.equal(z.see,false)
})

test('masonry muffles quieter sounds and the next loud report still gets through',()=>{
  const {g,z}=street([{a:[3,-10],b:[3,10],r:.08,h:3,y:0}])
  g.horde.hear([8,0],10)
  run(g,.8)
  assert.equal(z.alert,0)
  g.horde.hear([8,0],60)
  run(g,.8)
  assert.ok(z.alert>0)
  assert.deepEqual(z.memory,[8,0])
})

test('a runner can wake a listener behind a corner, a crouched walk leaves it dormant',()=>{
  for(const quiet of [true,false]){
    const {g,z}=street([{a:[4,-15],b:[4,15],r:.08,h:3,y:0}])
    z.dormant=true;g.p=[8,0];g.crouch=quiet
    advance(g,.75,{w:true,run:!quiet})
    assert.equal(z.see,false)
    assert.equal(z.alert>0,!quiet)
    if(!quiet){
      assert.ok(z.memory[0]===8)
      assert.notDeepEqual(z.memory,g.p)
    }
  }
})

for(const force of [true,false])test('losing sight freezes the observation and the route even when a hidden player doubles back, forced='+force,()=>{
  function escape(x){
    const {g,z}=street([{a:[-32,-3],b:[32,-3],r:.08,h:3,y:0}],[0,10],force)
    g.p=[0,0];z.yaw=heading(sub(g.p,z.p))
    run(g,.4)
    assert.equal(z.see,true)
    g.p=[x,-6];g.velocity=[Math.sign(x)*4,0]
    run(g,1.4)
    assert.equal(z.see,false)
    assert.deepEqual(z.memory,[0,0])
    return z.p
  }
  assert.deepEqual(escape(12),escape(-12))
})

test('arriving at a silent source produces a short local search, then quiet',()=>{
  const {g,z}=street()
  z.dormant=true
  g.horde.hear([1,0],18,.4)
  run(g,2.5)
  assert.ok(z.search&&dist(z.search,[1,0])>1)
  assert.ok(dist(z.p,[1,0])<6)
  run(g,14)
  const atRest=z.p
  run(g,2)
  assert.equal(z.alert,0)
  assert.deepEqual(z.p,atRest)
})

test('an active lure wins over passing footsteps, then releases an unseen listener to search',()=>{
  const {g,z}=street()
  g.horde.hear([4,0],47,1,true)
  g.horde.hear([-1,0],9,.8)
  run(g,.8)
  assert.equal(z.decoy,true)
  assert.deepEqual(z.memory,[4,0])
  run(g,1.2)
  assert.equal(z.decoy,false)
  assert.deepEqual(z.memory,[4,0])
})

test('resuming a search preserves the last clue and the chosen search point',()=>{
  const {g,z}=street()
  g.horde.hear([1,0],26,.6)
  run(g,2.1)
  assert.ok(z.search)
  const saved=JSON.parse(JSON.stringify(g.snapshot()))
  const loaded=world({saved})
  const listener=loaded.enemies.find(a=>a.id===z.id)
  assert.deepEqual(listener.memory,[1,0])
  assert.deepEqual(listener.search,z.search)
  assert.equal(listener.memoryY,0)
  assert.equal(listener.searchUntil,z.searchUntil)
})

test('a sound beyond an obstacle supplies its own route instead of the hidden survivor’s route',()=>{
  const {g,z}=street([{a:[3,-8],b:[3,2],r:.09,h:3,y:0}])
  z.pace=3;z.pursuit=3
  g.horde.hear([8,0],45,6)
  let around=false
  for(let i=0;i<150;i++){
    run(g,2/60)
    assert.ok(!g.space.solid(z.p,0,.28))
    if(z.p[1]>2)around=true
  }
  assert.ok(around&&dist(z.p,[8,0])<1.5,'stopped at '+z.p)
})

test('different sound routes share walls but keep their own costs and refresh after a door opens',()=>{
  const {g}=street([{a:[3,-8],b:[3,2],r:.09,h:3,y:0,door:'gate'}])
  const f=g.horde.flow,goals=[[8,0],[0,8],[9,1],[11,1],[0,11]]
  for(const open of [false,true]){
    if(open){g.space.open.add('gate');g.navVersion++}
    f.update(g)
    const original=f.cost.slice()
    for(const [i,p] of goals.entries()){
      const costs=f.trail(g,p)
      const check=new Flow()
      check.update(g,true,p)
      assert.deepEqual(costs,check.cost)
      assert.equal(f.trail(g,p),costs)
      if(i===0){
        assert.equal(f.trail(g,goals[1]),undefined)
        assert.equal(costs[f.index([0,0])]===8,open)
      }
      g.time+=.11
    }
    assert.deepEqual(f.cost,original)
    assert.equal(f.trails.length,4)
    assert.equal(f.trail(g,g.p),f.cost)
  }
})
