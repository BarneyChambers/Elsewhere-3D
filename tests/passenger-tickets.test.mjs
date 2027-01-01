import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {mapPlaces} from '../src/map-places.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {canTravel,finishTrip,travelNeeds} from '../src/transit.js'
import {earlierStop,journeyCheck} from '../src/passenger/check.js'
import {ticketPlaces,validTickets,stationParking,wayBack} from '../src/passenger/stubs.js'
import {departureLabels,passengerPanel} from '../src/passenger/panel.js'
import {applyFrame,makeFrame} from '../src/server-frame.js'

const leg={kind:'Waterbus',origin:'West',from:'West Gate',name:'Weavers Steps',id:'Steps',
  ref:'W1',via:'West Waterbus',line:'loop',stops:3,minutes:5,metres:1200,p:[640,0]}
const ferry={...leg,kind:'Ferry',line:'river',minutes:105,metres:47853}
const wire=a=>JSON.parse(JSON.stringify(a))
const save=g=>validateSurvivor(wire(g.snapshot()))
function ready(mode='survival'){
  const g=world({testKit:false,mode,nonce:47})
  g.clock=1438.25
  g.equip={}
  g.bag={water:1,greens:4,fish:1,dirty:2,bandage:1,feverStrip:1}
  g.perishable={greens:[[1439,1],[1443,2],[1688,1]]}
  return g
}
function same(g,s){
  for(const k of ['clock','health','water','food','energy','warmth','infection','illness','pain'])
    assert.ok(Math.abs(g[k]-s[k])<1e-9,k)
  assert.equal(g.deathCause,s.deathCause)
}

test('the boarding threshold, arrival preview and paid trip agree for every hunger rule',()=>{
  for(const needs of [.5,.75,1,1.5,2]){
    const g=ready()
    g.rules.needs=needs
    g.energy=0
    const cost=travelNeeds(g,ferry)
    assert.equal(cost.water,105*(.0101*needs))
    for(const k of ['food','water']){
      g[k]=cost[k]-.001
      assert.match(canTravel(g,ferry),/Eat and drink/)
      g[k]=cost[k]+.001
    }
    assert.equal(canTravel(g,ferry),'')
    const before=wire(g.snapshot()),{state,loss,options}=journeyCheck(g,ferry)
    assert(Math.abs(state.energy-10.5)<1e-9)
    const panel=passengerPanel(g,[ferry],ferry,'Quay','1 h 45 min','')
    assert.match(panel,/<div><dt>Energy<\/dt><dd>0 → <b>10\.5<\/b>/)
    assert.deepEqual(loss,[{id:'greens',amount:3}])
    assert.deepEqual(options,['greens'])
    assert.deepEqual(wire(g.snapshot()),before)
    assert.ok(finishTrip(g,ferry))
    assert.equal(g.bag.greens,1)
    assert.equal(g.bag.spoiled,3)
    same(g,state)
    assert.equal(g.tickets.length,1)
  }
})

test('mixed dates, partial stacks and unsafe provisions are handled without charging a preview',()=>{
  const g=ready()
  g.rules.needs=2
  g.water=.2;g.food=70
  const panel=passengerPanel(g,[ferry],ferry,'Quay <1>','1 h 45 min',canTravel(g,ferry))
  for(const text of ['Quay &lt;1&gt;','Day 2','Garden greens × 3','+7 water','+15 food','hold:greens','Short by'])
    assert.ok(panel.includes(text),text)
  assert.doesNotMatch(panel,/(hold|use):(dirty|fish)|use:greens/)
  assert.equal(g.tickets,undefined)
  assert.ok(g.holdItem('greens'))
  assert.equal(g.water,.2)
  assert.match(passengerPanel(g,[ferry],ferry,'Quay <1>','1 h 45 min',canTravel(g,ferry)),/use:greens/)
  assert.ok(g.useFromPack('greens'))
  assert.equal(canTravel(g,ferry),'')
  assert.deepEqual(journeyCheck(g,ferry).loss,[{id:'greens',amount:2}])
  assert.equal(g.water,7.2)
  assert.equal(g.bag.greens,3)
  g.bleed=1
  assert.equal(journeyCheck(g,leg).options[0],'bandage')
  assert.match(canTravel(g,leg),/wounds/)
})

test('a fatal leg offers the furthest affordable earlier stop on the actual service and earns nothing',()=>{
  const g=ready()
  g.infection=100;g.health=3.885
  const first={...leg,id:'Fish',name:'Fish Market',stops:1,minutes:2}
  const safe={...leg,id:'Basin',name:'South Basin',stops:2,minutes:3}
  const choices=[{...safe,line:'other'},{...safe,direction:'opposite'},safe,first,leg]
  const forecast=journeyCheck(g,leg)
  assert.ok(forecast.options.includes('feverStrip'))
  assert.equal(forecast.state.deathCause,'Infection')
  assert.equal(earlierStop(g,choices,leg,forecast.state),safe)
  const html=passengerPanel(g,choices,leg,'West Gate','5 min','')
  assert.match(html,/Fatal before arrival/)
  assert.match(html,/trip:2/)
  assert.equal(canTravel(g,leg),'')
  assert.equal(finishTrip(g,leg),false)
  same(g,forecast.state)
  assert.equal(g.tickets,undefined)
  const survivor=ready()
  survivor.infection=100;survivor.health=3.885
  assert.ok(survivor.use('feverStrip'))
  assert.equal(earlierStop(survivor,choices,leg,journeyCheck(survivor,leg).state),undefined)
  assert.ok(finishTrip(survivor,leg))
})

