import test from 'node:test'
import assert from 'node:assert/strict'
import {world,advance} from './fixture.mjs'
import {infected} from '../src/horde.js'
import {dist} from '../src/geo.js'
import {exert,RUN_SPEED,PURSUIT_SPEED} from '../src/pace.js'

test('a running survivor gains five percent of their speed on direct pursuers, day or night',()=>{
  for(const clock of [660,1260]){
    const g=world({mode:'horde',benchmark:true})
    g.clock=clock
    const z=infected('runner',[0,12],3,true)
    g.enemies=[z]
    advance(g,1,{run:true,w:true})
    assert.equal(g.dark,clock===1260)
    const start=g.p,behind=z.p
    advance(g,2,{run:true,w:true})
    assert(Math.abs(dist(start,g.p)-RUN_SPEED*2)<.0001)
    assert(Math.abs(dist(behind,z.p)/dist(start,g.p)-.95)<.0001)
    assert(dist(z.p,g.p)>dist(start,behind))
  }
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
      assert(dist(prev[k],z.p)*30<=PURSUIT_SPEED+.00001)
      assert(z.speed<=PURSUIT_SPEED+.00001)
    }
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
