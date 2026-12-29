import {viewWorldKey} from '../../../../Elsewhere/app/view-link.js'
import {districtBriefs} from '../../../../Elsewhere/src/world-depth/reg/contract.js'
import {dist} from '../../../geo.js'
import {applyRoute} from '../../../itinerary.js'
import {fieldStep,fieldWalk} from '../../../ground-walk.js'
import {walkingRoute} from '../../../walking-route.js'
import {validDistrictStops,districtReply,districtGuide,districtBarriers,sameDistrictBarriers,sameDistrictAccess} from './visited.js'

const checked=new WeakMap(),unsaved=new WeakSet()
const name=role=>role+' · '+districtBriefs[role].role+' · reserved ground'
const point=at=>[at[0],at[2]]
const local=g=>g.mode==='explore'&&!g.replica&&!g.serverReplica&&!g.coopWorld&&!g.coopLive&&!g.metroParty&&
  g.seatId==null&&g.roadSeat==null&&!g.guest&&!g.otherSimulation&&!g.benchmark
const onFoot=g=>g.mode==='explore'&&g.ready&&!g.dead&&!g.arrivalPending&&!g.waitingTerrain&&!g.driving&&!g.passenger&&!g.air&&!g.room&&
  !g.swimming&&!g.board&&!g.seat&&!g.trainTrip&&!g.flight&&!g.helm&&!g.pilot&&!g.support&&!g.vault&&!g.descent
function clear(space,at){
  const p=point(at)
  if(!space.get(p))return false
  const y=space.ground(p,at[1])
  return Number.isFinite(y)&&Math.abs(y-at[1])<=.23&&!space.water(p,y)&&!space.room(p,y)&&
    !space.publicFloor(p,y)&&!space.solid(p,y,Math.hypot(3,.125),1.74)
}
export function districtFoot(g){
  if(!onFoot(g)||!g.p||!g.space||![g.p[0],g.y,g.p[1]].every(Number.isFinite))return null
  const foot=[g.p[0],g.y,g.p[1]]
  return clear(g.space,foot)?foot:null
}

export function clearDistrictVisits(g){
  checked.delete(g)
  // Keep the marker and the saved book, but never keep walking on a
  // withdrawn survey. Personal pins and unrelated walks have no such owner.
  if(g?.routePlan?.ground==='district'&&g.routePlan.p===g.route)applyRoute(g,null)
}

// Reindexing can happen while the map is closed. Discard a changed
// approval even if the old wall later returns to the same position.
export function checkDistrictGround(g){
  const entry=checked.get(g)
  if(!entry)return
  if(!sameDistrictBarriers(g,entry.barriers)||entry.access&&!sameDistrictAccess(g,entry.access,{settled:true}))
    clearDistrictVisits(g)
}

function marked(g,rows){
  return g.marker&&rows.find(row=>dist(point(row.at),g.marker)<.01)
}

// A saved district walk retains the original pin, never its old trail.
// Distinguish that pin from an unrelated street or personal waypoint.
export function districtTarget(g){
  const book=local(g)?g.districtStops:checked.get(g)?.book
  return book&&validDistrictStops(book,g.seed)?marked(g,book.rows)?.role:undefined
}

function showVisits(g,entry){
  const plan=g.routePlan
  // Retire just this district's directions when a current owner read
  // no longer verifies the endpoint. The player's pin and book survive.
  if(plan?.ground==='district'&&g.route&&plan.p===g.route&&g.marker&&
    dist(g.route.at(-1),g.marker)<.01&&marked(g,entry.rows)?.role!==plan.districtRole)applyRoute(g,null)
  checked.set(g,entry)
}

export function districtPlaces(g){
  checkDistrictGround(g)
  const entry=checked.get(g)
  if(!entry||g.mode!=='explore'||g.dead||!validDistrictStops(entry.book,g.seed))return []
  if(entry.online?local(g):!local(g)||entry.book!==g.districtStops)return []
  return entry.rows.map(({role,at})=>({name:name(role),p:point(at)}))
}

// The player sees the mapped return at a visited plot. The guide never
// moves the marker or overrides the live, short-distance collision check.
export function districtNote(g,place){
  if(!place||!districtPlaces(g).some(v=>v.name===place.name&&dist(v.p,place.p)<.001))return ''
  const guide=checked.get(g).guide
  const row=guide?.rows.find(r=>name(r.role)===place.name)
  if(!row)return ''
  const to=row.road?'road':'entrance'
  return guide.region+' ('+guide.language+') \u00b7 '+row.countyFunction+'. From '+row.role+
    ', the mapped return to the '+to+' starts '+row.heading+'. '+Math.round(row.metres)+' m long, '+row.width+' m wide.'
}

