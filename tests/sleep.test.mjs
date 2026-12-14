import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'

function bedroom(){
  const g=world()
  g.room={id:'inn'}
  return g
}

test('repeated sleeps stop before dehydration, and drinking allows rest again',()=>{
  const g=bedroom()
  const start=g.clock
  assert.equal(g.sleep(240),240)
  assert.equal(g.sleep(240),240)
  const last=g.sleep(240)
  assert(last>0&&last<240)
  assert(g.water>11&&g.water<=12)
  assert.match(g.messages.at(-1).text,/Woke at .*Drink water/)
  assert.match(g.records.at(-1).text,/Thirsty/)
  for(let i=0;i<12;i++)assert.equal(g.sleep(240),0)
  assert.equal(g.health,100)
  assert.equal(g.clock,start+480+last)
  assert(g.use('water'))
  assert.equal(g.sleep(30),30)
})

test('early waking stops healing, spoilage and garden timers at the same instant',()=>{
  const g=bedroom(),start=g.clock
  g.food=12.3;g.health=1;g.stamina=0;g.energy=0
  g.bag.berries=2;g.perishable.berries=start+9
  g.structures.push({type:'plot',created:start-1060})
  assert.equal(g.sleep(240),6)
  assert.equal(g.clock,start+6)
  assert(g.health>1&&g.health<1.25&&g.energy<2&&g.stamina<22)
  assert.equal(g.bag.berries,2)
  assert.equal(g.structures[0].ripe,false)
  assert.match(g.messages.at(-1).text,/Hungry/)
  const h=g.health
  assert.equal(g.sleep(30),0)
  assert.equal(g.health,h)
})

test('rest ignores the sprint on the previous frame',()=>{
  const a=bedroom(),b=bedroom()
  a.speed=6.3;b.speed=0;a.energy=b.energy=20
  a.sleep(240);b.sleep(240)
  for(const field of ['water','food','energy','stamina','clock'])assert.equal(a[field],b[field])
  assert(Math.abs(a.water-56.76)<.001)
  assert.equal(a.speed,6.3)
})

test('detects incoming exposure and advanced infection during short rests',()=>{
  const g=world()
  g.swimming=true;g.warmth=13
  assert.equal(g.sleep(30),3)
  assert(g.warmth>0&&g.health===100)
  assert.match(g.messages.at(-1).text,/cold/)
  const b=bedroom()
  b.infection=98.8
  assert.equal(b.sleep(30),9)
  assert.match(b.messages.at(-1).text,/infection/)
  assert.equal(b.sleep(30),0)
})

test('unsafe attempts do not heal, drain needs, or advance the clock',()=>{
  for(const state of [{health:0},{bleed:1},{food:0},{water:0},{illness:80},{infection:100},{enemies:[{hp:1,p:[0,0]}]}]){
    const g=bedroom()
    Object.assign(g,state)
    const before=[g.health,g.water,g.food,g.energy,g.clock]
    assert.equal(g.sleep(240),0)
    assert.deepEqual([g.health,g.water,g.food,g.energy,g.clock],before)
  }
})

test('ordinary survival still reports lethal needs and Exploration allows repeat rests',()=>{
  const g=bedroom()
  g.health=1;g.water=0;g.advance(3)
  assert.equal(g.health,0)
  assert.equal(g.deathCause,'Dehydration')
  const e=world({mode:'explore'})
  for(let i=0;i<8;i++)assert.equal(e.sleep(240),240)
  assert.equal(e.health,100)
})
