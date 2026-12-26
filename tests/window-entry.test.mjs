import test from 'node:test'
import assert from 'node:assert/strict'
import {breakCrossed} from '../src/windows.js'
import {windowTarget} from '../src/window-repair.js'
import {injuryClip} from '../src/injured-motion.js'
import {world,flat,advance} from './fixture.mjs'
import {infected} from '../src/horde.js'
import {paneKey} from '../src/windows.js'
function setup(saved){
  const cut={x:4,w:1.5,b:.81,h:1.7}
  const wall={room:'store',a:[-4,-1],u:[1,0],out:[0,-1],wall:0,y:0,rise:3.14,levels:[[cut],[{...cut}]]}
  const data=flat(0,0,[{a:wall.a,b:[4,-1],r:.055,y:-.3,h:7,glazing:wall}])
  const room={id:'store',y:0,p:[[-4,-1],[4,-1],[4,6],[-4,6]],box:[-4,-1,4,6],door:[-4,5]}
  data.rooms.push(room)
  const g=world({mode:'survival',saved},data)
  const z=saved?g.enemies[0]:infected('byWindow',[0,-1.71],g.seedInt,true)
  if(!saved)g.enemies=[z]
  if(!saved)g.p=[0,.01]
  g.room=room;g.aim={p:g.p,y:1.42,axis:[0,0,-1]}
  if(!saved){g.bag.wood=2;delete g.equip.gun;delete g.equip.blade}
  return {g,z,cut,wall,id:paneKey(wall,cut,0)}
}

const crack=g=>breakCrossed(g,{p:g.p,y:1.24},{p:[0,-2],y:1.34})
// A broken pane on load has no ongoing shatter. A fresh break can turn
// the listener to a second intact pane and start a separate attack.
function alreadyBroken(g,id){
  g.brokenPanes[id]=true;g.glassVersion=1
}

test('hitting a reachable pane shatters it once and aiming E patches exactly that opening',()=>{
  const {g,id}=setup()
  g.enemies=[]
  g.horde.strike()
  advance(g,.5)
  assert.deepEqual(g.brokenPanes,{[id]:true})
  assert.equal(g.prompt.action,'window')
  assert.match(g.prompt.label,/1 timber/)
  g.aim.axis=[1,0,0]
  g.interact()
  assert.equal(g.bag.wood,2)
  g.aim.axis=[0,0,-1]
  g.interact()
  assert.equal(g.bag.wood,1)
  assert.equal(g.space.patches.get(id),g.structures[0])
  assert.equal(g.structures[0].y,.81)
  assert.match(g.prompt.label,/Recover/)
  const restored=setup(JSON.parse(JSON.stringify(g.snapshot()))).g
  assert.equal(restored.space.patches.size,1)
  assert.equal(restored.structures[0].y,.81)
  for(const [p,q] of [[[0,0],[0,-2]],[[0,-2],[0,0]]]){
    assert.ok(restored.space.project(p,1.32,q,1.32)<.5)
    assert.equal(restored.space.project(p,4.53,q,4.53),1)
  }
  restored.p=[0,-2]
  restored.aim={p:restored.p,y:1.39,axis:[0,0,1]}
  restored.interact()
  assert.equal(restored.bag.wood,2)
  assert.equal(restored.space.patches.size,0)
  assert.equal(restored.structures.length,0)
  assert.ok(restored.brokenPanes[id])
  assert.equal(restored.space.project([0,0],1.32,[0,-2],1.32),1)
})

test('no free boards, no patch through a wall, door boards work when out of timber',()=>{
  const {g}=setup()
  assert.ok(crack(g))
  delete g.bag.wood
  g.interact()
  assert.equal(g.structures.length,0)
  assert.match(g.prompt.label,/Need 1 timber/)
  g.bag.board=1
  g.space.setDynamic([{id:'shelf',p:[0,-.47],y:0,u:[1,0],w:1.31,h:2.24,d:.2}])
  assert.equal(windowTarget(g),undefined)
  g.space.setDynamic([])
  g.interact()
  assert.equal(g.structures[0].material,'board')
  assert.ok(!g.bag.board)
  g.p=[0,1.46]
  advance(g,7)
  assert.equal(g.enemies[0].ingress,undefined)
  assert.ok(g.enemies[0].p[1]<-1)
  assert.equal(g.health,100)
})

test('a slow climb has a raised middle, no bite in transit, and resumes inside after a save',()=>{
  const {g,z,id}=setup()
  g.p=[0,1.56]
  assert.ok(crack(g))
  advance(g,2)
  assert.equal(z.ingress.id,id)
  assert.ok(z.ingress.progress>.36&&z.ingress.progress<.66)
  assert.ok(z.floorY>.78)
  assert.deepEqual(injuryClip(z,0,g.time),['window',z.ingress.progress])
  assert.equal(z.attack,0)
  assert.equal(g.health,100)
  const saved=JSON.parse(JSON.stringify(g.snapshot()))
  const {g:next,z:actor}=setup(saved)
  assert.deepEqual(actor.ingress,z.ingress)
  advance(next,2.9)
  assert.ok(!actor.ingress)
  assert.ok(actor.p[1]>-.69)
  assert.ok(!next.space.solid(actor.p,0,.29))
  assert.ok(!next.space.open.has('store'))
  assert.equal(next.health,100)
})

