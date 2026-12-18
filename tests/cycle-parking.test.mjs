import test from 'node:test'
import assert from 'node:assert/strict'
import {World,planJourney} from '../Elsewhere/src/index.js'
import {add,dist,dot,heading,normal,sub,tile,unit} from '../src/geo.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {applyRoute,boardingGuide,currentJourney,journeyChange,plannedTicket,resumeJourney,walkFromStand} from '../src/itinerary.js'
import {arrival,departures} from '../src/transit.js'
import {FieldMap} from '../src/map.js'
import {bicycleParking} from '../src/cycles/access.js'
import {buildOrder,orderVehicle} from '../src/coach/catalogue.js'

const seed='Survey-db9ebe01',p=[298248.9137994161,-27492.662649229933]
const id='cape/2/b12e9z6c~ab/cycles',parking={id,p,name:'Rue de Châteaille',seconds:30}
function makePlan(a,b){
  return {mode:'cycle',p:[a,p,b],parking,legs:[
    {role:'park',p:[a,p],mode:'cycle',parking,seconds:33,metres:dist(a,p)},
    {role:'egress',p:[p,b],mode:'walk',seconds:4,metres:dist(p,b)}
  ]}
}

test('the bicycle stand keeps both loops off the route and puts a rider on the walking side',()=>{
  const w=new World(seed),land=new Land(w)
  const d=land.generate(...p.map(tile),0,'survival')
  const rack=d.features.find(f=>f.id===id)
  assert.ok(rack)
  const a=d.features.find(f=>f.id===id+'/entry').p[0]
  const b=d.features.find(f=>f.id===id+'/exit').p.at(-1)
  const loops=d.solids.filter(s=>s.stand?.id===id)
  assert.equal(loops.length,3)
  assert.equal(loops.filter(s=>s.h<1).length,2)
  for(const s of loops)assert.ok(dist(p,s.a)>1.2)
  const g=new Game({seed,p,centre:p,town:'Clamaumont',yaw:0},{mode:'survival'})
  g.integrate(d)
  const order=buildOrder('Morning ride','folding'),u=unit(sub(p,a))
  const v={...orderVehicle(order,'bike/'+order.stamp),p,y:g.space.ground(p),u,yaw:heading(u),
    type:'car',hp:100,fuel:100,v:0,modified:true}
  g.vehicles[v.id]=v
  g.driving=v.id
  g.reindex()
  assert.equal(bicycleParking(g,v).id,id)
  assert.equal(bicycleParking(g,{...v,y:v.y+4}),undefined)
  assert.equal(bicycleParking(g,{...v,p:a}),undefined)
  const plan=makePlan(a,b)
  g.marker=b
  applyRoute(g,plan)
  assert.equal(g.route,plan.legs[0].p)
  const map=new FieldMap({game:g})
  assert.equal(map.mode,'park')
  assert.match(map.routeControl(),/Park and walk/)
  assert.match(map.routeStatus(),/Rue de Châteaille/)
  assert.equal(plannedTicket(g,{},{}),false)
  assert.match(boardingGuide(g,{title:'Destination',metres:1}).text,/Park.*bicycle/)
  g.drive(v)
  assert.ok(v.parked&&!v.fall&&!v.tip)
  assert.equal(g.driving,null)
  assert.ok(dot(sub(g.p,p),normal(u))>0,'step away from the bicycle onto the exit')
  assert.equal(g.marker,b)
  assert.equal(currentJourney(g).cursor,1)
  assert.equal(g.route,plan.legs[1].p)
  assert.equal(new FieldMap({game:g}).mode,'walk')
  assert.equal(boardingGuide(g,null),null)
  assert.ok(dist(g.space.move(g.p,sub(b,g.p),g.y,.33,1.74,null,g),b)<.02)
})

test('a dedicated client advances local directions only after confirming a parked bicycle and its stand',()=>{
  const a=add(p,[1,0],-24),b=add(p,[0,1],15),plan=makePlan(a,b)
  const g=new Game({seed,p,centre:p,town:'Clamaumont',yaw:0},{mode:'survival'})
  const order=buildOrder('Morning ride','folding')
  const v={...orderVehicle(order,'bike/'+order.stamp),p,y:10,parked:false}
  g.vehicles[v.id]=v
  g.driving=v.id
  g.marker=b
  g.serverReplica=true
  let stand
  g.space.each=(p,r,callback)=>callback({stand,y:10})
  applyRoute(g,plan)
  g.updateGuidance()
  assert.match(g.directions.text,/Park/)
  g.driving=null
  g.updateGuidance()
  v.parked=true
  g.updateGuidance()
  stand={id:'elsewhere',p}
  g.updateGuidance()
  stand=parking
  g.passenger='car'
  g.updateGuidance()
  g.passenger=null
  g.board={id:v.id}
  g.updateGuidance()
  assert.equal(g.route,plan.legs[0].p)
  g.board=null
  g.updateGuidance()
  assert.equal(g.route,plan.legs[1].p)
  assert.equal(g.marker,b)
  assert.equal(g.messages.length,0)
  assert.equal(g.vehicles[v.id],v)
  assert.equal(g.routePlan.cursor,1)
  g.updateGuidance()
  assert.equal(g.routePlan.cursor,1)
})

test('a ride to the ferry leaves the bike behind and guides the passenger to the shop',()=>{
  const w=new World('Port-7')
  const a=[225604.8469045569,-4105.419034324622],b=[211185.62242982426,18702.28156847988]
  const plan=planJourney(w,a,b,{parkBike:true})
  const [bike,apron,boat,walk]=plan.legs
  const g={p:a,marker:b,vehicles:{}}
  applyRoute(g,plan)
  const map=new FieldMap({game:g})
  assert.equal(map.mode,'parkTransit')
  assert.match(map.routeStatus(),/30 s to park/)
  const source={id:boat.from.fixture,p:boat.from.p}
  const ticket=departures(w,source).trips.find(t=>t.id===boat.to.id)
  assert.equal(ticket.minutes,62)
  assert.equal(plannedTicket(g,source,ticket),false)
  assert.equal(walkFromStand(g,{id:'another'}),false)
  g.p=bike.parking.p
  assert.equal(walkFromStand(g,bike.parking),true)
  assert.equal(new FieldMap({game:g}).mode,'transit')
  assert.equal(g.route,apron.p)
  assert.equal(plannedTicket(g,source,ticket),true)
  const next=journeyChange(g,source,ticket)
  g.p=arrival(w,ticket)
  assert.ok(resumeJourney(g,next))
  assert.equal(g.route,walk.p)
  assert.equal(g.marker,b)
  assert.equal(currentJourney(g).cursor,3)
})
