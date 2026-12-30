import {beforeStation,stationBinding,saveStation} from './world-depth/id/client/station.js'
import {departureProblem} from './reunion.js'
import {setDownCompanion,together} from './company.js'
import {paidLeg} from './crew/passbook.js'
import {monorailSchedule} from './monorail.js'
import {followLift,publicLevel} from './itinerary.js'
import {stampTicket} from './passenger/stubs.js'
import {consumption} from './climate.js'
import {waterbusLine,waterbusSchedule} from './waterbus.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {metroLayout} from '../Elsewhere/src/metro.js'
import {coastalPlaces,coastBelt} from '../Elsewhere/src/coast.js'
import {transport,findSites} from '../Elsewhere/src/network.js'
import {railwayServices,servicePlatform} from '../Elsewhere/src/rail-platforms.js'
import {serviceTime} from '../Elsewhere/src/journey.js'
import {dist2,centerBox,length,clamp,heading,normal} from './geo.js'

const stationType=f=>f.tags.route==='ferry'?'Ferry':f.tags.railway==='monorail'?'Monorail':f.tags.railway==='subway'?'Metro':'Rail'
function trip(route,id,p,name,metres,stops=1,direction=''){
  const kind=stationType(route)
  const minutes=serviceTime(kind==='Ferry'?'ferry':route.tags.railway,metres,stops)/60
  return {kind,id,p,name,metres:Math.round(metres),stops,direction,minutes,
    line:route.id,ref:route.tags.ref||'',via:route.tags.name||kind}
}

// Use the complete ordered service, even when the sector contains only
// one fragment of track. Only advertise the directions served here.
function railServices(w,st,result,platform){
  let model
  if(st.id.includes('/metro/')){
    const serves=t=>t.metro&&st.id.startsWith(t.id+'/metro/')
    const t=[w.home,...coastalPlaces(w)].find(serves)||findSites(w,centerBox(st.p[0],45000),0).find(serves)
    if(!t)return
    model=metroLayout(w,t)
  }else if(st.id.endsWith('/halt'))model={network:coastBelt(w)}
  else if(st.id.endsWith('/station'))model={network:transport(w,centerBox(st.p[0],80),0)}
  else return
  for(const line of railwayServices(model)){
    const {stops}=line,from=stops.findIndex(s=>s.id===st.id)
    if(from<0)continue
    const route=model.network.find(r=>r.id===line.id)
    for(let i=0;i<stops.length;i++){
      if(i===from)continue
      const sign=Math.sign(i-from)
      if(platform&&!platform.calls.some(c=>c.line===line.id&&c.sign===sign))continue
      const {id,p,name,at}=stops[i]
      const direction=stops.at(sign<0?0:-1).name
      const ticket=trip(route,id,p,name,Math.abs(stops[from].at-at),Math.abs(i-from),direction)
      if(platform?.number)Object.assign(ticket,{platform:platform.number,sign})
      result.push(ticket)
    }
  }
}
function opposite(route,p){
  const first=route.p[0],last=route.p.at(-1)
  if(dist2(first,p)<.01)return last
  if(dist2(last,p)<.01)return first
}

const expiredTrip='This trip is no longer available. Reopen departures at the station.'
const departureKey=seed=>JSON.stringify([GENERATOR_ID,seed,'world',1])
const locationPair=p=>Array.isArray(p)&&p.length===2&&[0,1].every(i=>Number.isFinite(p[i])&&Math.abs(p[i])<=2**39)
const sameLanding=(a,b)=>locationPair(a)&&locationPair(b)&&a[0]===b[0]&&a[1]===b[1]

function currentPlan(w){
  const key=departureKey(w.seed)
  if(w.generatorId!==GENERATOR_ID||typeof w.seed!=='string'||!w.seed||
    Object.hasOwn(w,'worldPlan')&&(w.worldPlan?.version!==1||w.worldPlan.seed!==w.seed||w.worldPlan.key!==key))
    throw Error(expiredTrip)
  return key
}

