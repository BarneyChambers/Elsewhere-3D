import {dist,dist2} from './geo.js'

// Leave the final pin in place. Navigation projects the survivor onto
// one street leg only, never onto a train alignment or a shipping lane.
export function applyRoute(g,plan,mode=plan?.mode){
  const staged=plan?.legs?.length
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

export function boardingGuide(g,cue){
  if(cue&&cue.title!=='Destination')return cue
  const plan=currentJourney(g),stand=plan?.legs[plan.cursor].parking
  if(stand){
    const near=dist(g.p,stand.p),metres=cue?.metres??near
    const title='Park bicycle'
    return {...cue,next:stand.p,arrow:'P',title,metres,remaining:cue?.remaining??metres,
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
