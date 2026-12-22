import {dist,dist2,readableDistance} from './geo.js'

// Leave the final pin in place. Navigation projects the survivor onto
// one street leg only, never onto a train alignment or a shipping lane.
export function applyRoute(g,plan,mode=plan?.mode){
  const staged=plan?.legs?.length
  if(plan?.mode==='indoor')g.marker=plan.p.at(-1).slice()
  g.routePlan=plan?{...plan,mode:staged?plan.mode:mode,...(staged&&{cursor:plan.cursor??0})}:null
  g.route=staged?plan.legs[g.routePlan.cursor].p:plan?.p||null
  g.navigator=g.directions=null
}
export function atlasRoute(g,q){
  g.marker=q.journey?.at(-1)||[q.x,q.y]
  applyRoute(g,q.plan,q.mode)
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
