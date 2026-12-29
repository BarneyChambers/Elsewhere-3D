import {viewWorldKey} from '../../../../Elsewhere/app/view-link.js'
import {districtBriefs,requiredRoles,countyFunctions} from '../../../../Elsewhere/src/world-depth/reg/contract.js'

// The player's footprints, in the player's own coordinates. Never serialize
// a placement, proof, private binding, route or unvisited district list.
const only=(value,fields)=>value!==null&&typeof value==='object'&&!Array.isArray(value)&&
  Object.keys(value).length===fields.length&&fields.every(key=>Object.hasOwn(value,key))
const role=id=>typeof id==='string'&&Object.hasOwn(districtBriefs,id)
const dense=(values,max)=>Array.isArray(values)&&values.length<=max&&Object.keys(values).length===values.length&&
  Array.from(values).every(value=>value!==undefined)
export const footPosition=p=>dense(p,3)&&p.length===3&&p.every(n=>Number.isFinite(n)&&Math.abs(n)<=2**39)

// Copy only the collision footprint used by Game.reindex. No camp IDs,
// stock, occupancy or records leave the game. The dedicated simulation
// takes this snapshot from its own player, never from the socket.
export function districtBarriers(game){
  return (game.structures??[]).filter(b=>b.w&&b.h>.33)
    .map(({p,y,u,w,d,h})=>[p[0],y,p[1],u[0],u[1],w,d,h])
}

// An adjusted approach needs the live simulation's permission. This
// record is used only for that worker call. No permit enters the save.
export function validDistrictAccess(grant,planKey){
  if(!only(grant,['state','eligibility']))return false
  const {state,eligibility}=grant
  if(!only(state,['planKey','mode','revision'])||state.planKey!==planKey||state.mode!=='explore'||
    !Number.isSafeInteger(state.revision)||state.revision<1||
    !only(eligibility,['mode','permissions','candidates'])||eligibility.mode!==state.mode||
    !dense(eligibility.permissions,1)||!dense(eligibility.candidates,1))return false
  const [id]=eligibility.permissions,[row]=eligibility.candidates
  return typeof id==='string'&&id.length>0&&id.length<=256&&
    only(row,['settlement','mode','planKey','revision','permitted'])&&row.settlement===id&&
    row.mode===state.mode&&row.planKey===planKey&&row.revision===state.revision&&row.permitted===true
}

// In-flight results belong to one navigation revision. A confirmed
// entrance survives routine sector streaming under the same authority.
export function sameDistrictAccess(g,grant,{settled=false}={}){
  const current=g.districtAccess()
  return !!(current&&grant)&&validDistrictAccess(current,grant.state.planKey)&&
    (settled||current.state.revision===grant.state.revision)&&
    current.eligibility.permissions[0]===grant.eligibility.permissions[0]
}

export function validDistrictBarriers(rows){
  return rows===undefined||Array.isArray(rows)&&Array.from(rows).every(row=>
    dense(row,8)&&row.length===8&&row.every(Number.isFinite)&&
    footPosition(row.slice(0,3))&&Math.abs(Math.hypot(row[3],row[4])-1)<.01&&
    row.slice(5).every(n=>n>=.01&&n<=128)&&row[7]>.33)&&Object.keys(rows).length===rows.length
}

export function sameDistrictBarriers(game,rows){
  const live=districtBarriers(game)
  if(live.length!==rows.length)return false
  if(live.every((row,i)=>row.every((v,j)=>v===rows[i][j])))return true
  // A room frame keeps distant walls first. Compare reordered footprints
  // once each without rounding coordinates or dropping duplicate walls.
  const remaining=new Map()
  for(const row of rows){
    const key=row.join(',')
    remaining.set(key,(remaining.get(key)??0)+1)
  }
  for(const row of live){
    const key=row.join(','),count=remaining.get(key)
    if(!count)return false
    remaining.set(key,count-1)
  }
  return true
}

// A clear approach can change twice while the terrain worker is busy.
// Compare its revision as well as the final geometry. Replicas can veto a
// stale result locally, but only the simulation can authorise a detour.
export function districtSurvey(g,{replica=false}={}){
  const {seed,navVersion}=g
  if(!Number.isSafeInteger(navVersion)||navVersion<0)return null
  const barriers=districtBarriers(g)
  const needsAccess=!replica&&barriers.length>0
  const access=needsAccess?g.districtAccess():null
  if(needsAccess&&(!access||access.state.revision!==navVersion))return null
  const current=()=>g.seed===seed&&g.navVersion===navVersion&&sameDistrictBarriers(g,barriers)&&
    (!access||sameDistrictAccess(g,access))
  return {barriers,access,current}
}

export function validDistrictStops(book,seed){
  if(!only(book,['planKey','rows'])||!dense(book.rows,requiredRoles.length))return false
  try{if(book.planKey!==viewWorldKey(seed))return false}catch{return false}
  return book.rows.every(r=>only(r,['role','at'])&&role(r.role)&&footPosition(r.at))&&
    new Set(book.rows.map(r=>r.role)).size===book.rows.length
}

// The book remains a personal list of positions. A guide is ephemeral
// and covers exactly the confirmed subset of this request, in this world.
export function districtGuide(guide,key,roles){
  if(guide===undefined)return true // retained client or empty selection
  const ids=new Set(roles)
  const label=s=>typeof s==='string'&&s.length>0&&s.length<=128
  return only(guide,['planKey','region','language','rows'])&&guide.planKey===key&&
    label(guide.region)&&label(guide.language)&&ids.size>0&&dense(guide.rows,ids.size)&&
    guide.rows.length===ids.size&&guide.rows.every(row=>
      only(row,['role','countyFunction','width','heading','metres','road',
        'reservationEligible','travelEligible'])&&ids.delete(row.role)&&
      row.reservationEligible===true&&row.travelEligible===false&&
      countyFunctions.includes(row.countyFunction)&&row.width===6&&
      ['east','west','north','south'].includes(row.heading)&&typeof row.road==='boolean'&&
      Number.isFinite(row.metres)&&row.metres>0)
}

export function districtReply(task,answer){
  return validDistrictStops(task.stops,task.seed)&&
    (only(answer,['known','here'])||only(answer,['known','here','guide']))&&
    (answer.here===null||footPosition(task.foot)&&role(answer.here))&&
    dense(answer.known,task.stops.rows.length)&&new Set(answer.known).size===answer.known.length&&
    answer.known.every(id=>task.stops.rows.some(row=>row.role===id))&&
    districtGuide(answer.guide,task.stops.planKey,answer.here?[...answer.known,answer.here]:answer.known)
}
