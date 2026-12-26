import {dist2,heading,sub,turn} from './geo.js'
import {MINUTES_PER_SECOND} from './climate.js'

// A contact tells the survivor which side was struck. Never retain the
// attacker, location, weapon, precise angle or any way to track movement.
const signals=new WeakMap(),latest=new WeakMap(),identities=new WeakMap(),views=new WeakMap()
const kinds=['bite','shot','fire','blast','air','guard','parry','carBite','carShot','carBlast','impact',
  'biteFlank','biteSpent','biteLate','biteStrike','biteStun']
const capacity=8,life=4,reviewLife=45
export const sector=angle=>Math.round(angle*4/Math.PI)&7
export const vehicleHit=kind=>kind==='impact'||kind.startsWith('car')
const viewYaw=g=>g.rearView?(g.vehicles?.[g.driving]?.yaw??g.camYaw)+Math.PI:g.camYaw||0
export function viewSector(g,side,hit){
  if(side<0)return -1
  // A local contact has two eight-way labels, compass and camera. A
  // second rounding of the compass alone can put a frontal hit on the
  // flank. Use the centre of their overlap when turning afterwards.
  // Remote frames only carry the original private compass sector.
  const start=views.get(hit),world=side*Math.PI/4
  const offset=start?turn(world,start.yaw+start.relative*Math.PI/4)*.5:0
  return sector(world+offset-viewYaw(g))
}
const guarded=kind=>kind==='guard'||kind==='parry'
const round=g=>g.mode==='horde'?g.round?.number:0
function identity(entity){
  if(!entity)return
  if(!identities.has(entity))identities.set(entity,{})
  return identities.get(entity)
}
const ride=g=>identity(g.vehicles?.[g.driving])
const current=(g,s)=>s&&s.space===identity(g.space)&&s.round===round(g)
const age=(g,h)=>g.time-h.at
const fresh=(g,h,limit=life)=>age(g,h)>=-.002&&age(g,h)<=limit&&
  (g.mode==='explore'||(g.clock||0)>=h.clock-.01&&(g.clock||0)-h.clock<=limit*MINUTES_PER_SECOND+.02)
const state=g=>({space:identity(g.space),round:round(g),ride:ride(g),rows:[],sequence:0})

// Keep just the last contact for a short, private Condition review.
// A periodic network refresh must not reinterpret it after a camera turn.
function remember(g,s,refresh=false){
  const h=s.rows.at(-1),old=latest.get(g)
  if(refresh&&current(g,old)&&s.ride===old.ride&&h.id===old.hit.id&&h.at===old.hit.at&&
    h.kind===old.hit.kind&&h.side===old.hit.side&&h.loss===old.hit.loss)return
  latest.set(g,{space:s.space,round:s.round,ride:s.ride,hit:{...h,relative:viewSector(g,h.side,h)}})
}
export function lastImpact(g){
  const entry=latest.get(g)
  if(current(g,entry)&&!g.dead&&g.health>0&&fresh(g,entry.hit,reviewLife))return entry.hit
  latest.delete(g)
}

export function incomingHit(g,kind,p,amount=0){
  if(g.serverReplica||g.benchmark||g.dead||!kinds.includes(kind)||!Number.isFinite(g.time))return
  if(!guarded(kind)&&!(amount>0))return
  let s=signals.get(g)
  if(!current(g,s)||s.ride!==ride(g)||!fresh(g,s.rows.at(-1))){
    s=state(g)
    signals.set(g,s)
  }
  const angle=p&&g.p&&dist2(g.p,p)>.12**2?heading(sub(p,g.p)):null
  const side=angle==null?-1:sector(angle)
  const loss=guarded(kind)?0:Math.max(1,Math.round(Math.min(amount,100)*10))
  const hit={id:++s.sequence,kind,side,loss,at:g.time,clock:g.clock||0}
  if(side>=0){
    const yaw=viewYaw(g)
    views.set(hit,{yaw,relative:sector(angle-yaw)})
  }
  s.rows.push(hit)
  if(s.rows.length>capacity)s.rows.shift()
  remember(g,s)
}

export function currentHits(g){
  const s=signals.get(g)
  if(!s)return
  if(!current(g,s)||s.ride!==ride(g)||!s.rows.length||!fresh(g,s.rows.at(-1))){
    if(!current(g,s))latest.delete(g)
    signals.delete(g)
    return
  }
  return s.rows.filter(h=>fresh(g,h))
}

// This optional channel belongs to the affected player. A periodic full
// frame may repeat a contact. Keep its original age and sequence number.
export function impactFrame(g,context,full){
  const s=signals.get(g)
  if(!s||g.dead||!full&&context.latestImpact===s.rows.at(-1))return
  const hits=currentHits(g)
  if(!hits)return
  context.latestImpact=s.rows.at(-1)
  return hits.map(h=>[h.id,Math.round(h.at*1000),kinds.indexOf(h.kind),h.side,h.loss])
}

export function validImpactFrame(rows,time){
  if(!Number.isFinite(time)||time<0||!Array.isArray(rows)||rows.length<1||rows.length>capacity)return false
  const now=Math.round(time*1000)
  let prior=0,last=0
  for(const row of rows){
    if(!Array.isArray(row)||row.length!==5)return false
    for(const field of row)if(!Number.isSafeInteger(field))return false
    const [id,stamp,k,side,loss]=row
    if(id<=prior||stamp<last||stamp>now+1||stamp<now-life*1000-1||
      k<0||k>=kinds.length||side< -1||side>7||loss<0||loss>1000||guarded(kinds[k])!==(loss===0))return false
    prior=id;last=stamp
  }
  return true
}

export function receiveImpacts(g,rows,first){
  if(first){signals.delete(g);latest.delete(g)}
  if(!rows)return
  const s=state(g)
  for(const [id,stamp,k,side,loss] of rows){
    const at=stamp/1000
    s.rows.push({id,at,kind:kinds[k],side,loss,clock:(g.clock||0)-(g.time-at)*MINUTES_PER_SECOND})
    s.sequence=id
  }
  signals.set(g,s)
  remember(g,s,true)
}
