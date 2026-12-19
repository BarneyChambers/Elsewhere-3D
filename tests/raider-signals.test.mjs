import test from 'node:test'
import assert from 'node:assert/strict'
import {house} from './raid-house.mjs'
import {world,advance} from './fixture.mjs'
import {CoopWorld} from '../src/coop-world.js'
import {pose} from '../src/peer-motion.js'
import {advanceRaids} from '../src/raid-channel.js'
import {useDoor} from '../src/interaction.js'
import {dist2} from '../src/geo.js'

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

function lane(id='warden'){
  const party=setup(),{a,b,crew,sync}=party
  b.p=[0,-5];b.camYaw=b.yaw=b.pitch=0
  b.equip.gun=id;b.bag[id]=1;b.bag.ammo=12;b.loaded[id]=2
  for(const g of [a,b])g.space.open.add('willow/5')
  const [near,far,third,last]=crew.members
  near.p=[.67,-19];far.p=[-2,-19];third.p=[-4,-21];last.p=[3,-24]
  sync();sync()
  advanceRaids(b,Infinity)
  return {...party,near,far}
}

test('a real guest miss pins just the exposed guard once across pose delay, without another spend or hit',()=>{
  const {a,b,crew,sync,near,far,host,intent}=lane()
  const before=crew.members.map(m=>m.hp)
  b.horde.shoot()
  assert.equal(b.shotFX.surface,'wall')
  assert(b.shotFX.point.p[1]<-24)
  assert(!b.shotFX.hit)
  const resources=()=>[a.bag,b.bag,a.loaded,b.loaded,a.stats,b.stats,a.drops,b.drops]
  const bag=structuredClone(resources())
  // The first intent reaches the host before it has observed the firing pose.
  sync()
  assert(!near.pinnedUntil)
  sync()
  assert(near.pinnedUntil>a.time&&!far.pinnedUntil)
  const end=near.pinnedUntil
  advance(a,.15)
  assert(near.crouched)
  assert(!far.crouched)
  const copy=structuredClone(intent.at(-1))
  host.receive(copy)
  host.receive({...copy,seq:copy.seq+1})
  sync()
  assert.equal(near.pinnedUntil,end)
  assert.equal(a.horde.sounds.events.length,1)
  assert.deepEqual(crew.members.map(m=>m.hp),before)
  assert.deepEqual(resources(),bag)
})

test('a closed host door clips an open guest lane and protects the guard inside',()=>{
  const {a,b,near,far,sync}=lane()
  a.space.open.delete('willow/5')
  far.p=[-.65,-13]
  b.horde.shoot()
  assert(b.shotFX.point.p[1]<-24)
  sync();sync()
  assert(far.pinnedUntil>a.time)
  assert(!near.pinnedUntil)
  assert(!a.space.open.has('willow/5'))
  a.space.open.add('willow/5')
  sync()
  assert(!near.pinnedUntil,'a retry must not travel through a door opened later')
})

test('the host clips an overlong short-range cue at the actual reach of the held weapon',()=>{
  const {a,b,near,far,guest,sync}=lane('fw189')
  far.p=[-.65,-12]
  const send=guest.send
  guest.send=p=>{
    if(p.signals?.line)p.signals.line[6]=-25
    return send(p)
  }
  b.horde.shoot()
  sync();sync()
  assert(far.pinnedUntil>a.time)
  assert(!near.pinnedUntil)
})

test('a short gap in pose updates cannot replay a pass already heard before the gap',()=>{
  const {a,b,host,sync,near}=lane()
  b.horde.shoot()
  sync();sync()
  const end=near.pinnedUntil
  assert(end>a.time)
  a.time+=.2
  host.stale()
  host.update(.13,pose(b,false))
  sync()
  assert.equal(near.pinnedUntil,end)
})

test('one shot grazing a guard and hitting a second actor still has one damage receipt',()=>{
  const {a,b,near,far,sync,intent}=lane('courier')
  far.p=[0,-23]
  sync()
  advanceRaids(b,Infinity)
  const before=far.hp,healthy=near.hp
  b.horde.shoot()
  assert.equal(b.shotFX.surface,'actor')
  const commands=()=>intent.flatMap(p=>p.commands).filter(c=>c[0]==='raid')
  sync()
  assert.equal(commands().length,1)
  assert(far.hp<before)
  const hp=far.hp
  sync();sync()
  assert(near.pinnedUntil>a.time)
  assert.equal(near.hp,healthy)
  assert.equal(far.hp,hp)
  assert.equal(commands().length,1)
  assert.equal(b.bag.ammo,11)
})

