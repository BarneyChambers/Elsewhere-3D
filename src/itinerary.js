import {usableRoute,matchesUpperRoads} from '../Elsewhere/src/routing.js'
import {dist,dist2,readableDistance} from './geo.js'
import {compoundRoute,laneGuide,sameCompound} from './compound-route.js'
import {recoverWalk} from './ground-walk.js'
import {resumeRoadWalk} from './road-trail.js'
import {stairTrace} from './crew/meet-guide.js'
import {pierAt} from './boats/locations.js'

// Follow the tyres at their current height. A map coordinate alone cannot
// distinguish the one-way deck from an overlapping street.
export function upperRoadAt(g){
  const v=g.driving&&g.vehicles?.[g.driving],p=v?.p||g.p,y=v?.y??g.y
  const floor=g.space?.publicFloor?.(p,y)
  // Near the ramp tip both surfaces can be within the suspension range.
  if(floor?.upperRoad&&Math.abs(y-floor.y)<Math.abs(y-g.space.height(p)))return floor.id
}
export function upperDestination(g){
  const pending=g.resumeRoute
  if(pending&&pending.marker===g.marker)return pending.upperRoads?.to
  if(g.route&&g.routePlan?.p===g.route)return g.routePlan.upperRoads?.to
}

export function directionsPlan(g,world,request){
  const {b,mode,regional,floors}=request
  if(mode==='drive'&&g.driving&&request.upperRoads===undefined&&dist2(request.a,g.p)<.01**2){
    const from=upperRoadAt(g)
    if(from)return world.ask('route',{...request,upperRoads:{from}})
  }
  if(!regional&&!floors&&sameCompound(g,b,mode)){
    const local=compoundRoute(g,b,mode)
    if(!local)return {blocked:'base'}
    // Rebuild the remaining walk around today's obstacles but retain the
    // original starting point for a return trip after a save and reload.
    local.origin=request.a.slice()
    return local
  }
  return world.ask('route',request)
}

// Leave the final pin in place. Navigation projects the survivor onto
// one street leg only, never onto a train alignment or a shipping lane.
export function applyRoute(g,plan,mode=plan?.mode){
  g.resumeRoute=null
  const staged=plan?.legs?.length
  if(plan?.mode==='indoor')g.marker=plan.p.at(-1).slice()
  g.routePlan=plan?{...plan,mode:staged?plan.mode:mode,...(staged&&{cursor:plan.cursor??0})}:null
  g.route=staged?plan.legs[g.routePlan.cursor].p:plan?.p||null
  g.navigator=g.directions=null
}
export function atlasRoute(g,q){
  g.marker=q.journey?.at(-1)||[q.x,q.y]
  applyRoute(g,q.plan?{...q.plan,regional:true}:null,q.mode)
  if(!q.plan&&q.mode!=='transit')g.route=q.journey||null
}
export function currentJourney(g){
  const plan=g.routePlan
  return g.marker&&g.route&&plan?.legs?.[plan.cursor]?.p===g.route?plan:null
}
export function walkFromStand(g,stand){
  const plan=currentJourney(g)
  if(!stand||!plan||plan.legs[plan.cursor].parking?.id!==stand.id)return false
  applyRoute(g,{...plan,cursor:plan.cursor+1})
  return true
}
export function publicLevel(g){
  const kind=g.space?.publicFloor?.(g.p,g.y)?.kind
  return kind==='arcade'?-1:kind==='platform'||kind==='observation'?1:0
}
function nextLift(g){
  const plan=currentJourney(g),leg=plan?.legs[plan.cursor+1]
  return leg?.role==='lift'?leg:null
}
export function plannedLift(g,fixture,level){
  const leg=nextLift(g)
  return !!(leg&&fixture?.id===leg.fixture&&fixture.level===leg.from.level&&level===leg.to.level)
}
export function followLift(g,fixture,level){
  if(!plannedLift(g,fixture,level))return false
  const leg=nextLift(g)
  if(publicLevel(g)!==level||dist2(leg.to.p,g.p)>1.5**2)return false
  if(g.serverReplica){
    // A locally clear door can still be obstructed on the host. Only
    // commit the next passage on receipt of an accepted landing pose.
    g.routePlan.pendingLift={id:leg.id,y:g.y,until:g.time+5}
    return false
  }
  applyRoute(g,{...g.routePlan,cursor:g.routePlan.cursor+2})
  return true
}
export function confirmLift(g,frame){
  const plan=currentJourney(g),pending=plan?.pendingLift
  if(!pending)return false
  const leg=nextLift(g)
  if(leg?.id!==pending.id||frame.time>pending.until||frame.dead){
    delete plan.pendingLift
    return false
  }
  if(dist2(leg.to.p,frame.p)>3.5**2||Math.abs(frame.y-pending.y)>1.15)return false
  delete plan.pendingLift
  applyRoute(g,{...plan,cursor:plan.cursor+2})
  return true
}
export function atDestination(g){
  if(!g.marker||dist2(g.p,g.marker)>=3**2)return false
  // A small boat sits inside the normal arrival radius. Keep a pier
  // waypoint through boarding and reload until the survivor steps ashore.
  if((g.helm||g.swimming)&&pierAt(g,g.marker))return false
  const expected=upperDestination(g)
  if((g.driving||expected)&&upperRoadAt(g)!==expected)return false
  if(g.routePlan?.ground&&g.routePlan.p===g.route&&
    (dist2(g.p,g.marker)>.8**2||g.driving||g.passenger||g.swimming||g.room))return false
  const stop=g.partner?.passbook?.meetings?.active?.site
  if(stop&&dist2(g.marker,stop.p)<.01**2&&
    (Math.abs(g.y-stop.y)>.87||g.space.cast(g.p,g.y+1.21,stop.p,stop.y+1.18,.063)<=.992))return false
  if(g.routePlan?.compound&&g.routePlan.p===g.route){
    const end=g.route.at(-1)
    if(dist2(g.p,end)>=3**2||g.space.cast(g.p,g.y+1.2,end,g.space.height(end)+1.2,.02)<.985)return false
  }
  const intent=g.resumeRoute
  if(intent?.marker===g.marker&&intent.floors&&publicLevel(g)!==intent.floors.endLevel)return false
  const plan=currentJourney(g)
  return !plan||plan.cursor===plan.legs.length-1&&
    (plan.mode!=='indoor'||plan.endLevel===publicLevel(g))
}

