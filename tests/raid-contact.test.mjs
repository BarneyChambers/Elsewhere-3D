import test from 'node:test'
import assert from 'node:assert/strict'
import {advance,world} from './fixture.mjs'
import {house} from './raid-house.mjs'
import {infected} from '../src/horde.js'
import {dist} from '../src/geo.js'
import {validateSurvivor} from '../src/survivor-save.js'

function post(guards=1){
  const g=world({},house())
  g.raids.update(0)
  const group=[...g.raids.groups.values()][0]
  const a=group.members[0]
  for(const other of group.members.splice(guards))g.raids.actors.delete(other.id)
  a.p=a.post=a.moveTo=[0,-19];a.yaw=0;a.look=0
  return {g,group,a}
}
function intruder(g,p){
  const z=infected('test/breach',p,121)
  z.wander=1
  z.alert=6
  g.enemies.push(z)
  return z
}

test('defenders shoot an infected inside the house without crediting the player or breaking the truce',()=>{
  const {g,a,group}=post()
  const z=intruder(g,[0,-16.55])
  z.hp=18
  advance(g,2.3)
  assert.ok(a.shots>0)
  assert.ok(z.hp<=0)
  assert.ok(Object.hasOwn(g.killed,z.id))
  assert.equal(group.phase,'idle')
  assert.equal(g.health,100)
  assert.equal(g.stats.kills||0,0)
  assert.equal(g.stats.assists||0,0)
  assert.equal(g.stats.raiders||0,0)
  assert.ok(g.horde.noise)
  validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())))
})

test('an infected can bite a distracted guard, leave one bag, and cannot credit the player',()=>{
  const {g,a}=post()
  a.hp=7;a.delay=8
  const z=intruder(g,[0,-17])
  advance(g,2.4)
  assert.ok(z.hp>0)
  assert.equal(a.hp,0)
  assert.ok(Object.hasOwn(g.killed,a.id))
  assert.equal(g.stats.raiders||0,0)
  assert.equal(g.stats.holdouts||0,0)
  assert.equal(g.health,100)
  assert.equal(g.drops.filter(o=>o.id==='drop/'+a.id).length,1)
  assert.equal(g.raids.hurt(a,20,{infected:true}),false)
})

test('masonry, closed doors and underground layers stop both sides of a raid',()=>{
  for(const kind of ['door','wall','metro','floor']){
    const {g,a}=post()
    const x=kind==='wall'?2:0
    a.p=a.post=a.moveTo=[x,-16.48]
    const z=intruder(g,[x,kind==='door'||kind==='wall'?-15.58:-17.35])
    if(kind==='metro')z.metro='tube'
    if(kind==='floor')a.y=3.51
    const hp=z.hp
    advance(g,1.1)
    assert.equal(a.shots,0,kind)
    assert.equal(z.hp,hp,kind)
    assert.equal(a.hp,124,kind)
  }
})

test('a survivor on the line of fire is protected by the warning grace period',()=>{
  const {g,a}=post()
  g.p=[0,-17.8]
  const z=intruder(g,[0,-16.5])
  z.wait=3
  advance(g,.95)
  assert.equal(g.raids.notice.phase,'warn')
  assert.equal(g.health,100)
  assert.equal(a.shots,0)
})

test('an ejected driver is vulnerable on foot even while the player retreats',()=>{
  const g=world()
  const v={id:'street/7',p:[0,-6]}
  g.raids.driverOut(v,{p:[2,-6],y:0},'carjack',8)
  const a=[...g.raids.actors.values()][0]
  a.stun=2
  intruder(g,[2,-6.81])
  advance(g,1.5)
  assert.equal(a.hp,0)
  assert.equal(g.stats.drivers||0,0)
  assert.equal(g.stats.carjacks,1)
  assert.equal(g.stats.kills||0,0)
})

test('a scout caught reloading falls back under covering fire while the chief stays home',()=>{
  const {g,group,a:chief}=post(4)
  g.space.open.add('willow/5')
  g.p=[21,-8]
  const scout=group.members.at(-1)
  scout.p=[0,-8]
  scout.reload=1.93
  scout.delay=4.2
  const gap=dist(scout.p,scout.post)
  const z=intruder(g,[1.7,-6.76])
  z.hp=68;z.wait=6
  advance(g,1.58)
  assert(dist(scout.p,scout.post)<gap-3)
  assert(!scout.shots)
  advance(g,2.76)
  assert(group.members.some(b=>b!==scout&&b!==chief&&b.shots>0),'a teammate covered the withdrawal')
  assert(g.space.room(chief.p,chief.y))
  assert(g.space.room(scout.p,scout.y))
  assert.equal(g.health,100)
  assert.equal(g.stats.kills||0,0)
  validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())))
})

test('a trapped sentry has to keep the survivor clear of a covering shot',()=>{
  const {g,group}=post(4)
  const a=group.members.at(-1)
  g.space.open.add('willow/5')
  a.p=[-1.7,-9]
  g.p=[0,-8]
  const z=intruder(g,[0,-7.8])
  z.wait=4
  const hp=z.hp
  // Keep the bystander between the guard and the infected throughout.
  for(let i=0;i<30;i++){g.time+=.04;g.raids.update(.04)}
  assert.equal(z.hp,hp)
  assert.equal(g.health,100)
  assert.equal(group.members.reduce((n,b)=>n+b.shots,0),0)
})