export function departures(w,fixture,consumer='atlas'){
  if(!fixture.viewing&&!fixture.metro)beforeStation(w,fixture)
  const point={}
  const board=stationBoard(w,fixture,point,consumer)
  if(point.role)board.stationRole=point.role
  const planKey=board.trips.length?currentPlan(w):null
  // The civic area is often much larger than a station. Preserve the
  // printed departure name for a real return to an earlier stop, including
  // a same-town change and journeys that bypass the street map.
  for(const t of board.trips){
    // A passenger can edit a ticket without moving the surveyed stop used
    // by arrival and by the next departure board.
    t.p=t.p.slice()
    if(board.name)t.from=board.name
    if(board.id)t.origin=board.id
    // The fixture may be an entrance or a particular platform. Preserve
    // that actual departure point across a worker restart or interrupted load.
    t.boarding={schema:1,planKey,id:fixture.id,p:point.p.slice()}
    if(point.role?.role===fixture.id&&point.role.canonicalRole===board.id){
      // A worker message retains aliases within the board and drops freezes.
      // Give each passenger an independent claim before the transfer.
      const at=Object.freeze(point.role.at.slice())
      t.boarding.roleClaim=saveStation(Object.freeze({...point.role,at}))
    }
  }
  return board
}

function stationBoard(w,fixture,point,consumer){
  if(fixture.viewing)return {name:fixture.name,kind:fixture.service,trips:[]}
  if(fixture.metro){
    const town=fixture.town===w.home.id?w.home:findSites(w,centerBox(fixture.p,55000),2).find(t=>t.id===fixture.town)
    const diagram=town&&w.undergroundDiagram(town)
    const stop=diagram?.stations.find(s=>s.id===fixture.metro)
    if(!stop)return {trips:[],error:'Network map unavailable'}
    return {diagram,id:stop.id,name:stop.name,kind:'Metro',trips:[]}
  }
  const fs=w.query(centerBox(fixture.p,192),19)
  const entry=fs.find(f=>f.id===fixture.id)
  if(!entry)return {trips:[]}
  // A location hint selects a query box. Retain the surveyed entry itself,
  // never the approximate hint the caller used to find it.
  if(!locationPair(entry.p?.[0]))throw Error(expiredTrip)
  point.p=entry.p[0]
  const {id,legacy,receipt}=stationBinding(w,entry,fs,consumer,fixture.roleClaim)
  point.role=receipt
  const st=fs.find(f=>f.id===id)||(legacy?entry:null)
  if(!st)throw Error('missing_required_role')
  const t=st.tags,trips=[]
  if(st.isle?.role==='station'){
    const route=fs.find(f=>f.id===st.isle.route)
    if(!route)return {trips}
    const {stops,service:kind}=route.isle,from=stops.findIndex(s=>s.id===id)
    const {legs}=monorailSchedule({transit:route.isle})
    if(from>=0)for(const [i,to] of stops.entries()){
      if(i===from)continue
      const sign=Math.sign(i-from),direction=stops.at(sign<0?0:-1).name
      const first=legs.find(l=>l.from.id===id&&l.sign===sign),last=legs.find(l=>l.to.id===to.id&&l.sign===sign)
      trips.push({id:to.id,p:to.p,name:to.name,kind,line:route.id,ref:t.ref,stops:Math.abs(i-from),direction,
        minutes:Math.ceil((last.end-first.start)/60),metres:Math.round(Math.abs(to.at-stops[from].at)),
        via:route.tags.name,ride:true})
    }
    trips.sort((a,b)=>a.metres-b.metres||a.id.localeCompare(b.id))
    return {id,name:t.name,kind,ref:t.ref,trips}
  }
  if(st.polder?.kind==='stop'){
    const route=waterbusLine(w.lowlands()),{legs}=waterbusSchedule(route)
    const start=legs.findIndex(l=>l.from.id===id)
    let seconds=0,metres=0
    if(start>=0)for(let i=0;i<legs.length-1;i++){
      const leg=legs[(start+i)%legs.length],{to}=leg
      seconds+=leg.end-leg.start
      metres+=leg.metres
      trips.push({id:to.id,p:to.p,name:to.name,kind:'Waterbus',line:route.id,ref:t.ref,
        metres:Math.round(metres),minutes:Math.ceil(seconds/60),stops:i+1,via:route.tags.name})
    }
    return {id,name:t.name,kind:'Waterbus',ref:t.ref,trips}
  }
  if(t.station==='monorail'){
    const route=fs.find(f=>f.id===st.transit.route)
    const stops=route?.transit.stops||[],from=stops.findIndex(f=>f.id===id)
    if(from>=0)for(const [i,to] of stops.entries()){
      if(i===from)continue
      trips.push(trip(route,to.id,to.p,to.name,Math.abs(to.at-stops[from].at),Math.abs(i-from),stops.at(i<from?0:-1).name))
    }
    trips.sort((a,b)=>a.metres-b.metres||a.id.localeCompare(b.id))
    return {id,name:t.name,kind:'Monorail',ref:t.ref,trips}
  }
  const kind=t.amenity==='ferry_terminal'?'Ferry':t.station==='subway'?'Metro':'Rail'
  if(kind==='Ferry'){
    for(const route of fs){
      if(route.tags.route!=='ferry')continue
      const end=opposite(route,st.p[0])
      if(!end)continue
      const forward=end===route.p.at(-1)
      const to=route.id.slice(6).split('~')[forward?1:0]+'/waterfront/ferry'
      trips.push(trip(route,to,end,forward?route.tags.to:route.tags.from,length(route.p)))
    }
  }else if(!st.railStop?.blocked)railServices(w,st,trips,entry.railStop)
  trips.sort((a,b)=>a.metres-b.metres||a.id.localeCompare(b.id))
  const platform=entry.railStop?.number
  return {id,name:t.name||entry.tags.name||kind,kind,ref:t.ref||'',trips,
    ...(platform&&{platform,approach:entry.tags.wheelchair})}
}

