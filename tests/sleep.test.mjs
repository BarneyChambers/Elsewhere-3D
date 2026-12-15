import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {canTravel,finishTrip} from '../src/transit.js'

function bedroom(){
  const g=world()
  g.room={id:'inn'}
  return g
}

test('sleep and seated naps preserve food and water even outside in heat',()=>{
  const g=world()
  g.space.get(g.p).env={temperature:1,moisture:.02}
  g.clock=810;g.speed=6.3
  g.food=g.water=12.1
  const start=g.clock
  for(const n of [240,240,240,30]){
    assert.equal(g.sleep(n),n)
    assert.equal(g.food,12.1)
    assert.equal(g.water,12.1)
  }
  assert.equal(g.clock,start+750)
  g.water=11
  assert.equal(g.sleep(240),0)
  assert.match(g.messages.at(-1).text,/Drink water/)
  assert(g.use('water'))
  assert.equal(g.sleep(30),30)
})

test('early waking stops healing, spoilage and garden timers at the same instant',()=>{
  const g=bedroom(),start=g.clock
  g.infection=98.85;g.health=1;g.stamina=0;g.energy=0
  g.bag.berries=2;g.perishable.berries=start+9
  g.structures.push({type:'plot',created:start-1060})
  assert.equal(g.sleep(240),6)
  assert.equal(g.clock,start+6)
  assert(g.health>1&&g.health<1.25&&g.energy<2&&g.stamina<22)
  assert.equal(g.bag.berries,2)
  assert.equal(g.structures[0].ripe,false)
  assert.match(g.messages.at(-1).text,/infection/)
  const h=g.health
  assert.equal(g.sleep(30),0)
  assert.equal(g.health,h)
})

test('awake, sprint, heat and travel drains use one tenth the previous rates',()=>{
  for(const [speed,hunger,thirst] of [[0,.076,.101],[6.3,.109,.166]]){
    const g=bedroom()
    const food=g.food,water=g.water
    g.speed=speed;g.advance(60)
    assert(Math.abs(g.food-(food-6*hunger))<1e-8)
    assert(Math.abs(g.water-(water-6*thirst))<1e-8)
  }
  const g=world()
  g.space.get(g.p).env={temperature:1,moisture:.01}
  g.clock=810
  const water=g.water
  g.advance(1)
  assert(g.degrees>26)
  assert(Math.abs(g.water-(water-(.101+(g.degrees-26)*.0038)/10))<1e-8)
  const b=bedroom(),trip={minutes:240,kind:'Bus',name:'Hill',metres:1000}
  b.speed=6.3;b.food=b.water=3
  assert.equal(canTravel(b,trip),'')
  finishTrip(b,trip)
  assert(Math.abs(b.food-1.176)<1e-8&&Math.abs(b.water-.576)<1e-8)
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
