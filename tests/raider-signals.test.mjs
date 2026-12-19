import test from 'node:test'
import assert from 'node:assert/strict'
import {house} from './raid-house.mjs'
import {world,advance} from './fixture.mjs'
import {CoopWorld} from '../src/coop-world.js'
import {pose} from '../src/peer-motion.js'

function setup(){
  const [a,b]=Array.from({length:2},()=>{
    const g=world({},house())
    g.readyAtSpawn()
    g.raids.update(0)
    return g
  })
  const intent=[],[crew]=a.raids.groups.values()
  const host=new CoopWorld(a,{host:true,send:p=>guest.receive(structuredClone(p))})
  const guest=new CoopWorld(b,{host:false,send:p=>{intent.push(p);host.receive(structuredClone(p))}})
  const sync=()=>{
    guest.update(.13,pose(a,false))
    host.update(.13,pose(b,false))
  }
  a.p=[-18,-30]
  b.p=[-7.6,-20]
  sync()
  sync()
  assert(b.raids.remote)
  return {a,b,host,guest,crew,sync,intent}
}

test('a guest can call a scout to a fixed point out of view with neither seat firing',()=>{
  const {a,b,crew,sync,intent,host}=setup()
  b.signal()
  sync()
  const packet=structuredClone(intent.at(-1))
  b.p=[18,-32]
  sync()
  advance(a,.7)
  assert.equal(crew.phase,'investigate')
  assert.deepEqual(crew.trail.p,[-7.6,-20])
  assert.equal(a.horde.sounds.events.length,1)
  host.receive(packet)
  sync()
  assert.equal(a.horde.sounds.events.length,1)
  advance(a,1.8)
  assert(crew.members.some(s=>s.travel>1))
  assert(crew.members.every(s=>!s.shots))
})

test('the visitor’s actual footwear noise and torch matter on the host',()=>{
  for(const quiet of [true,false]){
    const {a,b,sync,crew}=setup()
    b.crouch=quiet
    advance(b,.32,{s:true,run:!quiet,slow:quiet})
    sync()
    advance(a,.42)
    assert.equal(crew.phase,quiet?'idle':'investigate')
    if(!quiet)continue
    b.p=[0,-10]
    sync()
    advance(a,.53)
    assert.equal(crew.phase,'idle')
    b.torch=true
    sync()
    advance(a,.37)
    assert.equal(crew.phase,'warn')
    sync()
    assert.equal(b.raids.notice?.phase,'warn')
    assert(!a.raids.notice)
  }
})

test('unloaded, separated or invented private noises do not start searches',()=>{
  const {a,b,host,guest,sync,crew}=setup()
  const receive=signals=>host.receive({kind:'intent',commands:[],seq:host.seen+1,signals})
  for(const row of [[-80,-20,0,74,false,false],[-7,-20,10,74,false,false],
    [-7,-20,0,999,false,false],[-7,-20,0,74,'loud',false],[NaN,-17,0,74,false,false],null]){
    receive({noise:row})
  }
  assert(!a.horde.sounds.events.length)
  b.signal()
  b.p=[145,-20]
  sync()
  assert(!b.raids.remote)
  guest.stale()
  b.p=[-7.6,-20]
  sync()
  sync()
  advance(a,.42)
  assert.equal(crew.phase,'idle')
})

test('partial recognition reaches just the crouching visitor and stops at a solid door',()=>{
  const {a,b,sync}=setup()
  b.p=[0,-10.7]
  b.crouch=true
  a.space.open.add('willow/5')
  sync()
  advance(a,.32)
  sync()
  assert(!a.raids.glance)
  assert(b.raids.glance?.amount>0&&b.raids.glance.amount<1)
  assert(!b.raids.notice)
  a.space.open.delete('willow/5')
  advance(a,.72)
  sync()
  assert(!b.raids.glance)
})