test('one climber at a time and no boarding over a body on the sill',()=>{
  const {g,z}=setup()
  g.p=[0,1.21];g.aim.p=g.p
  g.enemies.push(infected('second',[.34,-2.36],g.seedInt,true))
  assert.ok(crack(g))
  advance(g,1.8)
  assert.equal(g.enemies.filter(a=>a.ingress).length,1)
  assert.ok(z.ingress)
  g.interact()
  assert.equal(g.structures.length,0)
  assert.equal(g.bag.wood,2)
  g.horde.hurt(z,500)
  assert.ok(!z.ingress)
  assert.ok(z.p[1]<-1.3)
  g.interact()
  assert.equal(g.space.patches.size,1)
})

test('a hole upstairs gives no shortcut. Entry still needs the full sequence at the intact ground pane',()=>{
  const runs=[]
  for(const upper of [false,true]){
    const {g,z,cut,id,wall}=setup()
    g.p=[0,1.38]
    if(upper)alreadyBroken(g,paneKey(wall,cut,1))
    const sounds=[],steps=[]
    g.sound=name=>{if(['windowKnock','shatter','climb'].includes(name))sounds.push(name)}
    for(let tick=0;tick<300&&!z.ingress;tick++){
      advance(g,1/60)
      assert.equal(g.health,100)
      if(!g.brokenPanes[id])assert.ok(!z.ingress&&z.p[1]<-1)
      steps.push([z.p.slice(),!!z.ingress,!!g.brokenPanes[id]])
    }
    assert.ok(g.brokenPanes[id]&&z.ingress?.id===id)
    assert.deepEqual(sounds,['windowKnock','windowKnock','shatter','climb'])
    runs.push(steps)
  }
  assert.deepEqual(...runs)
})

test('pre-boarded and obstructed panes never give a ground enemy a shortcut',()=>{
  for(const kind of ['boarded','blocked']){
    const {g,z,cut,id}=setup()
    g.p=[0,1.38]
    if(kind==='boarded')cut.boards=[[.22,.08]]
    if(kind==='blocked')g.space.setDynamic([{id:'cabinet',p:[0,-.44],u:[1,0],y:0,w:2,h:2.1,d:.57}])
    alreadyBroken(g,id)
    advance(g,5)
    assert.ok(!z.ingress,kind)
    assert.ok(z.p[1]<-1,kind)
    assert.equal(g.health,100)
  }
})

test('a fresh upper shatter can draw a listener but a climb still requires a second break downstairs',()=>{
  const {g,z,wall,cut,id}=setup(),upper=paneKey(wall,cut,1),glass=[]
  g.p=[0,1.38]
  g.sound=(key,p,amp,y)=>{if(key==='shatter')glass.push(y)}
  assert.ok(breakCrossed(g,{p:g.p,y:4.41},{p:z.p,y:4.48}))
  assert.ok(g.brokenPanes[upper]&&!g.brokenPanes[id])
  assert.equal(g.horde.sounds.events[0].y,wall.rise)
  for(let i=0;i<300&&!z.ingress;i++){
    if(!g.brokenPanes[id])assert.ok(z.p[1]<-1)
    advance(g,1/60)
  }
  assert.ok(g.brokenPanes[id])
  assert.equal(glass.length,2)
  assert.ok(glass[0]>wall.rise&&glass[1]<wall.rise)
  assert.equal(z.ingress.id,id)
})

test('an open pane behind a listener cannot expose a crouching occupant or redirect an outdoor sound',()=>{
  const {g,z,id}=setup()
  g.clock=720;g.crouch=true;g.p=[0,2.42]
  alreadyBroken(g,id)
  Object.assign(z,{force:false,alert:0,dormant:true,sight:0,yaw:0})
  advance(g,.4)
  assert.ok(!z.see&&!z.alert&&!z.memory&&!z.ingress)
  g.horde.hear([0,-9],27,1)
  advance(g,1.5)
  assert.deepEqual(z.memory,[0,-9])
  assert.ok(z.p[1]<-2.5&&!z.ingress&&!z.press)
})

test('a continuous look through glass follows the occupant only while the pane is clear',()=>{
  const {g,z,id}=setup()
  Object.assign(g,{clock:720,p:[0,3.64],torch:false,rain:0})
  Object.assign(z,{force:false,alert:0,dormant:true,sight:0,yaw:Math.PI})
  const sample=()=>{
    g.time+=.11
    g.horde.sense(z,5.35,g)
    assert.ok(!z.see&&!z.attack&&!z.ingress)
  }
  sample()
  assert.ok(z.focus&&!z.memory)
  for(let i=0;i<14&&!z.memory;i++)sample()
  assert.deepEqual(z.memory,g.p)
  assert.equal(z.paneSight,g.time)
  g.p[0]+=.24
  sample()
  assert.deepEqual(z.memory,g.p)
  assert.ok(!z.focus)
  const seen=z.memory.slice()
  g.space.patches.set(id,true)
  g.p[0]+=.24
  sample()
  assert.equal(z.paneSight,undefined)
  assert.deepEqual(z.memory,seen)
  g.space.patches.delete(id)
  sample()
  assert.ok(z.focus&&!z.paneSight)
  assert.deepEqual(z.memory,seen)
})

test('a sound in an empty shop still leads through its broken window after the occupant has left',()=>{
  const {g,z,id}=setup()
  assert.ok(crack(g))
  g.clock=720;g.p=[38,35];g.room=null
  Object.assign(z,{force:false,alert:0,dormant:true,sight:0,yaw:0})
  g.horde.hear([0,2.6],39,1)
  advance(g,1.5)
  assert.equal(z.ingress?.id,id)
  assert.deepEqual(z.memory,[0,2.6])
  assert.ok(!z.see)
  advance(g,4)
  assert.ok(!z.ingress&&z.p[1]>-.65&&!g.space.solid(z.p,0,.29))
})
