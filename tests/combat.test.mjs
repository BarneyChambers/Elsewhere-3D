import test from 'node:test'
import assert from 'node:assert/strict'
import {input,world,flat,advance} from './fixture.mjs'
import {infected} from '../src/horde.js'
import {legs} from '../src/injury.js'
import {selectGun} from '../src/field-state.js'
import {recoilDistance} from '../src/combat.js'
import {toggleFlight} from '../src/flight.js'
import {dist,turn,heading,sub} from '../src/geo.js'
import {PURSUIT_SPEED} from '../src/pace.js'

function opponent(g,p=[0,-1.04]){
  const z=infected('guest'+g.enemies.length,p,42,true)
  Object.assign(z,{hp:98,yaw:heading(sub(g.p,p)),wait:8,scale:1})
  g.enemies.push(z)
  return z
}
function state(g,since){
  return {kind:g.melee.event.kind,at:g.time-since}
}
function attacks(g,rate,seconds,want){
  const out=[],since=g.time
  let last=g.melee.event
  for(let i=0;i<Math.round(seconds*rate);i++){
    g.update(1/rate,{...input,...want(i,rate)})
    if(g.melee.event&&g.melee.event!==last){
      out.push(state(g,since))
      last=g.melee.event
    }
  }
  return out
}

test('a sustained input links three contacts on the same timeline at different refresh rates',()=>{
  for(const rate of [30,60,90,120,165]){
    const g=world(),z=opponent(g,[0,-1.39])
    const events=attacks(g,rate,1.17,()=>({hit:true}))
    assert.deepEqual(events.map(e=>e.kind),['jab','cross','hook'])
    for(const [i,t] of [.116,.479,.927].entries())assert(Math.abs(events[i].at-t)<=1/rate+.00001)
    assert.equal(g.stats.kills,1)
    assert.equal(g.stamina,69)
    assert(z.hp<=0)
  }
})

test('a committed swipe misses a survivor who walks around the shoulder during the turn',()=>{
  for(const rate of [20,30,60,120,165])for(const speed of [0,2.5]){
    const g=world(),d=.99,z=opponent(g,[0,-d])
    Object.assign(z,{wait:0,sight:0,yaw:Math.PI/36,model:1})
    let hits=0,launch,contact
    g.bite=()=>hits++
    for(let i=0;i<1.16*rate;i++){
      const angle=speed*i/(d*rate)
      g.p=[-d*Math.sin(angle),d*(Math.cos(angle)-1)]
      g.time+=1/rate
      const before=z.attack
      g.horde.update(1/rate)
      if(z.attack===1){
        assert(Math.abs(turn(z.yaw,heading(sub(g.p,z.p))))<1.13)
        launch=g.time
      }
      if(before>.46&&z.attack<=.46)contact=g.time
    }
    // A timed miss has to reach the contact frame after turning.
    assert(launch>.3&&launch<=.67)
    assert(contact-launch>=.39&&contact-launch<.395+1/rate)
    assert.equal(hits,speed?0:1)
  }
})

test('a crawler one step below can be reached by a long tool but not a shove with it slung',()=>{
  for(const [weapon,shove] of [[null,false],['fw125',true],['fw125',false]]){
    const g=world({mode:'explore'}),z=opponent(g,[0,-.86])
    Object.assign(z,{missing:legs,floorY:-.45})
    if(weapon)assert(selectGun(g,weapon))
    g.melee.start(g,shove)
    const a=g.melee.active
    a.age=a.move.hit
    g.melee.impact(g)
    assert.equal(z.hp<98,!!weapon&&!shove)
  }
})

test('a tap during recovery queues just one strike while a quick accidental repeat expires',()=>{
  const g=world()
  opponent(g)
  const events=attacks(g,60,1.33,i=>({tap:[0,12,13,14].includes(i)}))
  assert.deepEqual(events.map(e=>e.kind),['jab','cross'])
  assert.equal(g.attack,0)
  const f=world()
  opponent(f)
  const single=attacks(f,60,.63,i=>({tap:i===0||i===2}))
  assert.deepEqual(single.map(e=>e.kind),['jab'])
  assert(!f.melee.queue)
  advance(f,.32)
  advance(f,1/60,{hit:true})
  assert.equal(f.melee.active.kind,'jab')
})

