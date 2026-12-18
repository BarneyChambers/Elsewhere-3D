// node tools/cycle-commute.mjs [--ferry]
// Trace the signed journey with the generated bicycle. Check both
// tyre contacts and the rider's collision envelope, then park and walk to
// the shop door. This checks geometry with stationary AI and prescribed
// headings. It does not simulate autonomous steering or a traffic stream.
import assert from 'node:assert/strict'
import {World,parkingJourney,planJourney} from '../Elsewhere/src/index.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {add,dist,heading,lerp,sub,tile,unit} from '../src/geo.js'
import {coachPlan} from '../src/coach/plan.js'
import {isPedal} from '../src/cycles/catalogue.js'
import {advanceBike,settleBike} from '../src/cycles/contact.js'
import {dismount} from '../src/cycles/access.js'
import {tickBoard} from '../src/boarding.js'
import {applyRoute,currentJourney,journeyChange,plannedTicket,resumeJourney} from '../src/itinerary.js'
import {arrival,canTravel,departures,finishTrip} from '../src/transit.js'

const ferry=process.argv.includes('--ferry')
const [seed,town,a,b]=ferry?
  ['Port-7','Port',[225604.8469045569,-4105.419034324622],[211185.62242982426,18702.28156847988]]:
  ['Survey-db9ebe01','Clamaumont',[299556.08007267263,-27560.82985422446],[298268.7238052681,-27592.01787133425]]
const world=new World(seed),land=new Land(world)
const g=new Game({seed,p:a,centre:a,town,yaw:0},{mode:'survival'})
const plan=ferry?planJourney(world,a,b,{parkBike:true}):parkingJourney(world,a,b)
const [ride,walk,boat,last]=plan.legs
const stats={seed,sectors:0,ride:0,walk:0,cycleMetres:ride.metres,walkMetres:walk.metres+(last?.metres||0)}
function load(p){
  if(g.space.get(p))return
  const d=land.generate(...p.map(tile),0,'survival')
  assert.ok(d.base.data.every(Number.isFinite)&&d.near.data.every(Number.isFinite),d.key)
  g.integrate(d)
  stats.sectors++
  for(const f of d.doors)if(dist(f.p,b)<.02)g.space.open.add(f.id)
}
function around(p){
  load(p)
  for(const axis of [[0,1],[1,0]])for(const sign of [-1,1])load(add(p,axis,1.3*sign))
}
function finishBoarding(){
  for(let k=0;k<240&&g.board;k++)tickBoard(g,{},1/30)
  assert.equal(g.board,null)
}
around(a)
const v=Object.values(g.vehicles).find(f=>isPedal(f)&&dist(f.p,a)<.02)
assert.ok(v)
const spec=coachPlan(v)
g.p=dismount(g,v)
g.y=g.space.ground(g.p)
assert.ok(g.canReachCar(v))
g.drive(v)
finishBoarding()
assert.equal(g.driving,v.id)
g.marker=b
applyRoute(g,plan)
assert.equal(g.route,ride.p)
for(const target of g.route){
  const from=v.p,n=Math.ceil(dist(from,target)/.16)
  if(!n)continue
  const u=unit(sub(target,from))
  for(let j=1;j<=n;j++){
    const p=lerp(from,target,j/n)
    around(p)
    assert.ok(advanceBike(g,v,spec,p,u)&&dist(v.p,p)<.05,'Obstruction at '+p+' after '+stats.ride+' samples')
    v.yaw=heading(v.u)
    settleBike(g.space,v,spec)
    g.space.reposition(v)
    g.p=v.p.slice()
    g.y=v.y
    stats.ride++
  }
}
assert.ok(dist(v.p,ride.parking.p)<.05)
g.drive(v)
finishBoarding()
assert.equal(g.driving,null)
assert.ok(v.parked&&!v.fall)
assert.equal(currentJourney(g).cursor,1)
assert.equal(g.route,walk.p)
function walkRoute(){
  for(const target of g.route.slice(1)){
    const from=g.p,n=Math.ceil(dist(from,target)/.16)
    for(let j=1;j<=n;j++){
      const p=lerp(from,target,j/n),prev=g.p
      around(p)
      g.p=g.space.move(prev,sub(p,prev),g.y,.33,1.74,null,g)
      g.y=g.footing(.033)
      assert.ok(dist(g.p,p)<.05&&!g.swimming,'Blocked walk at '+p)
      stats.walk++
    }
  }
}
walkRoute()
if(ferry){
  g.updateContext()
  const fixture=g.prompt?.item
  assert.equal(g.prompt?.action,'transit')
  assert.equal(fixture.id,boat.from.fixture)
  const ticket=departures(world,fixture).trips.find(t=>plannedTicket(g,fixture,t))
  assert.equal(ticket.id,boat.to.id)
  assert.equal(canTravel(g,ticket),'')
  const next=journeyChange(g,fixture,ticket)
  const p=arrival(world,ticket)
  const before=g.clock
  assert.ok(finishTrip(g,ticket))
  assert.equal(g.clock,before+ticket.minutes)
  stats.ferryMinutes=ticket.minutes
  g.relocate({p,town:ticket.name,centre:p})
  assert.ok(resumeJourney(g,next))
  around(p)
  g.readyAtSpawn(false,true)
  assert.equal(g.route,last.p)
  walkRoute()
}
assert.equal(g.vehicles[v.id],v)
assert.equal(g.space.open.size,1)
assert.ok(dist(g.p,b)<.02)
assert.ok(dist(v.p,ride.parking.p)<.05)
console.log(JSON.stringify(stats))
