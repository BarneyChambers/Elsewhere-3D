import test from 'node:test'
import assert from 'node:assert/strict'
import {flat,world,advance} from './fixture.mjs'
import {infected} from '../src/horde.js'
import {dist,heading,sub} from '../src/geo.js'

function street(solids=[],p=[0,0],force=false){
  const g=world({mode:'explore'},flat(0,0,solids)),z=infected('listener',p,7,force)
  g.enemies=[z];g.p=[-50,0];g.volume=0;g.clock=720
  z.sight=0;z.yaw=0
  return {g,z}
}
function run(g,seconds){
  for(let i=0;i<seconds*60;i++){g.time+=1/60;g.horde.update(1/60)}
}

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
