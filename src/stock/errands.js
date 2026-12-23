import {dist} from '../geo.js'
import {nightWatch,watchSeconds} from '../night-watch.js'
import {salvage} from '../salvage.js'
import {shoppingPlan} from '../shopping.js'
import {parcelLeads} from './parcels.js'
import {supplyFinder} from './sources.js'

// Rank places to try, never the contents of a particular roll. A door can
// have several fittings. A long list of possibilities in one drawer is
// weaker evidence than a dedicated shelf or several independent sources.
const spares=.55
const compare=(a,b)=>b.score-a.score||a.distance-b.distance||
  (a.key<b.key?-1:a.key>b.key?1:0)

export function preferNear(g){
  const watch=nightWatch(g)
  return !!watch&&(watch.night||watchSeconds(g,watch)<=60)
}

export function stopPlanner(plan,parcels=new Map()){
  const needs=new Set(),alternatives=new Map(),sites=new Map(),booked=new Map()
  for(const {id,left} of plan.need.values())if(left)needs.add(id)
  // Do not recommend breaking up something else on the player's list.
  for(const [id,,,,parts] of salvage){
    if(plan.need.has(id))continue
    const keys=Object.keys(parts).filter(k=>needs.has(k))
    if(keys.length)alternatives.set(id,keys)
  }
  for(const [id,target] of parcels)if(needs.has(id))booked.set(target.key,target)
  function offer(target,id,strength,from,parcel=false){
    const key=target.door??target.key
    if(!sites.has(key))sites.set(key,{...target,key,goods:new Map()})
    const goods=sites.get(key).goods
    const row=goods.get(id)??{id,strength:0,from}
    if(!from||row.from&&from<row.from)row.from=from
    row.strength=parcel?1:row.strength+strength
    if(parcel)row.parcel=true
    goods.set(id,row)
  }
  function visit(target,ids){
    if(!needs.size)return
    if(booked.has(target.key))booked.set(target.key,target)
    const listed=new Set(ids)
    const weight=target.visible?1:1/Math.max(2,listed.size)
    let alternativesHere
    for(const id of listed){
      if(needs.has(id))offer(target,id,weight)
      for(const key of alternatives.get(id)??[]){
        if(listed.has(key))continue
        alternativesHere??=new Map()
        if(!alternativesHere.has(key))alternativesHere.set(key,id)
      }
    }
    if(alternativesHere)for(const [key,from] of alternativesHere)offer(target,key,weight*spares,from)
  }
  function stops(near=false){
    for(const [id,parcel] of parcels)if(needs.has(id)){
      offer(booked.get(parcel.key),id,1,undefined,true)
    }
    const choices=[],remaining=new Set(needs)
    for(let i=0;i<3&&remaining.size;i++){
      let best
      for(const site of sites.values()){
        const matches=[]
        let score=0
        for(const row of site.goods.values()){
          if(!remaining.has(row.id))continue
          score+=row.parcel?2:Math.min(1,row.strength)
          matches.push(row)
        }
        if(!score)continue
        // At each leg favour the next door from the previous stop. The
        // short walk option penalizes long detours more heavily.
        const last=choices.at(-1)
        const metres=last?dist(site.p,last.p):Math.sqrt(site.distance)
        score/=near?(1+metres/16)**2.5:1+metres/64
        const candidate={key:site.key,name:site.name,distance:site.distance,p:site.p.slice(),vehicle:site.vehicle,score,matches}
        if(!best||compare(candidate,best)<0)best=candidate
      }
      if(!best)break
      choices.push(best)
      for(const {id} of best.matches)remaining.delete(id)
    }
    return choices
  }
  return {visit,stops}
}

export function shoppingStops(g,near=false){
  const plan=shoppingPlan(g)
  if(!plan.missing)return []
  const planner=stopPlanner(plan,parcelLeads(g))
  supplyFinder(g,planner.visit)
  return planner.stops(near)
}

// Someone can search a room or move a vehicle while the list is open.
// Check the address and all the listed leads before changing the map.
export function pinStop(g,shown,near){
  if(!shown)return false
  const stop=shoppingStops(g,near).find(s=>s.key===shown.key)
  if(!stop||stop.p.some((v,i)=>v!==shown.p[i]))return false
  if(!shown.matches.every(m=>stop.matches.some(s=>s.id===m.id&&s.from===m.from&&s.parcel===m.parcel)))return false
  g.marker=stop.p.slice()
  g.route=g.directions=null
  return true
}