// Prefer the actual street entrance or platform of the destination. Do this
// only for the chosen stop so opening the panel never generates a whole city.
export function arrival(w,ticket){
  const key=currentPlan(w)
  if(!locationPair(ticket?.p))throw Error(expiredTrip)
  if(!Object.hasOwn(ticket,'boarding')){
    // A raw island stop is also used to restore an existing platform.
    // It must be the exact surveyed stop of this world. A ticket or an
    // arbitrary destination point cannot use the platform-only path.
    if(ticket.kind!==undefined||ticket.origin!==undefined||ticket.line!==undefined||
       !Number.isFinite(ticket.at)||!Number.isFinite(ticket.y))throw Error(expiredTrip)
    const stop=w.query(centerBox(ticket.p,7),19).find(f=>f.id===ticket.id&&f.isle?.role==='station')
    if(!stop||!sameLanding(stop.p[0],ticket.p)||stop.isle.at!==ticket.at||stop.structure?.start!==ticket.y)
      throw Error(expiredTrip)
    return stop.p[0].slice()
  }
  const from=ticket.boarding
  if(from?.schema!==1||from.planKey!==key||typeof from.id!=='string'||!from.id||!locationPair(from.p))
    throw Error(expiredTrip)
  // IDs can recur at completely different positions in another seed.
  // Resolve the selected service again, including its direction and cost.
  // Never use a supplied destination as a fallback after a stale reply.
  const claimed=Object.hasOwn(from,'roleClaim')
  if(claimed&&from.roleClaim?.receipt?.role!==from.id)throw Error(expiredTrip)
  let board
  try{
    board=departures(w,{id:from.id,p:from.p,...(claimed&&{roleClaim:from.roleClaim})})
  }catch(error){
    // The boarding address belongs to the old trip. Preserve its recovery
    // instruction while retaining the structured station refusal for clients.
    if(!claimed||error?.code!=='binding_conflict'||error.field!=='station.entry')throw error
    throw Object.assign(Error(expiredTrip,{cause:error}),{code:error.code,field:error.field,view:error.view})
  }
  const fields=['origin','id','line','kind','platform','sign','ride','stops','metres','minutes',
    'name','from','ref','via','direction']
  const to=board.trips.find(t=>fields.every(k=>t[k]===ticket[k])&&
    sameLanding(t.boarding.p,from.p)&&sameLanding(t.p,ticket.p))
  if(!to)throw Error(expiredTrip)
  const features=w.query(centerBox(to.p,194),19)
  const target=features.find(f=>f.id===to.id)
  if(target?.railStop){
    const pad=servicePlatform(target.railStop.platforms,to.line,to.sign,true)
    if(!pad)throw Error('No public platform at '+to.name)
    return pad.p.slice()
  }
  const entrance=features.find(f=>f.stationId===to.id||f.id===to.id+'/platform')
  if(target?.transit?.entry)return target.transit.entry.slice()
  if(entrance||target)return (entrance||target).p[0].slice()
  // Other passenger networks can supply an explicit landing on the trip.
  return to.p.slice()
}

