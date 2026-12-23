import {dist} from '../geo.js'
import {nightWatch,watchSeconds} from '../night-watch.js'
import {salvage} from '../salvage.js'
import {shoppingPlan} from '../shopping.js'
import {parcelLeads} from './parcels.js'
import {combineChances} from './search-chances.js'
import {stopOdds} from './stop-odds.js'
import {supplyFinder} from './sources.js'

// Rank places to try, never the contents of a particular roll. A door can
// have several fittings, each with its own assortment. Give partial
// credit when the whole list quantity is unlikely in one visit.
const spares=.55
const compare=(a,b)=>b.score-a.score||a.distance-b.distance||
  (a.key<b.key?-1:a.key>b.key?1:0)

export function preferNear(g){
  const watch=nightWatch(g)
  return !!watch&&(watch.night||watchSeconds(g,watch)<=60)
}

function strength(row,need){
  if(need===1)return 1-row[0]
  let progress=0,complete=0
  for(let n=1;n<row.length;n++){
    progress+=row[n]*Math.min(1,n/need)
    if(n>=need)complete+=row[n]
  }
  return .4*(1-row[0])+.4*progress+.2*complete
}

export function stopPlanner(plan,parcels=new Map(),skill=0){
  const chances=stopOdds(skill)
  const needs=new Set(),alternatives=new Map(),sites=new Map(),booked=new Map()
  for(const {id,left} of plan.need.values())if(left)needs.add(id)
  // Do not recommend breaking up something else on the player's list.
  for(const [id,,,,parts] of salvage){
    if(plan.need.has(id))continue
    const keys=Object.entries(parts).filter(([k])=>needs.has(k))
    if(keys.length)alternatives.set(id,keys)
  }
  for(const [id,target] of parcels)if(needs.has(id))booked.set(target.key,target)
  function offer(target,id,units,from,clue,parcel=false){
    const key=target.door??target.key
    if(!sites.has(key))sites.set(key,{...target,key,goods:new Map()})
    const goods=sites.get(key).goods,need=plan.need.get(id).left
    const row=goods.get(id)??{id,best:0,units:[1],from}
    const weight=strength(units,need)
    if(parcel||(!from&&row.from)||(Boolean(from)===Boolean(row.from)&&weight>row.best)){
      row.from=from
      row.clue=clue
      row.best=weight
    }
    row.units=parcel?[0,1]:combineChances(row.units,units)
    row.strength=parcel?1:strength(row.units,need)
    if(parcel)row.parcel=true
    goods.set(id,row)
  }
  function visit(target,ids,f,regrown=false){
    if(!needs.size)return
    if(booked.has(target.key))booked.set(target.key,target)
    const listed=new Set(ids)
    let model
    const odds=id=>{
      if(target.visible)return [0,1]
      if(f){
        model??=chances(f,regrown)
        const row=model(id)
        if(row[0]<1)return row
      }
      // Keep leads from special objectives and older unlabelled sources.
      const weight=1/Math.max(2,listed.size)
      return [1-weight,weight]
    }
    const clue=f?.room&&f.name!==target.name&&!target.visible?f.issueName||f.name:undefined
    let alternativesHere
    for(const id of listed){
      if(needs.has(id))offer(target,id,odds(id),undefined,clue)
      for(const [key,count] of alternatives.get(id)??[]){
        if(listed.has(key))continue
        alternativesHere??=new Map()
        const input=odds(id),units=Array((input.length-1)*count+1).fill(0)
        units[0]=1-(1-input[0])*spares
        for(let i=1;i<input.length;i++)units[i*count]=input[i]*spares
        const score=strength(units,plan.need.get(key).left)
        const current=alternativesHere.get(key)
        if(!current||current.score<score)alternativesHere.set(key,{from:id,units,score})
      }
    }
    if(alternativesHere)for(const [key,{from,units}] of alternativesHere)offer(target,key,units,from,clue)
  }
  function stops(near=false){
    for(const [id,parcel] of parcels)if(needs.has(id)){
      offer(booked.get(parcel.key),id,[0,1],undefined,undefined,true)
    }
    const choices=[],remaining=new Set(needs)
    const match=({id,from,clue,parcel,strength})=>({id,from,clue,parcel,strength})
    // A long-shot extra at the first stop should not hide a reliable
    // source for that item later in the same walk.
    const bestChance=new Map()
    for(const {goods,distance} of sites.values())for(const row of goods.values()){
      if(near&&distance>64**2)continue
      bestChance.set(row.id,Math.max(bestChance.get(row.id)||0,row.strength))
    }
    for(let i=0;i<3&&remaining.size;i++){
      let best
      for(const site of sites.values()){
        const matches=[]
        let score=0
        for(const row of site.goods.values()){
          if(!remaining.has(row.id))continue
          if(row.strength<(bestChance.get(row.id)||0)*(near?.5:.6))continue
          score+=row.parcel?2:Math.min(1,row.strength)
          matches.push(match(row))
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
    // If all three stops are taken, retain useful secondary leads at
    // those doors even when the strongest shop fell outside this trip.
    for(const id of remaining){
      let place,entry
      for(const stop of choices){
        const row=sites.get(stop.key).goods.get(id)
        if(row&&(!entry||entry.strength<row.strength)){
          place=stop
          entry=row
        }
      }
      if(place)place.matches.push(match(entry))
    }
    return choices
  }
  return {visit,stops}
}

export function shoppingStops(g,near=false){
  const plan=shoppingPlan(g)
  if(!plan.missing)return []
  const planner=stopPlanner(plan,parcelLeads(g),g.skill?.('forage')??0)
  supplyFinder(g,planner.visit)
  return planner.stops(near)
}

// Someone can search a room or move a vehicle while the list is open.
// Check the address and all the listed leads before changing the map.
export function pinStop(g,shown,near){
  if(!shown)return false
  const stop=shoppingStops(g,near).find(s=>s.key===shown.key)
  if(!stop||stop.p.some((v,i)=>v!==shown.p[i]))return false
  if(!shown.matches.every(m=>stop.matches.some(s=>s.id===m.id&&s.from===m.from&&s.parcel===m.parcel&&s.clue===m.clue)))return false
  g.marker=stop.p.slice()
  g.route=g.directions=null
  return true
}
