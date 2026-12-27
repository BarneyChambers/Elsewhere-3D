import {dist2} from '../geo.js'
import {hasRegrown} from '../fieldwork.js'
import {gatheringFor} from './gathering.js'
import {homeSafe,safePistols} from './home-safe.js'
import {infectedMelee} from '../professions.js'
import {issue,implementUse,implementsByUse} from './equipment.js'
import {militaryCases,militaryLine} from './military.js'

// The index is inverted from the supply lists. One entry can have several
// sources. Text describes a route to try, never a promise about a seeded draw.
const sources={
  sporting:'Sporting arms racks in gun shops',police:'Police equipment lockers',
  response:'Underground response cases and reserve armouries',
  service:'Emergency reserves and sealed armoury cases',
  precision:'Sealed armoury cases and reserve armouries',
  support:'Sealed armoury cases and reserve armouries',
  ordnance:'Sealed armoury cases and reserve armouries',
  demolition:'Reserve armouries at 24 m or deeper',
  heavy:'Reserve armouries at 32 m or deeper',deep:'Reserve armouries at 32 m or deeper',
  bottom:'Bottom-level reserve armouries at 40 m',
  household:'Trunks and bags by home entrances',
  kitchen:'Restaurant kitchens and bakeries',butcher:'Butcher shops',
  dispensary:'Medical shelves and laboratory benches',salon:'Salons and barbers',
  packing:'Dispatch bays and freight deliveries',repair:'Workbenches and hardware shops',
  auto:'Garages and auto shops',cycles:'Bicycle workshops',garden:'Florists and garden shops',
  farm:'Farm stores and barns',sport:'Sports pavilions',pub:'Pubs and bars',
  rescue:'Fire stations',patrol:'Police lockers and underground checkpoints',
  climbing:'Climbing centres and mountain refuges',hunting:'Sporting arms racks in gun shops',evidence:'Police equipment lockers',
  field:'Sealed underground armoury cases'
}
const hints=new Map()
function hint(id,name){
  if(!hints.has(id))hints.set(id,new Set())
  hints.get(id).add(name)
}
for(const table of [issue,implementsByUse])for(const [group,ids] of Object.entries(table)){
  if(!sources[group])throw Error('Missing equipment source for '+group)
  for(const id of ids)hint(id,sources[group])
}
for(const id of infectedMelee)hint(id,'Fallen infected')
for(const id of [...safePistols,'ammo'])hint(id,'Gun safes inside some homes')
const commandArms=[...militaryCases.command.draws[0],'ammo']
for(const id of militaryCases.arms.ids)hint(id,'Military armouries on the surface')
for(const id of commandArms)hint(id,'Military command reserves on the surface')
hint('fw172','Military hangars at Command, Airlift and Motor Pool')
hint('fw174','Military armouries at the Airlift hangar and Field Hospital helipad')
hint('warden','Marked relay supplies')
hint('sword','Underground expedition chests')
hint('grenade','Sealed armoury cases and military supply reserves')
hint('ammo','Police lockers, sporting arms racks and underground reserves')
export const equipmentHint=id=>[...hints.get(id)??[]].join(' · ')

// Only public kinds of fittings are consulted. Do not call peekLoot, inspect
// an unopened manifest, or spend a search to create a map suggestion.
const publicIssue={
  sporting:[...issue.sporting,...implementsByUse.hunting,'ammo'],
  police:[...issue.police,...implementsByUse.patrol,...implementsByUse.evidence,'ammo'],
  rescue:implementsByUse.rescue
}
export function surfaceEquipment(f){
  if(f.metro||f.pickup||f.stall||f.storage||f.post)return
  if(f.military){
    const line=militaryLine(f)
    if(f.military==='arms')return line?.ids
    if(line===militaryCases.command)return commandArms
    return
  }
  if(f.fitting==='shelf'&&Object.hasOwn(publicIssue,f.issue))return publicIssue[f.issue]
  return implementsByUse[implementUse(f)]
}

export function nearbySources(g,identify,visit){
  const spots=new Map(),doors=new Map()
  const mark=(id,key,p,name)=>{
    const distance=dist2(g.p,p),was=spots.get(id)
    if(was&&(was.distance<distance||was.distance===distance&&was.key<=key))return
    spots.set(id,{key,p,name,distance})
  }
  const fittings=g.space.nearby(g.p,'containers',480)
  for(const f of fittings){
    // The guide can name the source without disclosing the contents of
    // a private address. Visit the house to discover the safe.
    if(homeSafe(f))continue
    const seen=Object.hasOwn(g.cache,f.id)
    if(seen&&(!g.harvest?.regrowth||!hasRegrown(g,f)))continue
    const ids=identify(f,seen)
    if(!ids?.length)continue
    if(f.room&&!doors.has(f.room)){
      const room=g.space.room(f.p)
      if(room?.id===f.room)doors.set(f.room,room)
    }
    const room=doors.get(f.room),p=room?.door??f.p,name=room?.name||gatheringFor(f)?.name||f.name
    visit?.({key:f.id,door:room?.id??f.id,p,name,distance:dist2(g.p,p),visible:!!f.pickup},ids,f,seen)
    for(const id of ids)mark(id,f.id,p,name)
  }
  return spots
}
export function equipmentLeads(g){
  const spots=nearbySources(g,surfaceEquipment)
  const m=g.mission
  if(m?.shipment&&m.cache&&m.cachePos&&!m.claimed&&!Object.hasOwn(g.cache,m.cache)){
    const distance=dist2(g.p,m.cachePos)
    for(const id of ['warden','ammo'])if(distance<(spots.get(id)?.distance??Infinity))
      spots.set(id,{key:m.cache,p:m.cachePos,name:m.cacheName||'Relay supplies',distance})
  }
  return spots
}