export const landingName=(n,fixture)=>fixture?.viewing?
  n===1?'Viewing deck · '+fixture.viewing+' m':'Plaza':
  n===1?'S1 platform':n===-1?'Underground arcade':'Street'
export function changeLevel(g,fixture,level){
  if(!fixture?.levels||g.driving||g.flight||g.pilot||g.helm||g.vault||g.air||g.seat||g.support)return false
  if(dist2(g.p,fixture.p)>3.5**2||Math.abs(g.y+1.29-fixture.y)>1.15)return false
  const to=fixture.levels.find(l=>l.level===level)
  if(!to||to.level===fixture.level||!g.space.get(to.p))return false
  let p=to.p.slice(),y=g.space.ground(p,to.y)
  if(level===0&&g.space.solid(p,y,.34)){
    const spot=g.space.safeSpot(p,.36,true,1.44)
    if(!spot)return false
    p=spot;y=g.space.height(p)
  }
  if(Math.abs(y-to.y)>.55||g.space.solid(p,y,.33))return false
  const a=g.partner
  const pair=!g.serverReplica&&together(g,4.5)&&!a.ride&&!a.board&&!departureProblem(g)
  const direction=fixture.axis
  g.p=p;g.y=y;g.speed=g.vertical=0;g.velocity=[0,0];g.pitch=.08
  const face=level===-1&&fixture.code==='D'?normal(direction).map(x=>x*fixture.side):
    fixture.code==='C'?direction.map(x=>-x):direction
  g.camYaw=g.yaw=heading(face)
  g.room=g.prompt=g.aim=null
  if(pair)setDownCompanion(g,a)
  followLift(g,fixture,level)
  g.message(landingName(level,fixture)+' · Lift '+fixture.code,2.5)
  return true
}

export function travelNeeds(g,to){
  const rate=g.rules?.needs??1
  return {food:to.minutes*(consumption.food*rate),water:to.minutes*(consumption.water*rate)}
}
// A rejected selection must not advance time or debit supplies. Some local
// cost projections have no station ticket and never go through a worker.
function staleSelection(g,to){
  return to&&Object.hasOwn(to,'boarding')&&(to.boarding?.schema!==1||
    typeof g.seed==='string'&&to.boarding.planKey!==departureKey(g.seed))
}

export function canTravel(g,to){
  if(staleSelection(g,to))return expiredTrip
  if(g.dead||g.health<=0)return 'You cannot travel.'
  if(g.mode==='horde')return 'Clear the horde on foot to finish this round.'
  if(!g.trainTrip){
    const problem=departureProblem(g)
    if(problem)return problem
  }
  if(g.mode==='explore')return ''
  if(g.bleed>0)return 'Dress your wounds before departing.'
  if(g.enemies.some(z=>z.hp>0&&dist2(g.p,z.p)<12**2))return 'Lose the infected near the station before boarding.'
  const cost=travelNeeds(g,to)
  if(g.food<cost.food||g.water<cost.water)return 'Eat and drink before this journey.'
  return ''
}

export function finishTrip(g,to,landing=to,boardingLevel){
  if(staleSelection(g,to)||!g.advance(to.minutes,'travel'))return false
  g.stamina=clamp(g.stamina+to.minutes*1.4,0,g.staminaLimit)
  g.stats.transit=(g.stats.transit||0)+to.metres
  g.stats.journeys=(g.stats.journeys||0)+1
  stampTicket(g,to,boardingLevel??publicLevel(g))
  paidLeg(g,to,landing)
  g.log(to.kind+' to '+to.name+' · '+to.minutes+' min')
  g.message('Arrived · '+to.name,4)
  return true
}
