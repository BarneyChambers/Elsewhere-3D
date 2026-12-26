import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {canTravel,finishTrip} from '../src/transit.js'

function bedroom(){
  const g=world()
  g.room={id:'inn'}
  return g
}

function parked(){
  const g=world()
  const v={id:'car',type:'car',model:0,p:g.p.slice(),u:[0,-1],y:0,yaw:0,v:0,hp:65,fuel:21}
  g.vehicles[v.id]=v;g.driving=v.id;g.reindex()
  return {g,v}
}

test('a stopped car offers two hours of sheltered sleep without leaving the seat or burning fuel',()=>{
  const {g,v}=parked(),start=g.clock
  Object.assign(g,{energy:5,health:71,warmth:24,stamina:8,pain:24,food:27,water:32})
  g.bag.berries=2;g.perishable.berries=start+90
  g.structures.push({type:'plot',created:start-970})
  const where=g.p.slice()
  let saved
  g.onSave=()=>{saved=JSON.parse(JSON.stringify(g.snapshot()))}
  assert.equal(g.carRestWarning,'')
  assert.equal(g.sleepInCar(),120)
  assert.equal(g.clock,start+120)
  assert(g.energy>25&&g.health>71&&g.stamina>8&&g.warmth>24&&g.pain<24)
  assert.equal(g.food,27);assert.equal(g.water,32)
  assert.equal(g.bag.spoiled,2)
  assert(g.structures[0].ripe)
  assert.equal(g.driving,v.id)
  assert.deepEqual(g.p,where)
  assert.equal(v.fuel,21);assert.equal(v.hp,65)
  assert.equal(saved.driving,v.id)
  assert.equal(saved.clock,g.clock)
  assert.equal(saved.vehicles[v.id].fuel,21)
})

test('car rest wakes on a watch alarm across midnight and for worsening infection',()=>{
  const {g}=parked()
  g.clock=1432;g.bag.watch=1;g.alarm=7
  assert.equal(g.sleepInCar(),15)
  assert.equal(g.date,'00:07')
  assert.match(g.messages.at(-1).text,/Pocket watch/)
  g.infection=98.85
  assert.equal(g.sleepInCar(),6)
  assert.match(g.messages.at(-1).text,/infection/)
  assert.equal(g.sleepInCar(),0)
})

test('boarding, motion, unsafe vehicles and nearby threats block sleep without advancing or saving',()=>{
  for(const [game,vehicle,warning] of [
    [{driving:null},{},/seat/],[{board:{}},{},/seat/],[{flight:{}},{},/seat/],
    [{},{v:-.52},/Stop/],[{},{lateral:.42},/Stop/],[{},{spin:.24},/Stop/],
    [{},{tumble:{rest:true}},/Right/],[{},{airborne:true},/Stop/],[{},{burnout:1},/Stop/],
    [{enemies:[{hp:35,p:[2,4]}]},{},/dangerous/],[{bleed:1},{},/bleeding/],
    [{water:8},{},/Drink/],[{food:7},{},/Eat/]
  ]){
    const {g,v}=parked()
    Object.assign(g,game);Object.assign(v,vehicle)
    const before=[g.clock,g.food,g.water,g.energy,v.v,v.fuel]
    g.onSave=()=>assert.fail('Unsafe rest saved')
    assert.equal(g.sleepInCar(),0)
    assert.match(g.messages.at(-1).text,warning)
    assert.deepEqual([g.clock,g.food,g.water,g.energy,v.v,v.fuel],before)
  }
})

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

test('cold fingers can warm beside a lit fire. When the last ember goes out, wake before exposure',()=>{
  const g=world({testKit:false})
  g.warmth=0;g.health=7;g.bag={fire:1}
  assert.equal(g.sleep(30),0)
  assert(g.use('fire'))
  const [fire]=g.structures
  fire.until=g.clock+4.25
  assert.equal(g.sleep(30),4.25)
  assert.equal(g.clock,fire.until)
  assert(Math.abs(g.warmth-4.25*.27)<1e-8)
  assert.match(g.messages.at(-1).text,/Woke.*cold/)
  assert.equal(g.sleep(30),0)
})

test('one long rest and shorter naps repay the same energy from exhaustion or partial fatigue',()=>{
  for(const initial of [0,1,8,45,90]){
    const a=bedroom(),b=bedroom()
    a.energy=b.energy=initial
    assert.equal(a.sleep(240),240)
    for(let i=0;i<8;i++)assert.equal(b.sleep(30),30)
    assert(Math.abs(a.energy-b.energy)<1e-8)
    assert(Math.abs(a.energy-Math.min(100,initial+240*.186))<1e-8)
  }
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
