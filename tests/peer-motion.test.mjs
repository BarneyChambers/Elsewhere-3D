import test from 'node:test'
import assert from 'node:assert/strict'
import {pose,PeerMotion} from '../src/coop-session.js'
import {packPeer,unpackPeer} from '../src/peer-wire.js'
import {tickBoard,updateBoard} from '../src/boarding.js'
import {planVault,travelFrame} from '../src/traversal.js'
import {restStep,sit,stand,seatWeight} from '../src/seating.js'
import {flat,world,input} from './fixture.mjs'

const wire=x=>JSON.parse(JSON.stringify(x))
function sender(g,motion){
  let last
  const previous={}
  return ms=>{
    g.time=ms/1000
    const data={...pose(g,false,true),role:'guest',epoch:1,name:'Skye',outfit:'hiker'}
    const row=wire(packPeer(data,previous,false))
    last=unpackPeer(row,ms,ms,last)
    motion.add(last,ms)
    return row
  }
}

test('dedicated vault samples follow the curved approach, hand contact and landing through a dropped update',()=>{
  for(const h of [.74,2.1]){
    const g=world({mode:'explore'},flat(0,0,[{a:[-2,-.62],b:[2,-.62],h,y:0,r:.055,fence:true}]))
    const motion=new PeerMotion(),send=sender(g,motion)
    g.vault=planVault(g.space,g.p,g.y,[0,-1])
    assert(g.vault)
    g.vault.progress=.12;g.vault.private='must stay local'
    assert.equal(pose(g,false).vault,undefined)
    g.y=travelFrame(g,0).y
    const before=structuredClone({vault:g.vault,p:g.p,yaw:g.yaw})
    const row=send(0)
    assert.equal(row[23].private,undefined)
    assert.equal(row[23].kind,h>1?'fence':'vault')
    g.y=travelFrame(g,.2).y
    const delta=send(200)
    assert.equal(delta[22],null)
    assert.equal(delta[23].progress,g.vault.progress)
    const midway=motion.sample(motion.delay+100)
    const expected=travelFrame(before,.1)
    assert(Math.abs(midway.y-expected.y)<1e-9)
    assert(Math.abs(midway.p[1]-before.p[1])<1e-9)
    assert.deepEqual(midway.vault.ledge,g.vault.ledge)
    const gap=motion.sample(motion.delay+450)
    assert(Math.abs(gap.vault.progress-g.vault.progress-.09/g.vault.duration)<1e-9)
    assert.equal(gap.speed,0)
    g.y=travelFrame(g,2).y
    const clear=send(600)
    assert(clear.length<24)
    assert(!motion.sample(750).vault)
  }
})

test('chair approach, sitting and a hurried exit cross phases without sending a fixture or camera',()=>{
  const g=world({mode:'explore'}),motion=new PeerMotion(),send=sender(g,motion)
  assert(sit(g,{p:[0,-.82],front:[0,1],span:.5,depth:.66,y:.48,floor:0,inventory:['private']}))
  const start=send(0)
  assert.deepEqual(start[23].seat,{y:.48,depth:.66})
  assert.equal(start[23].view,undefined)
  assert.equal(pose(g,false).seat,undefined)
  restStep(g,input,.5)
  assert.equal(g.seat.phase,'enter')
  restStep(g,input,.31)
  send(100)
  restStep(g,input,.1)
  send(200)
  const entering=motion.sample(motion.delay+150).seat
  assert.equal(entering.phase,'enter')
  assert(Math.abs(entering.time-.36)<1e-9)
  assert(Math.abs(entering.weight-seatWeight('enter',.36))<1e-9)
  restStep(g,input,.6)
  send(300)
  assert.equal(motion.sample(motion.delay+300).seat.phase,'idle')
  stand(g,true)
  restStep(g,input,.08)
  send(400)
  const exit=motion.sample(motion.delay+350).seat
  assert.equal(exit.phase,'exit')
  assert(Math.abs(exit.time-2.58*.03)<1e-9)
  const gap=motion.sample(motion.delay+490).seat
  assert(Math.abs(gap.time-2.58*.17)<1e-9)
  assert(gap.weight<exit.weight)
  restStep(g,input,.4)
  send(550)
  assert(!motion.sample(motion.delay+600).seat)
})

test('entry and exit use the door and hand clock even through a short missing update',()=>{
  const tile=flat()
  tile.vehicles=[{id:'ride',p:[0,0],model:0,yaw:Math.PI/2,y:0}]
  const g=world({mode:'explore'},tile),v=g.vehicles.ride
  g.p=[0,1.77]
  for(const exit of [false,true]){
    g.drive(v)
    assert.equal(g.board.exit,exit)
    assert(!pose(g,false).car?.board)
    const motion=new PeerMotion(),send=sender(g,motion)
    tickBoard(g,input,exit?.68:g.board.travel+.3)
    const before=structuredClone(g.board)
    send(0)
    tickBoard(g,input,.1)
    send(100)
    for(const elapsed of [.05,.16,.19]){
      const shown=motion.sample(motion.delay+1000*elapsed)
      const expected={...before,elapsed:before.elapsed+elapsed}
      updateBoard(expected,v)
      assert.equal(shown.car.board.exit,exit)
      for(const k of ['angle','progress','seated','hold','door','travelled'])
        assert(Math.abs(shown.car.board[k]-expected[k])<1e-9,k)
      assert.deepEqual(shown.car.p,v.p)
      assert(Math.abs(shown.car.board.angle)>.1)
    }
    const received=motion.frames.at(-1).data.car.board
    assert.equal(received.elapsed,g.board.elapsed)
    assert.equal(received.camYaw,undefined)
    tickBoard(g,input,2)
    send(200)
    assert(!motion.sample(motion.delay+205).car?.board)
  }
})

test('the remote driver follows steering and clutch movement with a discrete release',()=>{
  const g=world(),motion=new PeerMotion(),send=sender(g,motion)
  const v=g.vehicles.ride={id:'ride',p:[0,0],model:0,yaw:0,y:0,v:0,manual:2,throwAge:.1,throwDir:-1,steer:-.6}
  g.driving=v.id
  send(0)
  v.throwAge=.2;v.steer=.4
  send(100)
  const m=motion.sample(motion.delay+50).car.trim
  assert(Math.abs(m.shift-.15)<1e-9&&Math.abs(m.hands+.1)<1e-9)
  assert.equal(m.direction,-1)
  v.throwAge=.57
  send(200)
  assert.equal(motion.sample(motion.delay+205).car.trim.shift,undefined)
})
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
