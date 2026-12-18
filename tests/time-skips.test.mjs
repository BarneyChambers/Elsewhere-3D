import test from 'node:test'
import assert from 'node:assert/strict'
import {consumption,MINUTES_PER_SECOND} from '../src/climate.js'
import {sit} from '../src/seating.js'
import {canTravel,finishTrip} from '../src/transit.js'
import {advance,input,world} from './fixture.mjs'

const trip={kind:'Rail',name:'Harbour',minutes:20,metres:17000}
const near=(a,b)=>assert(Math.abs(a-b)<1e-8,`${a} != ${b}`)
function compareNeeds(a,b){
  for(const key of ['clock','food','water','warmth','energy','health','illness','infection','pain','charge'])near(a[key],b[key])
  assert.equal(a.deathCause,b.deathCause)
}
function survivor(){
  const g=world({testKit:false})
  g.bag={line:1,worms:2,bandage:1,greens:1,berries:1}
  g.perishable={greens:g.clock+4.5,berries:g.clock+5}
  g.structures.push({id:'garden',type:'plot',p:[7,7],y:0,created:g.clock-1075})
  g.stamina=0;g.torch=true
  return g
}
function observe(g){
  const events=[]
  g.onDead=()=>events.push('dead')
  g.onPanel=id=>events.push('panel '+id)
  g.onSave=()=>events.push('save')
  g.sound=id=>events.push('sound '+id)
  return events
}
function checkDeath(g,events){
  assert(g.dead)
  assert.equal(g.health,0)
  assert.deepEqual(events,['sound death','dead'])
  const end=g.clock
  assert(!g.use('bandage'))
  assert(!g.use('line'))
  assert.equal(g.bag.bandage,1)
  assert.equal(g.sleep(240),0)
  assert(canTravel(g,trip))
  assert(!finishTrip(g,trip))
  assert(!g.advance(240))
  advance(g,1)
  assert.deepEqual(events,['sound death','dead'])
  advance(g,4)
  assert.deepEqual(events,['sound death','dead','panel death'])
  assert.equal(g.clock,end)
  assert.equal(g.health,0)
}

test('a fatal cast spends bait but stops before catch, training and later world timers',()=>{
  const g=survivor(),reference=survivor(),start=g.clock
  for(const h of [g,reference]){
    h.swimming=true
    h.water=4.25*consumption.water
    h.health=.5*1.8*.37
  }
  const events=observe(g)
  assert.equal(g.use('line'),false)
  for(let i=0;i<48;i++)reference.advance(.25)
  compareNeeds(g,reference)
  near(g.clock,start+4.75)
  assert.equal(g.deathCause,'Dehydration')
  assert.equal(g.bag.worms,1)
  assert(!g.bag.freshfish&&!g.skills.forage)
  assert(!g.messages.some(m=>m.text.includes('Caught')))
  assert.equal(g.bag.spoiled,1)
  assert.equal(g.bag.berries,1)
  assert.equal(g.structures[0].ripe,false)
  checkDeath(g,events)
})

test('a permitted trip can turn fatal mid-slice without arrival credit, recovery or a second death',()=>{
  const g=survivor(),reference=survivor(),start=g.clock
  for(const h of [g,reference]){
    h.infection=99.9-1.5*.031
    h.health=3.125*3*.37
    h.speed=6.3
    h.room={id:'station'}
  }
  assert.equal(canTravel(g,trip),'')
  const events=observe(g),records=g.records.length
  assert.equal(finishTrip(g,trip),false)
  for(let i=0;i<160;i++)reference.advance(.125,'travel')
  compareNeeds(g,reference)
  near(g.clock,start+4.625)
  assert.equal(g.deathCause,'Infection')
  assert.equal(g.stamina,0)
  assert(!g.stats.journeys&&!g.stats.transit)
  assert.equal(g.records.length,records)
  assert(!g.messages.some(m=>m.text.includes('Arrived')))
  checkDeath(g,events)
})

test('illness can kill before it clears, including at the exact end of an interval',()=>{
  for(const duration of [1,3,240]){
    const g=survivor(),start=g.clock,events=observe(g)
    g.health=.71*.37;g.illness=45.24
    assert(!g.advance(duration))
    near(g.clock,start+1)
    near(g.illness,45.12)
    assert.equal(g.deathCause,'Illness')
    checkDeath(g,events)
  }
})

test('the ordinary simulation and a long skip stop at the same lethal depletion',()=>{
  const g=survivor(),reference=survivor(),start=g.clock
  for(const h of [g,reference]){h.health=1;h.food=h.water=0}
  const events=observe(g)
  assert.equal(g.sleep(240),0)
  assert.equal(g.clock,start)
  assert.equal(g.health,1)
  assert(!g.advance(240))
  advance(reference,1)
  compareNeeds(g,reference)
  near(g.clock,start+1/(2.8*.37))
  assert.equal(g.deathCause,'Dehydration · Starvation')
  checkDeath(g,events)
})

test('a seated nap and a bedroll stop at the same warning as simulated sleep',()=>{
  for(const seated of [false,true]){
    const g=survivor(),reference=survivor()
    for(const h of [g,reference]){
      if(seated){
        assert(sit(h,{p:[0,-1],front:[0,1],depth:.6,span:.5,floor:0}))
        advance(h,2)
        assert.equal(h.seat.phase,'idle')
      }
      h.food=h.water=12.2;h.infection=98.85;h.health=1;h.energy=1
    }
    const start=g.clock
    if(seated){
      g.update(1/60,{...input,jump:true})
      reference.update(1/60,input)
    }else{
      const bed={id:'camp/1',type:'bedroll',p:[0,-1],y:0}
      g.structures.push(bed)
      g.useBuild(bed)
    }
    const {food,water}=reference
    for(let i=0;i<24;i++)reference.advance(.25,'sleep')
    near(g.clock,start+6+(seated?MINUTES_PER_SECOND/60:0))
    near(g.health,reference.health+6*.039)
    near(g.energy,reference.energy+6*.24)
    near(g.infection,reference.infection)
    near(g.food,food);near(g.water,water)
    assert.match(g.messages.at(-1).text,/infection/)
    assert.equal(g.sleep(30),0)
    assert(!g.dead)
  }
})

test('successful fishing and travel grant their rewards once after ordinary idle consumption',()=>{
  const g=survivor(),reference=survivor()
  for(const h of [g,reference])h.swimming=true
  g.speed=6.3
  assert(g.use('line'))
  for(let i=0;i<48;i++)reference.advance(.25)
  compareNeeds(g,reference)
  assert.equal(g.bag.freshfish,1)
  assert.equal(g.perishable.freshfish,g.clock+1440)
  assert.equal(g.skills.forage,3)
  assert(finishTrip(g,trip))
  for(let i=0;i<80;i++)reference.advance(.25)
  compareNeeds(g,reference)
  assert.equal(g.stats.journeys,1)
  assert.equal(g.stats.transit,trip.metres)
  assert.match(g.messages.at(-1).text,/Arrived/)
})

test('a full pack keeps both the old spoiled fish and the fresh catch',()=>{
  const g=survivor()
  g.swimming=true
  g.bag={line:1,worms:2,freshfish:1,radio:9}
  g.perishable={freshfish:g.clock+1}
  assert(g.use('line'))
  assert.equal(g.bag.spoiled,1)
  assert(!g.bag.freshfish)
  assert.equal(g.drops.length,1)
  const [drop]=g.drops
  assert.deepEqual(g.cache[drop.id],{freshfish:1})
  assert.equal(g.storedExpiry[drop.id].freshfish,g.clock+1440)
})
