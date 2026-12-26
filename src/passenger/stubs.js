import {dist2,pad2} from '../geo.js'
import {registration} from '../motor-record.js'

const services=['Rail','Metro','Ferry','Waterbus','Monorail','Cable car','Funicular','Tram','People mover']
const safe=(s,n)=>typeof s==='string'&&s.length>0&&s.length<=n&&s===s.trim()&&!/[\p{Cc}\p{Bidi_Control}]/u.test(s)
const identity=s=>safe(s,512)&&!['__proto__','prototype','constructor'].includes(s)
const name=s=>safe(s,192)
const short=s=>typeof s==='string'?Array.from(s.trim().replace(/[\s\p{Cc}\p{Bidi_Control}]+/gu,' ')).slice(0,96).join('').trim():''
const shape=(a,keys)=>a&&typeof a==='object'&&[Object.prototype,null].includes(Object.getPrototypeOf(a))&&
  Object.keys(a).every(k=>keys.includes(k))
const point=p=>Array.isArray(p)&&p.length===2&&p.every(n=>Number.isFinite(n)&&Math.abs(n)<=2**39)
const validPark=v=>shape(v,['id','p','plate'])&&identity(v.id)&&point(v.p)&&safe(v.plate,16)
const fields=['at','kind','service','line','origin','id','from','to','p','floor','minutes','park']
const valid=t=>shape(t,fields)&&services.includes(t.kind)&&[t.service,t.from,t.to].every(name)&&
  [t.line,t.origin,t.id].every(identity)&&t.origin!==t.id&&point(t.p)&&[-1,0,1].includes(t.floor)&&
  Number.isFinite(t.at)&&t.at>=0&&Number.isFinite(t.minutes)&&t.minutes>0&&
  (t.park===undefined||validPark(t.park)&&dist2(t.park.p,t.p)<=180**2)
export const validTickets=a=>Array.isArray(a)&&a.length<=6&&a.every(valid)

export function ticketTime(clock){
  const t=Math.floor(clock)
  return pad2(Math.floor(t%1440/60))+':'+pad2(t%60)
}

// Choose a vehicle the survivor has used. Never search a boot to print
// this reminder. Shared fleets have no private drive log, so only report
// an explicit roadside return in a room.
export function stationParking(g){
  let best
  for(const v of Object.values(g.vehicles||{})){
    const marked=g.roadReturn?.id===v.id
    if(!marked&&(v.tripTime==null||g.serverReplica||g.coopWorld||g.roadSeat))continue
    if(!v.parked||v.rolling||v.tow||v.id===g.driving||g.driverOf?.(v.id)||dist2(g.p,v.p)>180**2)continue
    if(marked)return v
    if(!best||v.tripTime>best.tripTime)best=v
  }
  return best
}

// The checkpoint still has the boarding position, even after a scenic
// ride. Store facts about a paid leg, never an authority to board again.
export function stampTicket(g,t,floor){
  if(g.serverReplica||!t.origin)return
  const row={at:g.clock-t.minutes,kind:t.kind,service:short(t.ref||t.via||t.kind),
    line:t.line,origin:t.origin,id:t.id,from:short(t.from),to:short(t.name),
    p:g.p.slice(),floor,minutes:t.minutes}
  const v=stationParking(g)
  if(v&&identity(v.id))row.park={id:v.id,p:v.p.slice(),plate:registration(v)}
  if(valid(row))g.tickets=[row,...(g.tickets||[]).slice(0,5)]
}

export function wayBack(g,t){
  return g.tickets?.find(r=>r.origin===t.id&&r.id===t.origin&&r.line===t.line&&r.kind===t.kind)
}

export function* ticketPlaces(g){
  for(const t of g.tickets||[]){
    const when='Day '+(1+Math.floor(t.at/1440))+' · '+ticketTime(t.at)
    const label=t.service+' · '+t.from
    const note=when+' · '+t.kind+' to '+t.to+' · '+t.minutes+' min'
    yield {p:t.p.slice(),name:t.from,label,origin:true,floor:t.floor,note,
      mode:dist2(g.p,t.p)<440**2?'walk':'transit'}
    if(!t.park)continue
    const {id,p,plate}=t.park,v=g.vehicles?.[id]
    if(g.driving===id||v&&(!v.parked||v.rolling||v.tow||g.driverOf?.(id)))continue
    // Use today's confirmed position. A missing vehicle has at most a
    // historical parking place. Never create a car from an old ticket.
    const parked=v?.p||p
    const place=(v?'Parked · ':'Last parked · ')+plate
    yield {p:parked.slice(),name:place,label:place+' · '+t.from,origin:true,floor:0,parked:v?.id,
      note:dist2(parked,p)>3**2?'Moved since '+when+' · '+t.from:note,
      mode:dist2(g.p,parked)<440**2?'walk':'transit'}
  }
}