test('weight transfer cannot cross a gate and closing one after wind-up cancels contact',()=>{
  const gate={a:[-2,-.55],b:[2,-.55],door:'side',r:.052,y:0,h:2}
  const g=world({},flat(0,0,[gate])),z=opponent(g,[0,-1.46])
  g.space.open.add(gate.door)
  advance(g,.05,{hit:true})
  assert.equal(g.melee.active.foe,z)
  g.space.open.clear()
  advance(g,.2)
  assert(!g.space.solid(g.p,0,.33))
  assert.equal(z.hp,98)
  assert(!g.melee.event)
  assert(g.melee.active.checked)
})

test('look direction is free throughout an assisted strike and rear targets are ignored',()=>{
  const g=world(),z=opponent(g,[.538,-.914]),rear=opponent(g,[0,.951])
  advance(g,.068,{hit:true})
  g.camYaw=-1.74
  advance(g,.079)
  assert(Math.abs(turn(g.yaw,heading(sub(z.p,g.p))))<.043)
  assert.equal(g.camYaw,-1.74)
  assert.equal(z.hp,70)
  assert.equal(rear.hp,98)
  g.horde.impact()
  assert.equal(z.hp,70,'contact cannot be applied twice')
})

test('the contact frame rechecks distance, floor, occlusion and new arrivals',()=>{
  for(const change of ['out','high','in','behind']){
    const g=world(),z=opponent(g,change==='in'?[0,-2.27]:[0,-.946])
    g.melee.update(g,{...input,hit:true},.01)
    if(change==='out')z.p=[0,-2.61]
    if(change==='high')z.floorY=3.3
    if(change==='in')z.p=[0,-1.03]
    if(change==='behind')z.p=[0,.963]
    g.time+=.112
    g.melee.update(g,input,.112)
    g.horde.impact()
    assert.equal(z.hp,change==='in'?70:98,change)
  }
})

test('only the two participants hold on contact, other infected and the game clock continue',()=>{
  const g=world(),z=opponent(g),moving=opponent(g,[1,-14])
  advance(g,.12,{hit:true},120)
  assert.equal(z.hp,70)
  const time=g.time
  const pos=z.p.slice(),other=moving.p.slice(),phase=g.attack
  advance(g,.017,{},120)
  assert.deepEqual(z.p,pos)
  assert.equal(g.attack,phase)
  assert(g.time>time)
  assert(Math.abs(dist(moving.p,other)-moving.pursuit*(g.time-time))<.0001)
  advance(g,.1,{},120)
  assert(dist(z.p,pos)>.038)
  assert(g.attack<phase)
})

test('a focused guard spends stamina only in the forward arc and a timed guard earns one counter',()=>{
  const g=world(),z=opponent(g)
  g.focus=true
  advance(g,.116)
  const before=g.stamina
  g.bite(z)
  assert.equal(g.health,100)
  assert.equal(g.stamina,before-4)
  assert.equal(g.melee.event.kind,'parry')
  assert.equal(g.melee.counter.foe,z)
  advance(g,.15,{hit:true})
  assert.equal(g.melee.event.kind,'counter')
  assert.equal(z.hp,15)
  assert(!g.melee.counter)
  const other=world(),f=opponent(other)
  other.focus=true
  advance(other,.38)
  const was=other.stamina
  other.bite(f)
  assert.equal(other.melee.event.kind,'guard')
  assert.equal(other.stamina,was-14)
  assert.equal(other.health,100)
  assert(!other.melee.counter)
  f.p=[0,1]
  other.bite(f)
  assert(other.health<100)
})

test('guard and attack require enough stamina, and work gloves reduce fatigue',()=>{
  const g=world(),z=opponent(g)
  g.focus=true;advance(g,.5)
  g.stamina=3
  g.bite(z)
  assert(g.health<100)
  assert(!g.melee.event)
  g.stagger=0
  advance(g,.158,{hit:true})
  assert(!g.attack)
  assert.equal(z.hp,98)
  assert(g.stamina>=0)
  g.stamina=66;g.equip.hands='gloves'
  advance(g,.158,{hit:true})
  assert(g.stamina>58)
  assert(z.hp<70)
})

