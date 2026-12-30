import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {islandsIn} from '../Elsewhere/src/isles.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {chooseSpawn} from '../src/spawn.js'
import {dist,tile} from '../src/geo.js'
import {arrival,canTravel,changeLevel,departures,finishTrip} from '../src/transit.js'
import {startTrainTrip,advanceTrainTrip} from '../src/train-trip.js'
import {commitTravel,returnTicket} from '../src/travel-load.js'
import {pruneSectors} from '../src/sector-stream.js'
import {publicLevel} from '../src/itinerary.js'
import {departureProblem} from '../src/reunion.js'
import {setDownCompanion} from '../src/company.js'
import {passengerPanel} from '../src/passenger/panel.js'
import {wayBack} from '../src/passenger/stubs.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {party,dawn} from './crew-party.mjs'
import {input} from './fixture.mjs'

const seed='Halcyon',world=new World(seed),land=new Land(world)
const colleague=dawn(party(1,{mode:'explore'})).partner
const start=p=>({...chooseSpawn(world,3,p),seed})
const recruit=g=>{
  const a=g.partner=structuredClone(colleague)
  a.follow=true
  setDownCompanion(g,a)
  return a
}
function load(g,restore=false){
  if(!g.space.get(g.p))g.integrate(land.generate(...g.p.map(tile),0,'explore'))
  g.readyAtSpawn(restore,true)
  g.updateContext()
  assert.equal(g.prompt?.action,'transit')
  return departures(world,g.prompt.item)
}
function beside(g){
  const a=g.partner
  assert.ok(a.follow&&Math.abs(a.y-g.y)<.5)
  assert.ok(dist(g.p,a.p)>.72&&dist(g.p,a.p)<2.35)
  assert.ok(!g.space.water(a.p,a.y)&&!g.space.solid(a.p,a.y,.31))
  assert.equal(departureProblem(g),'')
}

test('a crew member rides a public lift between arcade and platform only from the same landing',()=>{
  const origin=world.cityLevels().find(f=>f.transit.kind==='station').transit.entry
  const g=new Game(start(origin),{mode:'explore',nonce:3})
  load(g)
  const a=recruit(g)
  const go=n=>{
    assert.ok(changeLevel(g,g.prompt.item,n))
    g.updateContext()
    assert.equal(g.prompt.item.level,n)
  }
  go(-1);beside(g)
  go(1);beside(g)
  a.follow=false
  const wait=a.p.slice(),y=a.y
  go(0)
  assert.deepEqual(a.p,wait)
  assert.equal(a.y,y)
  a.follow=true
  go(-1)
  assert.deepEqual(a.p,wait)
  assert.equal(a.y,y)
})

test('after both cable car directions the companion stands on the platform, including after a save',()=>{
  const line=islandsIn(world,world.earth.isles.box).flatMap(s=>s.features)
    .find(f=>f.isle?.role==='service'&&f.isle.service==='Cable car')
  const {stops}=line.isle,from=stops[0]
  let g=new Game(start(from.p),{mode:'explore',nonce:3})
  g.relocate({...start(from.p),landing:from.y})
  let board=load(g)
  recruit(g)
  for(const end of [stops.at(-1),from]){
    const to=board.trips.find(t=>t.id===end.id)
    assert.equal(canTravel(g,to),'')
    const ticket=()=>passengerPanel(g,board.trips,to,board.name,'5 min','')
    g.partner.health=0
    assert.match(ticket(),/needs help/)
    g.partner.health=100;g.partner.follow=false
    assert.match(ticket(),/stay behind/)
    g.partner.follow=true
    assert.match(ticket(),/travel with you/)
    const landing={...start(arrival(world,to)),landing:end.y}
    assert.ok(finishTrip(g,to,landing))
    g.relocate(landing)
    board=load(g)
    beside(g)
    assert.ok(board.trips.some(t=>wayBack(g,t)))
    for(let i=0;i<30;i++)g.update(1/30,input)
    beside(g)
    const saved=validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())))
    g=new Game(start(g.p),{saved,nonce:3,mode:'explore'})
    board=load(g,true)
    beside(g)
  }
})

