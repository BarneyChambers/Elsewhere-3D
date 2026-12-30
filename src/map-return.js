import {dist2} from './geo.js'
import {applyRoute,currentJourney,publicLevel,routeIntent,upperRoadAt} from './itinerary.js'
import {fieldWalk} from './ground-walk.js'

// History is per survivor and per run. Only copy destinations, levels and
// planner preferences. Tracks, tickets and world objects can go stale.
const books=new WeakMap()
function book(g){
  let b=books.get(g)
  const wave=g.mode==='horde'?g.round?.number:undefined
  if(!b||b.seed!==g.seed||b.wave!==wave){
    b={seed:g.seed,wave,trips:[]}
    books.set(g,b)
  }
  return b.trips
}

export function departure(g){
  const upperRoad=g.driving&&upperRoadAt(g)
  return {p:g.p.slice(),floor:publicLevel(g),name:g.street||g.town,...upperRoad&&{upperRoad}}
}

export function rememberTrip(g,name,start,retry){
  if(!g.marker)return
  const trips=book(g),prior=trips.find(t=>t.marker===g.marker)
  if(prior&&!start&&!g.route&&g.resumeRoute?.marker!==g.marker)return prior.name
  const intent=routeIntent(g)
  const plan=currentJourney(g)
  const floor=intent?.floors?.endLevel??0
  let mode=intent?.mode||retry?.mode
  // After parking, recalculate only the remaining kind of journey.
  if(plan?.cursor&&plan.legs[0]?.role==='park'){
    mode=plan.mode==='cycle'?'walk':plan.access==='wheelchair'?'stepTransit':'transit'
  }
  const origin=intent?.origin||g.route?.[0]
  const roads=intent?.upperRoads
  const upperRoad=roads?.to||retry?.upperRoad
  start??=prior?.start||(origin&&{p:origin.slice(),floor:intent?.floors?.startLevel??0,...roads?.from&&{upperRoad:roads.from}})
  const regional=!!(intent?.regional||retry?.regional||!g.route&&prior?.regional&&prior.mode===mode)
  const trip={marker:g.marker,p:g.marker.slice(),name:name||prior?.name,mode,floor,start,regional,...upperRoad&&{upperRoad}}
  const index=trips.findIndex(t=>t.marker===g.marker||t.floor===floor&&t.upperRoad===upperRoad&&dist2(t.p,trip.p)<.01**2)
  if(index>=0)trips.splice(index,1)
  trips.unshift(trip)
  if(trips.length>6)trips.pop()
  return trip.name
}

// Inspect can open on the active waypoint. Confirming that same address
// must not break a route, including a lift at the same coordinates.
export function markSurvey(g,p,name){
  if(g.marker&&dist2(g.marker,p)<.01**2)return false
  rememberTrip(g)
  g.marker=p.slice()
  applyRoute(g,null)
  rememberTrip(g,name,departure(g))
  return true
}

// A local sketch already has a trail. Check each segment again before
// replacing a player's existing pin. A newly parked vehicle can block it.
export function markGround(g,plan,ground){
  if(!plan?.metres||dist2(plan.points[0],g.p)>.01**2||dist2(plan.points.at(-1),plan.p)>.01**2)return false
  const trail=fieldWalk(g,plan.points,ground)
  if(!trail)return false
  const name=(ground==='camp'?'Camp':'Pennant')+' · Stand here'
  markSurvey(g,plan.p,name)
  applyRoute(g,trail)
  rememberTrip(g,name,departure(g))
  return true
}

export function* returnTrips(g){
  for(const {marker,name,p,mode,floor,start,regional,upperRoad} of book(g)){
    if(marker!==g.marker)yield {name,label:name||'Previous waypoint',p:p.slice(),mode,floor,regional,...upperRoad&&{upperRoad}}
    if(start)yield {origin:true,name:start.name||'Route start',label:'Start · '+(start.name||name||'Route'),
      p:start.p.slice(),mode,floor:start.floor,regional,...start.upperRoad&&{upperRoad:start.upperRoad}}
  }
}