function nextBoarding(g){
  const plan=currentJourney(g)
  const next=plan?.legs[plan.cursor+1]
  return next?.role==='ride'?next:null
}

// A route is a suggestion. The fixture must still offer this exact ticket.
// A different destination, platform or direction ends the planned change.
export function plannedTicket(g,fixture,ticket){
  const leg=nextBoarding(g)
  return !!(leg&&fixture?.id===leg.from.fixture&&ticket?.line===leg.line&&ticket.id===leg.to.id&&
    (!leg.from.platform||ticket.platform===leg.from.platform&&ticket.sign===leg.sign))
}
export function journeyChange(g,fixture,ticket){
  if(!plannedTicket(g,fixture,ticket))return null
  const plan=g.routePlan
  return {plan:{...plan,cursor:plan.cursor+2},marker:g.marker}
}
export function resumeJourney(g,change){
  if(!change)return false
  const {plan,marker}=change,walk=plan.legs[plan.cursor]
  if(!walk||dist2(walk.p[0],g.p)>4**2)return false
  g.marker=marker
  applyRoute(g,plan)
  return true
}

// The router stops on a network edge. A dropped pin can still be on
// the far side of a verge, in a garden, or at an isolated building.
// Count this gap separately. Never append an unverified segment to a
// signed road, step-free path, lift ride or saved trace.
export function walkingGap(g){
  if(g.driving||!g.marker||!g.route?.length||currentJourney(g))return 0
  const gap=dist(g.route.at(-1),g.marker)
  return gap>=3?gap:0
}
function finalApproach(g,cue){
  if(g.driving||!g.marker||!g.route?.length)return cue
  const gap=walkingGap(g),direct=dist(g.p,g.marker)
  const last=cue.title==='Destination'
  // Once alongside the endpoint, follow the bearing to the actual pin.
  // The projection may already be outside the normal rejoin threshold.
  // Keep real turns and any earlier recovery instruction in place.
  if((last||cue.title==='Rejoin route')&&cue.remaining<=15&&
    (direct<=15||gap&&direct<=gap+3&&(direct<gap||dist(g.p,g.route.at(-1))<=3))){
    const title=gap?'Waypoint':'Destination'
    return {next:g.marker,arrow:'◆',title,text:title+' · '+readableDistance(direct),
      metres:direct,remaining:direct,bearing:true}
  }
  if(!gap)return cue
  const remaining=Math.max(direct,cue.remaining+gap)
  if(!last)return {...cue,remaining}
  return {...cue,remaining,title:'Path end',text:'Path end · '+readableDistance(cue.metres)}
}

export function boardingGuide(g,cue){
  const plan=currentJourney(g)
  if(cue&&(g.routePlan?.compound||g.routePlan?.ground)&&g.routePlan.p===g.route)return laneGuide(g,cue)
  if(cue&&!plan)return finalApproach(g,cue)
  if(plan?.mode==='indoor'&&plan.legs[plan.cursor].level!==publicLevel(g)){
    const waiting=plan.pendingLift&&g.time<=plan.pendingLift.until
    const title=waiting?'Waiting for the lift':'On another floor'
    return {next:g.p,arrow:'↕',title,text:waiting?title:title+' · Recalculate in map',metres:0,remaining:0}
  }
  if(cue&&cue.title!=='Destination')return cue
  const lift=nextLift(g)
  if(lift){
    const {from,to,code}=lift,metres=cue?.metres??dist(g.p,from.p)
    const title='Lift '+code+' · '+(to.label||'Level '+to.level)
    return {...cue,preview:false,next:from.p,arrow:to.level>from.level?'↑':'↓',title,metres,remaining:cue?.remaining??metres,
      text:title+(metres>3?' · '+Math.round(metres)+' m':'')}
  }
  const stand=plan?.legs[plan.cursor].parking
  if(stand){
    const near=dist(g.p,stand.p),metres=cue?.metres??near
    const title='Park bicycle'
    return {...cue,preview:false,next:stand.p,arrow:'P',title,metres,remaining:cue?.remaining??metres,
      text:near>2.1?title+' · '+Math.round(metres)+' m':title+' · Stop and dismount'}
  }
  const leg=nextBoarding(g)
  if(!leg)return cue
  const {from}=leg
  const title='Board '+(leg.ref||(leg.mode==='ferry'?'ferry':'train'))+
    (from.platform?' · platform '+from.platform:'')
  const metres=cue?.metres??dist(g.p,from.p)
  return {...cue,next:cue?.next||from.p,arrow:'◆',title,metres,remaining:cue?.remaining??metres,
    text:title+(metres>3?' · '+Math.round(metres)+' m':'')}
}