// Streaming removes the old lift on a long ride. The departure panel,
// ticket, checkpoint and companion must all describe the same boarding.
function scenic(wait=false){
  const entry=world.cityLevels().find(f=>f.transit.kind==='station').transit.entry
  const g=new Game(start(entry),{mode:'explore',nonce:3})
  load(g)
  const a=recruit(g)
  assert.ok(changeLevel(g,g.prompt.item,1))
  g.updateContext()
  assert.equal(publicLevel(g),1)
  const board=departures(world,g.prompt.item)
  const to=board.trips[0]
  if(wait)a.follow=false
  assert.equal(canTravel(g,to),'')
  const panel=passengerPanel(g,board.trips,to,board.name,'3 min','')
  assert.match(panel,wait?/stay behind/:/will travel with you/)
  g.cache[a.id]={bandage:1,beans:2}
  assert.ok(startTrainTrip(g,board.id,to))
  const before=structuredClone(g.snapshot()),origin=before.p.slice(),level=g.trainTrip.boardingY
  assert.ok(advanceTrainTrip(g,3.1)===false&&!g.trainTrip.state.stopped)
  // Load the destination tiles the carriage and its forward probe need.
  const [x,z]=to.p
  for(let i=tile(x-25);i<=tile(x+25);i++)for(let j=tile(z-25);j<=tile(z+25);j++){
    g.integrate(land.generate(i,j,0,'explore'))
  }
  assert.ok(advanceTrainTrip(g,g.trainTrip.end-g.trainTrip.phase+1))
  pruneSectors(g,{removeTile(){}},...g.p.map(tile),1)
  assert.ok(!g.space.get(origin)&&!g.space.get(a.p))
  assert.deepEqual(g.snapshot(),before)
  assert.equal(g.stats.journeys??0,0)
  const app={game:g,view:{reset(){}}}
  function arrive(back=false){
    const request=back?returnTicket(g):{to}
    const destination=back?{...start(origin),landing:level}:start(arrival(world,to))
    assert.ok(commitTravel(app,request,{start:destination}))
    assert.equal(g.trainTrip,null)
    load(g)
    assert.deepEqual(g.cache[a.id],{bandage:1,beans:2})
  }
  return {g,a,to,arrive,origin}
}

test('the booked rider and their pack arrive once after the platform unloads',()=>{
  const {g,a,to,arrive}=scenic()
  arrive()
  assert.equal(g.partner,a)
  beside(g)
  assert.equal(g.stats.journeys,1)
  assert.equal(g.tickets.length,1)
  assert.equal(g.tickets[0].id,to.id)
  assert.equal(g.tickets[0].floor,1)
  assert.equal(a.passbook.rides.at(-1).to,to.name)
  const saved=validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())))
  const restored=new Game(start(g.p),{saved,nonce:3,mode:'explore'})
  load(restored,true)
  beside(restored)
  assert.equal(restored.partner.id,a.id)
  assert.deepEqual(restored.partner.passbook.rides,a.passbook.rides)
  assert.deepEqual(restored.cache[a.id],g.cache[a.id])
})

test('a waiting companion stays at the lift and the return ticket retains the platform level',()=>{
  const {g,a,origin,arrive}=scenic(true)
  const at=a.p.slice()
  arrive()
  assert.equal(a.follow,false)
  assert.deepEqual(a.p,at)
  assert.ok(!a.passbook?.rides?.length)
  assert.deepEqual(g.tickets[0].p,origin)
  assert.equal(g.tickets[0].floor,1)
})

test('returning from a failed scenic arrival keeps the pair together without a stamp',()=>{
  const {g,arrive}=scenic()
  arrive(true)
  beside(g)
  assert.equal(publicLevel(g),1)
  assert.equal(g.stats.journeys??0,0)
  assert.equal(g.tickets?.length??0,0)
  assert.ok(!g.partner.passbook?.rides?.length)
})

test('a boarding cannot carry a substitute or someone who no longer follows',()=>{
  for(const change of ['replace','wait','injure']){
    const {g,a,arrive}=scenic()
    const at=a.p.slice()
    if(change==='replace')g.partner=structuredClone(a)
    if(change==='wait')a.follow=false
    if(change==='injure')a.health=0
    arrive()
    assert.deepEqual(g.partner.p,at)
    assert.equal(g.partner.follow,false)
    assert.ok(!g.partner.passbook?.rides?.length)
  }
})
