import test from 'node:test'
import assert from 'node:assert/strict'
import * as T from 'three'
import {flat,world} from './fixture.mjs'
import {Effects} from '../src/effects.js'
import {infected} from '../src/horde.js'
import {useAction,actionKeys} from '../src/action-bar.js'
import {selectGun} from '../src/field-state.js'
import {ordnance} from '../src/ordnance.js'
import {ordnanceMesh} from '../src/ordnance-model.js'
import {Plumes} from '../src/plumes.js'
import {validateSurvivor} from '../src/survivor-save.js'

const key=actionKeys.indexOf('KeyG')
const actor=(p,id='near')=>Object.assign(infected(id,p,9,true),{hp:550,yaw:Math.PI})
function advance(g,t,hz=60){
  for(let i=0;i<Math.round(t*hz);i++){
    g.time+=1/hz
    g.effects.update(g,1/hz)
  }
}
function start(id){
  const g=world({mode:'explore'})
  g.readyAtSpawn()
  assert(selectGun(g,id),id)
  assert.equal(g.actionBar[key],id)
  assert(useAction(g,key),id)
  return g
}
function stationary(source,p=[0,-4],stage='set'){
  return {p,y:.078,age:.61,source,stage,v:[0,0],rise:0,fast:false,heading:0}
}
test('all 25 throwable props have distinct packed geometry, one release and a resumable identity',()=>{
  const bounds=new Set()
  assert.equal(Object.keys(ordnance).length,25)
  for(const [id,item] of Object.entries(ordnance)){
    const geo=ordnanceMesh(id)
    assert(geo.boundingSphere.radius>.05&&geo.boundingSphere.radius<.3,id)
    assert(geo.index.count<9000&&geo.index.count>600)
    for(const a of Object.values(geo.attributes)){
      assert(a.array.every(Number.isFinite),id)
      assert.equal(a.count,geo.attributes.position.count)
    }
    assert(geo.index.array.every(i=>i<geo.attributes.position.count))
    bounds.add(geo.boundingSphere.radius)
    geo.dispose()
    const g=start(id)
    assert.equal(g.effects.toss.id,id)
    advance(g,.18)
    assert.equal(g.bag[id],3)
    assert(!g.snapshot().flying)
    advance(g,.17)
    assert.equal(g.bag[id],2)
    assert.equal(g.effects.flying[0].source,id)
    const save=validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())))
    const h=world({saved:save})
    assert(!h.effects.toss)
    assert.equal(h.effects.flying[0].source,id)
    advance(g,1.73);advance(h,1.73)
    assert.deepEqual(h.effects.snapshot(),g.effects.snapshot(),id)
    assert.equal(h.bag[id],2)
    if(item.zone)assert.equal(h.effects.flying[0].stage,'zone')
    else if(item.planted)assert.equal(h.effects.flying[0].stage,'set')
    else{
      advance(h,1.2)
      assert.equal(h.effects.blasts.length,1,id)
      assert.equal(h.effects.flying.length,0,id)
    }
  }
  assert.equal(bounds.size,25)
})
test('throw cancellation, invalid IDs, a full pool and remote activation cannot re-spend a unit',()=>{
  const g=start('fw170')
  g.swimming=true
  advance(g,.35)
  assert.equal(g.bag.fw170,3)
  assert(!g.effects.toss)
  g.swimming=false
  assert(!g.effects.throw(g,'fw001'))
  assert(!g.effects.throw(g,'constructor'))
  assert(useAction(g,key))
  advance(g,1.3)
  const copy=world({saved:structuredClone(g.snapshot())})
  assert.equal(copy.effects.flying[0].stage,'set')
  assert(useAction(copy,key))
  assert.equal(copy.bag.fw170,2)
  assert.equal(copy.effects.blasts.length,1)
  assert.equal(copy.effects.flying.length,0)
  copy.effects=new Effects(Array(12).fill(stationary('fw161')))
  assert(copy.effects.full)
  assert(!useAction(copy,key))
  assert.equal(copy.bag.fw170,2)
  assert(!new Effects([stationary('fw001'),stationary('fw158'),stationary('fw161',[0,0],'zone')]).flying.length)
})
test('smoke interrupts visibility across an open lane and expires without permanent AI changes',()=>{
  const g=world({mode:'horde'}),z=actor([0,-7])
  g.enemies=[z]
  g.horde.sense(z,7,g)
  assert(z.see)
  g.effects=new Effects([stationary('fw158',[0,-4],'zone')])
  g.horde.sense(z,7,g)
  assert(!z.see)
  assert(!g.effects.obscured(z.p,g.p,4))
  advance(g,11)
  assert(!g.effects.flying.length)
  g.horde.sense(z,7,g)
  assert(z.see)
})
test('fire, irritant, flash and stinger distinguish damage, interruption, cover and water',()=>{
  const wall={a:[-3,-6],b:[3,-6],r:.052,y:-.3,h:4}
  for(const id of ['fw154','fw155','fw156','fw157','fw159','fw160']){
    const g=world({mode:'explore'},flat(0,0,[wall]))
    const near=actor([0,-4.54]),hidden=actor([0,-6.25],'hidden')
    const style=ordnance[id]
    near.attack=hidden.attack=.61
    g.enemies=[near,hidden]
    if(style.zone){
      g.effects=new Effects([stationary(id,[0,-5],'zone')])
      advance(g,.36)
    }else g.effects.detonate(g,stationary(id,[0,-5]))
    assert.equal(near.hp<550,style.kind==='fire')
    assert.equal(near.attack,0,id)
    assert(near.stagger>0,id)
    assert.equal(hidden.hp,550)
    assert.equal(hidden.attack,.61)
    assert.equal(g.health,100)
    if(style.kind==='fire'){
      g.space.water=()=>true
      advance(g,.37)
      assert(!g.effects.flying.length)
    }
  }
})
test('ground triggers distinguish vehicles, infected and the forward arc and never repeat',()=>{
  for(const id of ['fw161','fw162','fw163','fw164']){
    const g=world({mode:'explore'})
    g.effects=new Effects([stationary(id)])
    const behind=actor([0,-3],'behind'),front=actor([0,-5])
    if(id==='fw163')g.enemies=[behind]
    advance(g,.3)
    assert.equal(g.effects.blasts.length,0)
    g.enemies.push(front)
    advance(g,.16)
    if(id==='fw162'){
      assert.equal(g.effects.blasts.length,0)
      g.vehicles.demo={p:[2,-4],id:'demo',y:0,hp:100}
      g.space.setDynamic([{...g.vehicles.demo,u:[0,1],w:3,d:1.7,h:1.47}])
    }
    if(id==='fw164')assert.equal(g.effects.flying[0].stage,'jump')
    advance(g,.72)
    assert.equal(g.effects.blasts.length,1,id)
    assert.equal(g.effects.flying.length,0)
    assert(front.hp<550)
    if(id==='fw163')assert.equal(behind.hp,550)
    if(id==='fw162')assert(g.vehicles.demo.hp<100)
  }
})
test('placed charges count down from landing and the breaching effect opens a nearby unblocked door',()=>{
  for(const id of ['fw165','fw166','fw167','fw169','fw171']){
    const g=world({mode:'explore'})
    g.space.get([0,0]).doors.push({id:'test',p:[0,-5],y:0})
    const item=stationary(id)
    g.effects=new Effects([item])
    advance(g,ordnance[id].length-item.age-.1)
    assert.equal(g.effects.blasts.length,0)
    g.effects=new Effects(g.effects.snapshot())
    advance(g,.25)
    assert.equal(g.effects.blasts.length,1,id)
    assert.equal(g.space.open.has('test'),id==='fw167')
  }
})
test('specialist streams stop at cover, apply stun or fire and keep the shared visual budget bounded',()=>{
  const uniform=value=>({value})
  const view={scene:new T.Scene(),uniforms:{windVelocity:uniform(new T.Vector2()),day:uniform(.7),
    cloud:uniform(null),blastLight:uniform(new T.Vector4())},origin:[0,0],quality:2,settings:{motion:true},
    props:{material:new T.MeshBasicMaterial(),last:new T.Object3D(),
      get(id){return new T.Mesh(ordnanceMesh(id),this.material)}}}
  const plumes=new Plumes(view)
  for(const id of ['fw188','fw189','fw190']){
    const g=world({mode:'explore'}),z=actor([0,-5])
    g.aim={p:g.p,y:1.16,axis:[0,0,-1]}
    g.enemies=[z,actor([0,-14],'far')]
    selectGun(g,id)
    g.horde.shoot()
    advance(g,.06)
    plumes.update(view,g)
    assert(plumes.count>0,id)
    if(id==='fw189')assert(z.stagger>2)
    if(id==='fw188')assert(z.hp<550)
    assert.equal(g.enemies[1].hp,550)
    const wall=world({mode:'explore'},flat(0,0,[{a:[-2,-2],b:[2,-2],y:0,h:2.5,r:.05}]))
    wall.aim=g.aim;wall.enemies=[actor([0,-5])]
    selectGun(wall,id)
    wall.horde.shoot()
    advance(wall,.49)
    assert.equal(wall.enemies[0].hp,550)
    assert(!wall.effects.blasts.length)
  }
  const g=world({mode:'explore'})
  g.effects=new Effects(['fw158','fw159','fw154','fw155','fw161','fw163'].map(id=>
    stationary(id,[0,-6],ordnance[id].zone?'zone':'set')))
  for(let i=0;i<6;i++)g.effects.detonate(g,{p:[i,-3],y:1,fast:true})
  g.time+=.24
  plumes.update(view,g)
  assert(plumes.count>80&&plumes.count<=704)
  assert.equal(plumes.props.length,2)
  for(const buffer of [plumes.centre,plumes.shape,plumes.ink])assert(buffer.array.every(Number.isFinite))
  g.effects=new Effects()
  plumes.update(view,g)
  assert(!plumes.mesh.visible&&plumes.props.every(m=>!m.visible))
})