// Display a verified personal reply only. The host alone changes the
// online checkpoint. Never promote local coordinates into a shared claim.
export function publishDistrictVisits(g,book,current,guide){
  if(!current()||local(g)||g.mode!=='explore'||g.dead||!validDistrictStops(book,g.seed))return false
  if(!districtGuide(guide,book.planKey,book.rows.map(row=>row.role)))return false
  const copy=structuredClone(book)
  showVisits(g,{online:true,book:copy,barriers:districtBarriers(g),rows:copy.rows,guide:structuredClone(guide)})
  return true
}

// Reopen remembered stops only after the worker verifies them against the
// active world. A new stop also needs the very same survivor still on foot
// in the same clear spot, with the same map open, when the reply arrives.
export async function checkFootprints(g,world,remember,current){
  if(!local(g))return 'Visited districts are available in solo Explore.'
  const previous=g.districtStops,seed=g.seed
  const stops=previous??{planKey:viewWorldKey(seed),rows:[]}
  const foot=remember?districtFoot(g):null
  if(remember&&!foot)return 'Stand on clear public ground on foot to check your position.'
  // Empty ground has no access grant. A wall can appear and disappear
  // before the worker replies, leaving exactly the old list of barriers.
  const revision=g.navVersion,barriers=districtBarriers(g),access=barriers.length?g.districtAccess():null
  if(barriers.length&&!access)return 'Could not verify the current district entrance. Try again.'
  const task={seed,stops,foot,...access&&{barriers,access}}
  let answer
  try{answer=await world.ask('districts',task)}catch{answer=null}
  if(!current())return
  if(seed!==g.seed||previous!==g.districtStops||!local(g)||revision!==g.navVersion||
    !sameDistrictBarriers(g,barriers)||
    access&&!sameDistrictAccess(g,access)||!districtReply(task,answer)){
    clearDistrictVisits(g)
    return 'Could not verify visited districts. Try again.'
  }
  const rows=stops.rows.filter(row=>answer.known.includes(row.role))
  let note=remember?'No district confirmed at your feet.':'Checked your visited districts.'
  if(foot&&answer.here){
    if(!onFoot(g)||dist(g.p,point(foot))>.01||Math.abs(g.y-foot[1])>.01||!clear(g.space,foot))
      return 'Your position changed. Check again on clear ground.'
    if(!answer.known.includes(answer.here)){
      const visit={role:answer.here,at:foot}
      rows.push(visit)
      g.districtStops={planKey:stops.planKey,rows:[...stops.rows.filter(row=>row.role!==visit.role),visit]}
      unsaved.add(g.districtStops)
    }
    note='Visited '+name(answer.here)+'.'
  }
  if(rows.length<stops.rows.length&&!answer.here)
    note+=' Some sites no longer match. Your saved visits are unchanged.'
  const book=g.districtStops
  if(book)showVisits(g,{book,barriers,access,rows:structuredClone(rows),guide:structuredClone(answer.guide)})
  if(remember&&book&&unsaved.has(book)){
    // Preserve the visit in memory if a checkpoint is interrupted. Retry
    // from the same immutable book without appending a duplicate stop.
    try{if(await g.onSave())unsaved.delete(book)}catch{}
    if(unsaved.has(book))note+=' Visit kept in this session. Check again to retry saving.'
  }
  return note
}

export function districtWalk(g,place){
  if(!districtPlaces(g).some(v=>v.name===place.name&&dist(v.p,place.p)<.001))
    return {error:'Check your visited districts again before walking. Waypoint unchanged.'}
  if(!onFoot(g))return {error:'Return to the ground on foot first.'}
  const {at,role}=checked.get(g).rows.find(row=>name(row.role)===place.name)
  const p=point(at),metres=dist(g.p,p)
  if(metres<=.8)return {error:'You are already here.'}
  if(metres>96)return {error:'Move within 96 m to check a local walking route.'}
  if(!g.space.get(p))return {error:'District terrain is still loading. Waypoint unchanged.'}
  if(!clear(g.space,at))return {error:'District approach blocked. Waypoint unchanged.'}
  const reach=(q,y)=>dist(q,p)<.62&&fieldStep(g.space,q,p,y)!==undefined
  const {points}=walkingRoute(g.space,g.p,g.y,p,reach,8000,fieldStep)
  const plan=points&&fieldWalk(g,[...points,p],'district')
  return plan?{plan:{...plan,districtRole:role}}:{error:'No clear walk to this district. Waypoint unchanged.'}
}