test('a two-handed shove interrupts multiple attacks without moving through a rear wall',()=>{
  const wall={a:[-4,-1.81],b:[4,-1.81],r:.054,y:0,h:2}
  const g=world({},flat(0,0,[wall]))
  for(const [x,y] of [[0,-1],[-.765,-.676],[.765,-.676]]){
    opponent(g,[x,y]).attack=.966
  }
  const rear=opponent(g,[0,.91])
  g.update(1/60,{...input,shove:true,hit:true})
  advance(g,.2)
  assert.equal(g.melee.event.kind,'shove')
  assert.equal(g.melee.event.hits,3)
  assert.equal(rear.hp,98)
  for(const z of g.enemies.slice(0,3))assert(z.hp>88&&z.hp<98&&!z.attack&&z.stagger>.4)
  const tracked=g.enemies[0]
  for(let i=0;i<26;i++){
    const p=tracked.p
    advance(g,1/60)
    assert(dist(p,tracked.p)<=PURSUIT_SPEED/60+.0001)
    assert(!g.space.solid(tracked.p,0,.288))
  }
  assert(tracked.p[1]<-1.32&&tracked.p[1]>-1.81)
})

test('a returning opponent meets the open palms once across frame rates and survivor builds',()=>{
  for(const outfit of ['hiker','female-mechanic','fisherman'])for(const hz of [20,24,25,30,38,50,60,90,120,144]){
    const g=world({mode:'survival',outfit}),z=infected('test',[0,-1.39],3,true)
    Object.assign(z,{hp:180,yaw:Math.PI,wait:0})
    g.enemies=[z]
    const actions=[]
    for(let i=0;i<hz*2;i++){
      g.update(1/hz,{...input,hit:i<70*hz/60,shove:i===Math.round(89*hz/60)})
      if(g.melee.event?.at===g.time)actions.push(g.melee.event.kind)
      if(g.melee.active?.late)assert.ok(g.melee.active.step<=.230001)
    }
    assert.deepEqual(actions,['jab','cross','hook','shove'],outfit+' at '+hz)
    assert.equal(z.hp,60)
  }
})

test('a late shove has no pull on a retreat, a hidden foe or a stationary out-of-range target',()=>{
  for(const mode of ['behind','still','wall','retreat','water','ledge']){
    const blocks=mode==='wall'?[{a:[-3,-.6],b:[3,-.6],y:0,h:2,r:.085}]:[]
    const g=world({},flat(0,0,blocks)),z=opponent(g,[0,-1.68])
    if(mode==='water')g.space.water=()=>true
    if(mode==='ledge')g.space.ground=()=>-.6
    for(let i=0;i<18;i++){
      g.time+=1/60
      if(mode!=='still')z.p=[0,(mode==='behind'?1:-1)*(1.68-.045*Math.min(9,i))]
      const key={...input,shove:i===0,s:mode==='retreat'}
      g.melee.update(g,key,1/60)
      assert.deepEqual(g.melee.motion(g,[0,0],key),[0,0],mode)
      g.horde.impact()
    }
    assert.equal(z.hp,98)
    assert.equal(g.melee.active.step,0)
  }
})

test('the recoil integral is independent of step size and the contact pause',()=>{
  const reaction={at:.76,pause:.047,length:.648,push:.733}
  for(const hz of [17,30,60,144]){
    let distance=0
    for(let i=0;i<2*hz;i++)distance+=recoilDistance(reaction,i/hz,1/hz)
    assert(Math.abs(distance-reaction.push)<1e-6)
  }
})

test('a dodge, noclip, and a change of equipment each clear the pending attack',()=>{
  for(const mode of ['dodge','flight','equipped']){
    const g=world(),z=opponent(g)
    advance(g,.066,{hit:true})
    assert(g.attack>0)
    if(mode==='dodge')g.evade('KeyD')
    if(mode==='flight'){g.ready=true;toggleFlight(g)}
    if(mode==='equipped')g.equip.gun='warden'
    advance(g,.32)
    assert.equal(g.attack,0)
    assert(!g.melee.active&&!g.melee.queue)
    assert.equal(z.hp,98)
  }
})

test('saving on a hit persists infected damage but cannot replay a pending strike',()=>{
  const g=world(),z=opponent(g)
  advance(g,.13,{hit:true})
  const saved=JSON.parse(JSON.stringify(g.snapshot()))
  const next=world({saved})
  assert.equal(next.attack,0)
  assert(!next.melee.active)
  advance(next,.43)
  assert.equal(next.enemies[0].hp,z.hp)
  assert(!next.enemies[0].reaction)
})
