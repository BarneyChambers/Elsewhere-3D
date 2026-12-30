import {districtPlaces} from './world-depth/id/client/district-walk.js'
import {householdMap} from './world-depth/arc/client/places.js'
import {pendingDeposit,soloDeposits} from './world-depth/cash/client/deposit.js'
import {airframes} from './airframes.js'
import {boatMarker,locateBoats} from './boats/locations.js'
import {dockMapLabel} from './boats/dock-prompt.js'
import {isLamp} from './camp-light.js'
import {dist2} from './geo.js'
import {stations} from './military-plan.js'
import {carName,drivenCars,registration} from './motor-record.js'
import {roadTarget} from './road-recovery.js'
import {groundName,looseId} from './stock/loose.js'
import {parcelContents} from './stock/parcels.js'
import {relativePlace} from './map-bearing.js'
import {stairLabel} from './crew/meet-guide.js'
import {returnTrips} from './map-return.js'
import {ticketPlaces} from './passenger/stubs.js'

export const placeGroups={
  nearby:{name:'Nearby and saved places',hint:'Move the map to see other places.'},
  trips:{name:'Return trips',hint:'Board a service to save a stop, or set a waypoint for this session.'},
  camp:{name:'Home and crew',hint:'Use a compass on foot to save home, or mark a camp in Field notes.'},
  vehicles:{name:'Vehicles',hint:'Look for parked vehicles on this map or in your Motor book.'},
  supplies:{name:'Supply returns',hint:'Drop supplies, place a storage crate or find a letter with a parcel address.'},
  military:{name:'Military areas',hint:'No confirmed posts nearby. Try World atlas → Places → Nearby → Military areas. Search up to 80 km.'},
  districts:{name:'Visited districts',hint:'On foot in Explore, check your position to remember a district.'},
  journal:{name:'Notes and photos',hint:'Use Field notes to save a place, or keep a photo in your album.'}
}

const valid=p=>Number.isFinite(p?.[0])&&Number.isFinite(p?.[1])
const homeName=home=>home?.where?'Home · '+home.where:'Home'

function homePlaces(g,add){
  add(homeName(g.homePin),g.homePin?.p)
  // The public doorway is [x, height, z]. Keep the personal pin
  // separate and leave the player free to choose whether to travel there.
  const destination=householdMap(g)?.destination,at=destination?.at
  if(!at)return
  // Distant known doors can be off the loaded map. Once this block streams
  // in, a missing, moved or converted entrance cannot stand in for the home.
  const p=[at[0],at[2]],sector=g.space?.get?.(p)
  if(sector&&!sector.doors?.some(d=>d.id===destination.siteId&&d.kind==='home'&&!d.store&&
    d.p[0]===p[0]&&d.p[1]===p[1]&&d.y===at[1]))return
  add('Household home',p)
}

function parkedCar(g,v,add,prefix=''){
  if(!v?.id||v.id===g.driving||!v.parked||v.tow||v.rolling||g.driverOf?.(v.id))return
  const name=prefix+carName(v)+' · '+registration(v)
  const walk=!g.driving&&dist2(v.p,g.p)<=180**2
  add(name,v.p,walk?{name,p:v.p.slice(),parked:v.id,mode:'walk',floor:0}:undefined)
}

// Resolve links against the current, already visible world. A missing
// vehicle or unloaded stop has no replacement at the household doorway.
function householdPlaces(g,links,add){
  if(g.vehicles){
    const car=drivenCars(g).find(v=>v.id===links.vehicle)
    parkedCar(g,car,add,'Household vehicle · ')
  }
  // One lift ID covers several floors. Only mark its pavement entrance.
  for(const sector of g.space?.sectors?.values()||[]){
    const stop=sector.fixtures?.find(f=>f.type==='transit'&&f.id===links.freeRoam&&
      f.level===0&&valid(f.p)&&g.space.get(f.p)===sector)
    if(stop){
      add('Free-roam return · '+stop.name,stop.p)
      break
    }
  }
}

function campPlaces(g,add){
  homePlaces(g,add)
  const links=householdMap(g)
  if(links)householdPlaces(g,links,add)
  for(const [i,site] of (g.postRun?.posts||[]).entries()){
    const job=links&&(g.serverReplica||g.householdDispatch)&&links.jobBoard==='post/'+site.no
    add((job?'Household jobs · ':'')+(i?'Relief post':'Home post')+' · '+site.name,site.p)
  }
  const a=g.partner
  if(a&&!a.ride){
    const crew=links&&a.joined&&a.id===links.companion&&links.available.includes(a.id)
    add((crew?'Household companion · ':'')+a.name+(a.health===0?' · Needs help':''),a.p)
  }
  if(g.peer&&!g.peer.dead)add(g.peer.name||'Teammate',g.peer.p)
  // An unrecruited survivor's pack address is still a story reveal.
  if(a?.joined){
    if(a.home)add((a.settled?'Recovered pack':'Lost pack')+' · '+a.home.name,a.home.p)
    for(const s of a.round?.sites||[])add('Last round · '+s.name,s.p)
    add('Radio call',a.round?.call?.p)
    const f=a.firstLight
    if(f?.job)add('First light · '+f.job.name,f.job.p)
    for(const s of f?.stops||[])add('First light · '+s.name,s.p)
  }
  for(const site of g.shelter||[]){
    const state=site.stage===3?' · Burned out':site.stage?' · On fire':''
    add('Shelter · '+site.name+state,site.p)
  }
  for(const note of g.fieldNotes||[])if(note.kind==='Camp')add(note.text,note.p)
  for(const b of g.structures||[])if(isLamp(b.type)||['bedroll','fire','stash','collector'].includes(b.type))
    add(b.name,b.p)
}

