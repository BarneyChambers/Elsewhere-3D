import {dist2} from '../geo.js'
import {range,series} from '../range.js'
import {bikeType,cycles} from '../cycles/catalogue.js'
import {bodies,bodyIndex,factoryOrder,streetPool,compatibleSeries} from '../coach/catalogue.js'
import {companies} from '../companies.js'
import {cargoFor,manifest} from '../delivery.js'
import {carName} from '../motor-record.js'
import {withinBootSpeed} from '../chassis.js'
import {bodyLoads,cycleLoads,vehicleStock,transportFor} from './transport.js'
import {tableItems} from './drop-table.js'

export const plain=value=>value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f'’]/g,'').replace(/[^a-z0-9]+/g,' ').trim()

// One production name can have several bodies. List all its possible
// assortments, but never infer the load of a parked van from its badge.
let catalogue
function models(){
  if(catalogue)return catalogue
  catalogue=new Map()
  const add=(name,line,extra=[])=>{
    const key=plain(name)
    const entry=catalogue.get(key)??{name,label:vehicleStock[line].kind==='car'?'Vehicle boots':'Bikes',ids:new Set()}
    for(const id of [...tableItems(vehicleStock[line]),...extra])entry.ids.add(id)
    catalogue.set(key,entry)
  }
  for(const t of cycles)add(t.name,cycleLoads[t.key])
  for(const t of bodies){
    add(t.name,bodyLoads[t.key])
    for(const row of compatibleSeries(t))add(row.name,bodyLoads[t.key])
  }
  for(const row of range){
    const owner=cargoFor({vehicle:true,kind:'car',model:row.number})?.personal
    for(const key of new Set(streetPool(row).split(' ')))add(row.name,bodyLoads[key],owner)
  }
  return catalogue
}

// Keep the hundreds of model names out of the standard source lists.
// A search for a particular model promotes its name on the detail card.
let previous
export function roadMatches(query=''){
  const text=plain(query)
  if(previous?.text===text)return previous
  const matches=new Map(),modelsByName=models()
  const exact=modelsByName.has(text)
  if(text.length>=3||exact){
    for(const [term,entry] of modelsByName){
      if(exact?text!==term:!term.includes(text))continue
      for(const id of entry.ids){
        if(!matches.has(id))matches.set(id,[])
        matches.get(id).push(entry)
      }
    }
  }
  previous={matches,text,exact}
  return previous
}

function parked(g,identify){
  const offers=[]
  for(const v of Object.values(g.vehicles??{})){
    if(!v?.p||!v.id||v.wreck||v.traffic||v.rolling||v.fall||!withinBootSpeed(v))continue
    const distance=dist2(g.p,v.p)
    if(!(distance<=480**2)||!g.space?.get?.(v.p))continue
    if(v.id===g.driving||v.id===g.passenger||v.id===g.board?.id||g.driverOf?.(v.id))continue
    const f=manifest(v),line=transportFor(f)
    // Physics may have sealed the initial cargo for its weight. Never
    // read that bag, inspect a deposit, or resolve the seeded contents.
    if(!line||!v.sealed&&Object.hasOwn(g.cache,f.id)||v.basket&&Object.hasOwn(g.cache,v.basket))continue
    const bike=bikeType(v),badge=bike?.name??series(v).name
    const body=bike??bodyIndex.get(factoryOrder(v).key)
    const company=companies[f.operator]
    const title=carName(v)
    const name=[...new Set([title,body.name,company?.name].filter(Boolean))].join(' · ')
    const tags=[badge,body.name,company?.name,vehicleStock[line].name].filter(Boolean).map(plain)
    const target={key:f.id,p:v.p.slice(),distance,name,vehicle:bike?'luggage':'boot'}
    offers.push({target,tags,ids:identify(f),f})
  }
  return offers.sort((a,b)=>a.target.distance-b.target.distance||a.target.key.localeCompare(b.target.key))
}

export function roadFinder(g,fixed,identify,visit){
  const offers=parked(g,identify)
  if(visit)for(const {target,ids,f} of offers)visit(target,ids,f)
  const near=new Map(fixed)
  for(const {target,ids} of offers)for(const id of ids){
    const old=near.get(id)
    if(!old||old.distance>target.distance||old.distance===target.distance&&old.key>target.key)near.set(id,target)
  }
  return query=>{
    const {text,exact,matches}=roadMatches(query)
    if(!exact&&text.length<3)return near
    const result=new Map(near),chosen=new Set()
    // Nearby sources for a particular model should not mark a different
    // vehicle (or a kitchen) just because it can also carry water.
    if(exact)for(const id of matches.keys())result.delete(id)
    for(const {target,tags,ids} of offers){
      if(!tags.some(tag=>exact?tag===text:tag.includes(text)))continue
      for(const id of ids)if(!chosen.has(id)){
        result.set(id,target)
        chosen.add(id)
      }
    }
    return result
  }
}