// Store the request and progress through its stops. Lift timers, current
// vehicle references and directions are local to the running simulation.
export function routeIntent(g){
  if(!g.marker)return
  if(g.resumeRoute?.marker===g.marker){
    const {marker,...intent}=g.resumeRoute
    return intent
  }
  const plan=currentJourney(g) || (g.route && g.routePlan?.p===g.route && g.routePlan)
  // Daily yields and the chosen material are a temporary field quote.
  if(!plan?.p?.length||plan.ground==='gather'||plan.ground==='district')return
  let mode=plan.mode
  const stepFree=plan.access==='wheelchair'
  if(mode==='indoor')mode=stepFree?'wheelchair':'walk'
  if(mode==='transit'){
    const park=plan.legs[0].role==='park'
    mode=park?(stepFree?'stepParkTransit':'parkTransit'):(stepFree?'stepTransit':'transit')
  }else if(mode==='cycle'&&plan.legs?.[0].role==='park')mode='park'
  if(!mode)return
  const origin=(plan.compound||plan.ground)&&plan.origin||plan.p[0]
  const intent={mode,origin:origin.slice(),cursor:plan.cursor??0,regional:!!plan.regional}
  if(mode==='drive'&&plan.upperRoads)intent.upperRoads={...plan.upperRoads}
  if(plan.ground)intent.ground=plan.ground
  if(plan.ground==='road')intent.road={...plan.road}
  if(plan.meeting)intent.meeting=plan.meeting
  if(plan.mode==='indoor')intent.floors={startLevel:plan.startLevel,endLevel:plan.endLevel}
  if(plan.legs)intent.stops=plan.legs.map(stopKey)
  return intent
}

function stopKey(leg){
  // Only immutable service/landing identifiers are compared on resume.
  return JSON.stringify([leg.role,leg.fixture,leg.line,leg.from?.id,leg.to?.id,leg.parking?.id,leg.level])
}

// Rebuild from authoritative map data rather than trusting serialized legs.
// A changed transfer must never advance the cursor to a different station.
export async function restoreDirections(g,world){
  const intent=g.resumeRoute
  if(!intent||intent.marker!==g.marker)return false
  const {mode,origin,marker,cursor,regional,floors,stops,upperRoads}=intent
  try{
    const plan=intent.meeting?stairTrace(g,intent.meeting,marker):
      intent.ground==='road'?resumeRoadWalk(g,intent.road,marker,origin):
      intent.ground?recoverWalk(g,marker,intent.ground,origin):
      await directionsPlan(g,world,{a:origin,b:marker,mode,regional,...(floors&&{floors}),...upperRoads&&{upperRoads}})
    if(g.resumeRoute!==intent||g.marker!==marker)return false
    // A saved cursor can point only to an independently navigable leg.
    // Vehicle and lift legs are advanced by the simulation.
    const leg=plan?.legs?.[cursor]
    const navigable=!plan?.legs||leg&&!['ride','lift'].includes(leg.role)
    if(navigable&&usableRoute(plan)&&(!floors||plan.mode==='indoor'&&plan.endLevel===floors.endLevel)&&
        (!upperRoads||matchesUpperRoads(upperRoads,plan,origin,marker))&&
        (stops?plan.legs?.length===stops.length&&plan.legs.every((leg,i)=>stopKey(leg)===stops[i]):floors||!plan.legs)){
      applyRoute(g,{...plan,cursor,regional},mode)
      return true
    }
  }catch{
    // The saved character can still resume if route generation is unavailable.
  }
  if(g.resumeRoute===intent&&g.marker===marker){
    // A compatible save can contain both a request and a legacy street
    // trace. Once the request fails the old trace can point to a changed
    // crossing or station. Keep the marker and floor for a map retry.
    g.route=g.routePlan=g.navigator=g.directions=null
    g.message(intent.road?'Waypoint kept. Recheck the walk in Cars.':intent.meeting?'Waypoint kept. Check the meeting in Crew.':'Waypoint kept. Recalculate directions in the map.',6)
  }
  return false
}
