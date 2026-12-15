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

test('intact, pre-boarded, obstructed and upper panes never give a ground enemy a shortcut',()=>{
  for(const kind of ['intact','boarded','blocked','upper']){
    const {g,z,cut,id}=setup()
    g.p=[0,1.38]
    if(kind==='boarded')cut.boards=[[.22,.08]]
    if(kind==='blocked')g.space.setDynamic([{id:'cabinet',p:[0,-.44],u:[1,0],y:0,w:2,h:2.1,d:.57}])
    if(kind==='upper')breakCrossed(g,{p:g.p,y:4.41},{p:z.p,y:4.48})
    if(kind==='boarded'||kind==='blocked'){
      g.brokenPanes[id]=true;g.glassVersion=1
    }
    advance(g,kind==='intact'?.86:5)
    assert.ok(!z.ingress,kind)
    assert.ok(z.p[1]<-1,kind)
    assert.equal(g.health,100)
  }
})