test('saved tickets recognise a clockwise return by line and stop IDs and leave a planned change first',()=>{
  const g=ready('explore')
  assert.equal(journeyCheck(g,leg),undefined)
  const back={...leg,origin:leg.id,id:leg.origin,from:leg.name,name:leg.from,minutes:2,stops:1}
  const alternate={...back,line:'different'},trips=[alternate,{...back,origin:'Crossing'},back]
  assert.ok(finishTrip(g,leg))
  const other=world({saved:save(g)})
  assert.ok(wayBack(other,back))
  assert.equal(wayBack(other,alternate),undefined)
  assert.equal(wayBack(other,trips[1]),undefined)
  assert.deepEqual(departureLabels(other,trips,-1).map(v=>v.i),[2,0,1])
  assert.deepEqual(departureLabels(other,trips,1).map(v=>v.i),[1,2,0])
  for(let i=0;i<9;i++)assert.ok(finishTrip(other,i%2?leg:back))
  assert.equal(save(other).tickets.length,6)
  assert.ok(other.tickets[0].at>other.tickets.at(-1).at)
  const g2=ready()
  assert.ok(!Object.hasOwn(save(g2),'tickets'))
})

test('nearby parking, cargo and an existing map pin stay independent of ticket history',()=>{
  const g=ready()
  const vehicle=(id,x,tripTime)=>g.vehicles[id]={id,p:[x,0],v:0,y:0,parked:true,tripTime,model:1,type:'car',yaw:0,u:[0,-1],hp:100,fuel:30}
  const van=vehicle('van',42,6)
  vehicle('other',79,3)
  vehicle('unknown',5)
  vehicle('far',181,18)
  vehicle('rolling',33,21).rolling=true
  g.cache['boot/van']={water:5}
  g.marker=[14,12]
  g.checkStorage=()=>assert.fail('Opening a closed boot')
  assert.equal(stationParking(g),van)
  assert.ok(finishTrip(g,leg))
  assert.deepEqual(g.cache['boot/van'],{water:5})
  van.p[0]=91
  const [stop,car]=mapPlaces(g,g.p,{},[],'','trips')
  assert.equal(stop.trip.name,leg.from)
  assert.match(car.trip.note,/Moved/)
  assert.deepEqual(g.tickets[0].park.p,[42,0])
  assert.deepEqual(car.p,[91,0])
  delete g.vehicles.van
  assert.match([...ticketPlaces(g)][1].label,/Last parked/)
  assert.deepEqual(g.marker,[14,12])
  g.roadSeat='guest'
  assert.equal(stationParking(g),undefined)
  g.roadReturn={id:'other',p:[79,0]}
  assert.equal(stationParking(g),g.vehicles.other)
})

test('the host owns the stubs, suppresses unchanged frames and rejects malformed history before actor edits',()=>{
  const g=ready(),client=ready(),tx={},rx={}
  client.serverReplica=true
  assert.ok(finishTrip(g,leg))
  const sent=makeFrame(g,tx)
  assert.deepEqual(sent.tickets,g.tickets)
  assert.ok(applyFrame(client,sent,rx))
  assert.deepEqual(client.tickets,g.tickets)
  assert.equal(makeFrame(g,tx).tickets,undefined)
  const before=wire(client.tickets),hp=client.health
  const next=makeFrame(g,tx)
  next.actor.health=60
  const snapshot=save(g),entry=g.tickets[0]
  for(const bad of [{p:[null,2]},{line:'constructor'},{id:entry.origin},{floor:22},{from:'a\nb'},
    {p:[2]},{park:{id:'van',plate:'BAD',p:[186,0]}},{minutes:-1},{free:true}]){
    const tickets=[{...entry,...bad}]
    assert.equal(validTickets(tickets),false)
    assert.throws(()=>validateSurvivor({...snapshot,tickets}),/passenger tickets/)
    assert.throws(()=>applyFrame(client,{...next,tickets},rx),/Invalid actor/)
    assert.deepEqual(client.tickets,before)
    assert.equal(client.health,hp)
  }
  assert.equal(validTickets(Array(7).fill(entry)),false)
  assert.ok(finishTrip(g,ferry))
  assert.ok(applyFrame(client,makeFrame(g,tx),rx))
  assert.deepEqual(client.tickets,g.tickets)
  delete g.tickets
  assert.ok(applyFrame(client,makeFrame(g,tx),rx))
  assert.equal(client.tickets,undefined)
})