function vehiclePlaces(g,labels,add){
  const rescue=roadTarget(g)
  if(rescue&&rescue.id!==g.driving)add('Roadside return'+(rescue.v?' · '+registration(rescue.v):''),rescue.p)
  // Distant machines must already be in the survivor's Motor book. Use
  // the live position, never the generated parking stand or a boot cache.
  if(g.vehicles)for(const v of drivenCars(g))if(v.id!==rescue?.id)parkedCar(g,v,add)
  for(const b of locateBoats(g))add((dockMapLabel(g,b)??b.plan.name)+
    (b.boarding&&!g.swimming&&!g.helm?' · Dry landing':''),boatMarker(g,b))
  for(const v of g.planes?.values()||[]){
    if(!v.modified||v===g.pilot||v.airborne||Math.abs(v.v)>.78||g.driverOf?.(v.id))continue
    add(airframes[v.type]?.name,v.p)
  }
  for(const label of labels)if(label.vehicle)add(label.text,label.p)
}

function supplyPlaces(g,add){
  for(const note of g.finds||[])if(!note.found&&parcelContents(note))
    add('Parcel · '+note.target.name,note.target.p)
  for(const b of g.structures||[])if(b.type==='stash')add(b.name||'Storage crate',b.p)
  // A room can publish another player's drop before its owner or bag
  // arrives. Keep this list personal and never generate or settle loot.
  if(!g.cache||g.coopWorld||g.serverReplica)return
  for(const f of g.drops||[])if(looseId(g,f))add(groundName(g,f),f.p)
}

function militaryPlaces(g,add,commands){
  // A clipped atlas perimeter alone cannot prove that a station was
  // built. Streets, water or buildings can veto a planned hardstand.
  for(const site of commands||[]){
    const local=g.space?.get?.(site.p)
    if(local&&(local.garrison?.kind!=='command'||local.garrison.id!==site.id))continue
    add('00 · COMMAND · '+site.name,site.p)
  }
  for(const {origin,garrison} of g.space?.sectors?.values()||[]){
    if(!garrison||!Object.hasOwn(stations,garrison.kind))continue
    const [code,name]=stations[garrison.kind]
    add(code+' · '+name,origin)
  }
}

export function mapPlaces(g,center,objective,labels,pinName,group='nearby',commands){
  const seen=new Set(),places=[]
  function add(name,p,trip){
    if(!name||!valid(p))return
    // Keep separate records at a shared doorway, including an earlier
    // ride's destination that is also the next walk's starting point.
    const alias=group==='vehicles'?'':trip?.parked?'/ride/'+trip.parked:trip?.note?'/ticket/'+trip.floor:
      trip?(trip.origin?'from':'to')+trip.floor+(trip.upperRoad?'/U1':''):['journal','camp','supplies'].includes(group)?'/'+name:''
    const key=p[0].toFixed(2)+','+p[1].toFixed(2)+alias
    if(seen.has(key))return
    seen.add(key)
    const location=(!trip&&group==='nearby'&&stairLabel(g,p))||
      relativePlace(g.p,p)+(trip?.upperRoad?' · U1 upper road':trip?.floor?' · Level '+(trip.floor>0?'+':'')+trip.floor:'')
    places.push({name,key,p:[p[0],p[1]],location,...(trip&&{trip})})
  }
  if(group==='trips'){
    for(const trip of ticketPlaces(g))add(trip.label,trip.p,trip)
    for(const trip of returnTrips(g))add(trip.label,trip.p,trip)
    return places
  }
  if(group==='districts'){
    for(const visit of districtPlaces(g))add(visit.name,visit.p)
  }else if(group==='camp')campPlaces(g,add)
  else if(group==='vehicles')vehiclePlaces(g,labels,add)
  else if(group==='supplies')supplyPlaces(g,add)
  else if(group==='military')militaryPlaces(g,add,commands)
  else if(group==='journal'){
    for(const note of g.fieldNotes||[])add(note.kind+' · '+note.text,note.p)
    for(const print of g.prints||[])add('Photo · '+(print.frame?.title||print.where)+' · Day '+print.day,print.p)
  }else{
    add(objective.title||'Objective',objective.p)
    add(pinName||'Current waypoint',g.marker)
    if(g.partner&&!g.partner.ride)add(g.partner.name,g.partner.p)
    homePlaces(g,add)
    if(soloDeposits(g)&&g.space?.depositMachines?.size){
      const branches=[...g.space.depositMachines].sort((a,b)=>a.site.serial-b.site.serial)
      for(const item of branches){
        const {site,stand}=item
        const held=g.depositAccount?.reservation?.sink===item.id&&pendingDeposit(g,site)
        const status=held?' · '+held.amount+' coins on hold':''
        add('Deposit terminal · '+site.branch+' (#'+site.serial+')'+status,stand)
      }
    }
    for(const note of g.fieldNotes||[])add(note.text,note.p)
    // Keep the walking-scale list short in a dense city. Categories above
    // can find a known stop even if it has fallen out of this window.
    const near=labels.filter(l=>valid(l.p)).map(l=>({...l,d:dist2(center,l.p)}))
    near.sort((a,b)=>a.d-b.d||b.priority-a.priority)
    const limit=places.length+32
    for(const l of near){
      if(places.length>=limit)break
      add(l.text,l.p)
    }
    return places
  }
  return places.sort((a,b)=>dist2(g.p,a.p)-dist2(g.p,b.p)||a.key.localeCompare(b.key))
}