test('a held bolt launcher, a switched gun and an expired send cannot project an incoming line',()=>{
  for(const mode of ['fw190','switched','congested']){
    const {a,b,near,guest,sync,intent}=lane(mode==='fw190'?mode:'warden')
    b.horde.shoot()
    if(mode==='fw190')assert.equal(b.shotFX.surface,'projectile')
    if(mode==='switched')b.equip.gun='courier'
    if(mode==='congested'){
      const send=guest.send
      guest.send=()=>false
      sync();sync();sync();sync()
      guest.send=send
    }
    sync();sync()
    assert(!intent.some(p=>p.signals?.line),mode)
    assert(!near.pinnedUntil)
    assert.equal(a.horde.sounds.events.length,1)
  }
})

test('a line requires a matching, recent held firing pose and a recent host snapshot',()=>{
  const {host,b,guest,sync,near}=lane()
  let packet
  guest.send=p=>{packet=structuredClone(p)}
  b.horde.shoot()
  sync()
  const shot=packet.signals.line
  assert(shot)
  const kit=host.peer.kit.slice()
  const offer=(change=()=>{})=>{
    const line=shot.slice()
    const seq=host.seen+1
    line[0]=seq
    change(line)
    host.receive({kind:'intent',seq,commands:[],signals:{line}})
    assert(!near.pinnedUntil)
  }
  for(const sample of [null,['courier',0,false,'shot',0],['warden',0,false,'idle',0],
    ['warden',0,false,'shot',.9],['warden',0,false,'shot',-1]]){
    host.peer.kit=sample
    offer()
  }
  host.peer.kit=kit
  offer(row=>row.pop())
  offer(row=>row[1]=host.sent+1)
  offer(row=>row[2]=NaN)
  offer(row=>row[4]=Infinity)
  offer(row=>row[6]=-300)
  host.peer.yaw=Math.PI
  offer()
  host.peer.yaw=0
  for(let i=0;i<7;i++){host.full=0;sync()}
  offer()
})

test('a guest door action emits one sound on each seat and one hearing event on the host',()=>{
  const {a,b,sync}=setup()
  b.p=[0,-14]
  sync()
  let heard=0,local=0
  a.sound=id=>{if(id==='door')heard++}
  b.sound=id=>{if(id==='door')local++}
  const [{door}]=b.raids.sites.values()
  assert(useDoor(b,door))
  sync();sync()
  assert(a.space.open.has(door.id))
  assert.equal(local,1)
  assert.equal(heard,1)
  assert.equal(a.horde.sounds.events.length,1)
})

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

test('a moving guest throws a real lure the full distance and the host searches its landing',()=>{
  const {a,b,crew,sync}=setup()
  b.p=[22.49,-10];b.camYaw=-Math.PI/2
  sync()
  // Two metres of movement since the host's latest pose, then 15.49 m
  // of flight. The guest keeps moving after the throw.
  b.p=[20.49,-10]
  assert(b.use('lure'))
  assert(Math.abs(Math.sqrt(dist2(b.p,b.lure.p))-15.49)<.001)
  const landing=b.lure.p
  sync()
  assert.equal(a.horde.sounds.events.length,1)
  assert(dist2(a.horde.sounds.events[0].p,landing)<.01**2)
  assert(!b.bag.lure&&a.bag.lure===1)
  b.p=[27,-31]
  sync()
  advance(a,.42)
  assert.equal(crew.phase,'investigate')
  assert.equal(crew.trail.kind,'lure')
  let reached=false
  for(let i=0;i<60;i++){
    advance(a,.17)
    assert(dist2(crew.trail.p,landing)<.01**2)
    if(crew.members.some(m=>m.state==='search'&&dist2(m.p,landing)<1.6**2))reached=true
  }
  assert(reached)
  assert(crew.members.every(m=>!m.shots))
})

test('a guest lure cannot pass a closed host door or extend unrelated decoy ranges',()=>{
  const {a,b,host,sync}=setup()
  b.p=[0,-5];b.camYaw=0
  sync()
  b.space.open.add('willow/5')
  assert(b.use('lure'))
  assert(b.lure.p[1]<-16)
  sync()
  assert(!a.horde.sounds.events.length)
  for(const row of [[21,-5,0,47,true,false],[10,-5,0,61,true,false]]){
    host.receive({kind:'intent',seq:host.seen+1,commands:[],signals:{noise:row}})
    assert(!a.horde.sounds.events.length)
  }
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
