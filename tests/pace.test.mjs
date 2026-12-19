import test from 'node:test'
import assert from 'node:assert/strict'
import {world,advance} from './fixture.mjs'
import {infected} from '../src/horde.js'
import {dist} from '../src/geo.js'
import {exert,RUN_SPEED,PURSUIT_SPEED,CROUCH_SPEED,CROUCH_RUN_SPEED,pursuitSpeed} from '../src/pace.js'

test('each infected pursues at a stable 20 to 99 percent of a healthy sprint, day or night',()=>{
  const speeds=new Map()
  for(let i=0;i<3000;i++){
    const id='runner/'+i,z=infected(id,[0,12],3,true)
    const pct=Math.round(z.pursuit/RUN_SPEED*100)
    assert(pct>=20&&pct<=99)
    assert.equal(z.pursuit,infected(id,[3,7],3,false).pursuit)
    speeds.set(pct,z)
  }
  assert.equal(speeds.size,80)
  for(const clock of [660,1260])for(const pct of [20,53,99]){
    const g=world({mode:'horde',benchmark:true})
    g.clock=clock
    const z=structuredClone(speeds.get(pct))
    g.enemies=[z]
    advance(g,1,{run:true,w:true})
    assert.equal(g.dark,clock===1260)
    const start=g.p,behind=z.p
    advance(g,2,{run:true,w:true})
    assert(Math.abs(dist(start,g.p)-RUN_SPEED*2)<.0001)
    assert(Math.abs(dist(behind,z.p)/dist(start,g.p)-pct/100)<.0001)
    assert(dist(z.p,g.p)>dist(start,behind))
    const stopped=z.p
    advance(g,1)
    assert(Math.abs(dist(z.p,stopped)-z.pursuit)<.0001)
  }
})

test('returning and legacy hordes keep deterministic individual pursuit speeds',()=>{
  const g=world({mode:'horde'})
  g.enemies=Array.from({length:30},(_,i)=>infected('chaser/'+i,[i,6],g.seedInt,true))
  const saved=structuredClone(g.snapshot())
  delete saved.enemies[0].pursuit
  saved.enemies[0].speed=5.41
  saved.enemies[1].pursuit=45
  const restored=world({saved})
  assert.deepEqual(restored.enemies.map(z=>z.pursuit),g.enemies.map(z=>z.pursuit))
  assert(restored.enemies.every(z=>z.speed<=z.pursuit&&z.pursuit===pursuitSpeed(z.id,g.seedInt)))
})
test('crowd pressure, including the horde test, stays inside the pursuit limit',()=>{
  const g=world({mode:'horde',benchmark:true})
  g.readyAtSpawn()
  g.horde.wave(250)
  for(let j=0;j<230;j++){
    const prev=g.enemies.map(z=>z.p)
    advance(g,1/30,{},30)
    assert.equal(g.enemies.length,250)
    for(const [k,z] of g.enemies.entries()){
      assert(z.pursuit<=PURSUIT_SPEED)
      assert(dist(prev[k],z.p)*30<=z.pursuit+.00001)
      assert(z.speed<=z.pursuit+.00001)
    }
  }
})

test('slow walk softens footfalls and holding it low makes a distinct creeping pace',()=>{
  for(const hz of [24,60,144]){
    const g=world()
    const step=(slow,crouch,run=false)=>{
      g.crouch=crouch
      advance(g,1,{w:true,d:true,slow,run},hz)
      return {speed:g.speed,radius:g.horde.sounds.step.radius}
    }
    const walk=step(false,false),tiptoe=step(true,false)
    const low=step(false,true),creep=step(true,true),burst=step(true,true,true)
    for(const key of ['speed','radius']){
      assert(walk[key]>tiptoe[key]&&tiptoe[key]>low[key])
      assert(low[key]>creep[key]&&creep[key]>0)
    }
    assert(Math.abs(burst.speed-CROUCH_RUN_SPEED)<.001)
    assert(burst.radius>low.radius)
  }
})

test('holding sprint while low retains crouch, costs stamina and makes a distinct amount of noise',()=>{
  for(const hz of [24,60,144]){
    const g=world()
    g.crouch=true
    advance(g,1,{w:true},hz)
    const quiet=g.volume,energy=g.stamina
    assert(Math.abs(g.speed-CROUCH_SPEED)<.001)
    advance(g,1,{w:true,run:true,d:true},hz)
    assert(g.sprint&&g.crouch&&!g.air)
    assert(Math.abs(g.speed-CROUCH_RUN_SPEED)<.001)
    assert(g.volume>quiet&&g.volume<10)
    assert(g.stamina<energy)
    g.stamina=1
    advance(g,.6,{w:true,run:true},hz)
    assert(!g.sprint&&g.crouch&&g.exhausted)
    assert(Math.abs(g.speed-CROUCH_SPEED)<.003)
    advance(g,1.7,{run:true},hz)
    assert(!g.sprint&&g.crouch&&!g.exhausted)
    advance(g,1,{w:true,run:true},hz)
    assert(g.sprint&&g.crouch)
    g.focus=true
    advance(g,.2,{w:true,run:true},hz)
    assert(!g.sprint&&g.crouch)
  }
})

test('continuous sprint costs one tenth the old rate with footwear and fitness modifiers intact',()=>{
  for(const hz of [24,60,144])for(const boots of [true,false])for(const level of [0,4]){
    const g={stamina:100,equip:boots?{feet:'boots'}:{},skill:()=>level,train:()=>{}}
    const seconds=98/(boots?5.7:8.39)*(1+.035*level)
    for(let i=0;i<Math.floor(seconds*10*hz);i++)exert(g,1/hz)
    assert(g.stamina>=1.9999&&g.stamina<2.04)
    exert(g,1/hz)
    assert(g.stamina<2.0001)
  }
})
