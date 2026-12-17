import test from 'node:test'
import assert from 'node:assert/strict'
import {pose,PeerMotion} from '../src/coop-session.js'
import {world} from './fixture.mjs'

const wire=x=>JSON.parse(JSON.stringify(x))
function runner(){
  const g=world()
  g.p=[0,0];g.velocity=[4,0];g.speed=4;g.yaw=0;g.camYaw=.99;g.pitch=.64;g.focus=true
  g.equip={gun:'fw003',back:'ruck'}
  const motion=new PeerMotion()
  function sample(ms,arrival=ms,deliver=true){
    g.time=ms/1000
    g.p=[g.time*4,0]
    const data=wire({...pose(g,false,true),seq:ms})
    if(deliver)motion.add(data,arrival)
    return data
  }
  return {g,motion,sample}
}

test('reload cannot hide an intervening shot, including across a missing sample',()=>{
  const {g,motion,sample}=runner()
  sample(0)
  g.shotFX={time:.043,id:'fw003',serial:77,point:{p:[5,-3],y:1},surface:'actor'}
  g.reload={id:'fw003',progress:.02}
  sample(100,100,false)
  const next=sample(200)
  motion.add(next,202)
  const s=motion.sample(320)
  assert.deepEqual(s.events.map(e=>e[2]),['shot','reload'])
  assert.equal(s.events[0][4],77)
  assert.deepEqual(s.velocity,[4,0])
  assert.equal(s.camYaw,.99)
  assert.equal(s.wear[1],'ruck')
  sample(300)
  assert.equal(motion.sample(420).events.length,0)
})

test('remote playback advances through a short packet gap and then stops',()=>{
  const {motion,sample}=runner()
  sample(0);sample(100)
  const a=motion.sample(255)
  assert.ok(a.p[0]>.4&&a.p[0]<.72)
  const b=motion.sample(550)
  assert.ok(b.p[0]<=.8)
  assert.equal(b.speed,0)
  assert.equal(motion.sample(5300),null)
})

test('packet jitter does not alter time between server samples or reverse a strafe',()=>{
  const {g,motion,sample}=runner()
  sample(0)
  sample(100,170);sample(200,200)
  let x=0
  for(let now=200;now<4000;now+=10){
    if(now>200&&now%100===0)sample(now,now+(now%200?60:0))
    const a=motion.sample(now)
    assert.ok(a.p[0]>=x)
    assert.ok(Math.abs(a.p[0]-(now-motion.delay)*.004)<.1)
    assert.equal(g.yaw,a.yaw)
    x=a.p[0]
  }
  assert.ok(motion.jitter>10&&motion.delay>105&&motion.delay<=180)
  assert.ok(motion.frames.length<=8)
})

test('sustained slow simulation cannot age out fresh shots or pin new remote movement',()=>{
  const {g,motion,sample}=runner()
  sample(0)
  const serials=[]
  let x=0
  for(let i=1;i<=45;i++){
    const at=100*i,arrival=250*i
    g.shotFX={time:at/1000,id:'fw003',serial:i}
    sample(at,arrival)
    for(let j=0;j<250;j+=10){
      const current=motion.sample(arrival+j)
      assert.ok(current.p[0]>=x)
      x=current.p[0]
      serials.push(...current.events.filter(e=>e[2]==='shot').map(e=>e[4]))
    }
  }
  assert.deepEqual(serials,Array.from({length:45},(_,i)=>i+1))
  assert.equal(motion.sample(12000).speed,0)
  assert.ok(x<=18.361)
})
