import test from 'node:test'
import assert from 'node:assert/strict'
import {advance,world} from './fixture.mjs'
import {house} from './raid-house.mjs'
import {dist2} from '../src/geo.js'

function setup(){
  const g=world({},house())
  g.raids.update(0)
  const group=[...g.raids.groups.values()][0]
  const a=group.members[0]
  for(const other of group.members.splice(1))g.raids.actors.delete(other.id)
  a.p=a.post=a.moveTo=[0,-19]
  a.stun=5
  g.p=[0,-16.75]
  g.camYaw=g.yaw=0
  return {g,a}
}

test('walking, sprinting and dodging cannot tunnel through a live defender',()=>{
  for(const rate of [30,60,120]){
    const {g,a}=setup()
    advance(g,1,{w:true,run:true},rate)
    assert.ok(g.p[1]>a.p[1]&&dist2(g.p,a.p)>.59**2)
    assert.ok(g.p[1]<-17.6)
    const z=g.p[1]
    advance(g,.38,{s:true},rate)
    assert.ok(g.p[1]>z+.3)
    assert.equal(g.evade('KeyW'),true)
    advance(g,.45,{},rate)
    assert.ok(g.p[1]>=a.p[1]+.59)
    g.raids.hurt(a,250)
    advance(g,1.22,{w:true,run:true},rate)
    assert.ok(g.p[1]<a.p[1]-.1)
  }
})
test('a player within reach can slide past a shoulder or separate after a resync',()=>{
  const {g,a}=setup()
  g.p=[0,-18.8]
  advance(g,.32,{s:true})
  assert.ok(dist2(g.p,a.p)>.7**2)
  g.p=[.5,-18.55]
  advance(g,.6,{w:true,d:true})
  assert.ok(g.p[0]>1&&g.p[1]<-19)
})
test('a driver can be hit on foot by a vehicle even on an otherwise empty road',()=>{
  for(const sign of [1,-1]){
    const {g,v,a}=collision(sign*14,2.95)
    assert.equal(g.enemies.length,0)
    advance(g,.2,sign>0?{w:true}:{s:true})
    assert.equal(a.hp,0)
    assert.equal(g.stats.drivers,1)
    assert.equal(g.stats.kills,0)
    assert.ok(v.hp<100)
    assert.equal(g.drops.length,1)
  }
})
function collision(speed,offset){
  const g=world()
  const v={id:'ride',type:'car',model:0,yaw:0,u:[0,-1],p:[0,0],y:0,v:speed,hp:100,fuel:95}
  g.vehicles[v.id]=v;g.driving=v.id;g.camYaw=g.yaw=0
  g.p=v.p.slice();g.speed=Math.abs(speed)
  g.reindex()
  const p=[0,-offset*Math.sign(speed||1)]
  g.raids.driverOut({id:'street/9',p:[3,0]},{p,y:0},'carjack')
  const a=[...g.raids.actors.values()][0]
  a.stun=1
  return {g,v,a}
}
test('a glancing impact applies once and adjacent lanes, parked cars and raised floors are safe',()=>{
  const {g,a}=collision(6.2,2.55)
  advance(g,.186,{w:true})
  assert.ok(a.hp>0&&a.hp<100)
  const hp=a.hp
  advance(g,.18)
  assert.equal(a.hp,hp)
  for(const [speed,x,y] of [[0,0,0],[14,2.1,0],[14,0,3.1]]){
    const {g,v,a}=collision(speed,2.6)
    a.p[0]=x;a.y=y
    advance(g,.32)
    assert.equal(a.hp,100)
    assert.equal(v.hp,100)
  }
})
