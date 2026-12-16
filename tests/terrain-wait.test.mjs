import test from 'node:test'
import assert from 'node:assert/strict'
import {flat,input,world} from './fixture.mjs'
import {facing,tileAt} from '../src/geo.js'
import {moveCar} from '../src/car-impact.js'
import {makeCaravan,hitch,socket} from '../src/caravan.js'
import {vacantHitch} from '../src/tow.js'
import {handling} from '../src/tuning.js'

function tick(g,controls={},frames=1){
  for(let i=0;i<frames;i++)g.update(1/60,{...input,...controls})
}
function driving(z,speed){
  const g=world({mode:'explore'})
  const v={id:'car',p:[0,z],u:facing(0),y:0,yaw:0,model:0,v:speed,hp:100,fuel:95,modified:true}
  g.vehicles.car=v;g.driving=v.id;g.camYaw=g.yaw=0;g.p=v.p.slice()
  g.reindex()
  return {g,v}
}

test('walking waits for the exact missing sector and clears on release or arrival',()=>{
  const g=world({mode:'explore'},flat(-2,-1))
  g.p=[-256,-191.996];g.camYaw=0
  tick(g,{w:true},10)
  assert.equal(tileAt(g.waitingTerrain),'-2:-2')
  assert.equal(tileAt(g.p),'-2:-1')
  tick(g)
  assert.equal(g.waitingTerrain,null)
  tick(g,{w:true})
  assert.ok(g.waitingTerrain)
  g.integrate(flat(-2,-2))
  tick(g,{w:true})
  assert.equal(g.waitingTerrain,null)
  assert.equal(tileAt(g.p),'-2:-2')
})

test('a seam wall cannot eject a survivor onto missing ground and NPC probes stay private',()=>{
  const wall={a:[-1,-63.84],b:[1,-63.84],h:2,r:.055,y:0}
  const g=world({mode:'explore'},flat(0,0,[wall]))
  const p=[0,-63.93]
  tick(g)
  assert.deepEqual(g.space.move(p,[0,-1],0),p)
  assert.equal(g.waitingTerrain,null)
  assert.deepEqual(g.space.move(p,[.01,0],0,.33,1.74,null,g),p)
  assert.equal(tileAt(g.waitingTerrain),'0:-1')
})

test('a fast car can stop at a missing tile and accelerate normally after streaming',()=>{
  const {g,v}=driving(-62.11,31)
  tick(g,{w:true})
  assert.equal(tileAt(g.waitingTerrain),'0:-1')
  tick(g,{w:true},30)
  assert.ok(v.p[1]-1.86>=-64&&v.hp===100&&v.v===0)
  assert.ok(g.waitingTerrain)
  g.integrate(flat(0,-1))
  tick(g,{w:true})
  assert.equal(g.waitingTerrain,null)
  assert.ok(v.v>0&&v.v<1)
  tick(g,{w:true},60)
  assert.ok(v.p[1]<-64)
})

test('water, idling and rolling unattended cars cannot raise a terrain notice',()=>{
  const {g,v}=driving(-63,0)
  tick(g)
  assert.equal(g.waitingTerrain,null)
  const loose={...v,id:'loose',p:[12,-62],v:20}
  assert.equal(moveCar(g,loose,loose.u,[12,-62.4],handling(loose)),false)
  assert.equal(g.waitingTerrain,null)
  const wet=driving(-20,21)
  wet.g.space.water=p=>p[1]<-22
  tick(wet.g,{w:true},18)
  assert.equal(wet.g.waitingTerrain,null)
  assert.equal(wet.v.v,0)
})

test('a reversing caravan waits without stretching the hitch or flagging parking previews',()=>{
  const {g,v}=driving(56.57,0)
  tick(g)
  assert.equal(vacantHitch(g,v),false)
  assert.equal(g.waitingTerrain,null)
  const t=makeCaravan(v,'tour')
  v.tow=t.id;g.caravans[t.id]=t;v.v=-4
  g.reindex()
  tick(g,{s:true},30)
  assert.equal(tileAt(g.waitingTerrain),'0:1')
  assert.ok(t.p[1]+1.827<64)
  assert.deepEqual(hitch(v),socket(t))
  g.integrate(flat(0,1))
  tick(g,{s:true},90)
  assert.equal(g.waitingTerrain,null)
  assert.ok(t.p[1]>64)
})
