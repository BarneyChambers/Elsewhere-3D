import {advanceVitals} from '../metabolism.js'
import {feverLimit,sickLimit} from '../condition-guide.js'
import {nextDressing} from '../care.js'
import {firstExpiry,spoil} from '../food/freshness.js'
import {projection} from '../outlook/projection.js'
import {items} from '../items.js'
import {canTravel,travelNeeds} from '../transit.js'

// Check one selected destination. Use the same final partial step as the
// live transfer. This copy owns no storage, companions, traps or alarms.
export function journeyCheck(g,to){
  if(g.mode!=='survival'||g.dead||!(g.health>0)||!Number.isFinite(to.minutes)||to.minutes<=0)return
  const {state}=projection(g,'travel'),until=g.clock+to.minutes
  // The departure is sheltered. Check personal effects only.
  while(state.clock<until&&state.health>0){
    const before=state.clock
    advanceVitals(state,Math.min(3,until-before),'travel')
    if(state.clock<=before)break
  }
  const bag={...g.bag},dates={...g.perishable},loss=[]
  for(const id of Object.keys(dates)){
    const amount=spoil(bag,dates,id,state.clock)
    if(amount)loss.push({id,amount})
  }
  const cost=travelNeeds(g,to)
  return {state,cost,loss,options:packing(g,state,cost,loss)}
}

// Offer a real intermediate stop in this direction. Shorter legs share
// the same paid prefix. The boarding transaction still runs its own check.
export function earlierStop(g,trips,to,state){
  if(state.health>0&&!canTravel(g,to))return
  let result
  for(const t of trips){
    if(t.line!==to.line||t.direction!==to.direction||t.kind!==to.kind||t.stops>=to.stops||
      t.minutes>=to.minutes||g.clock+t.minutes>=state.clock||canTravel(g,t))continue
    if(!result||t.stops>result.stops)result=t
  }
  return result
}

// Prefer a ready portion that would expire on the trip. Do not offer raw,
// tainted or dehydrating food, or the last-resort medical capsule.
function packing(g,s,cost,loss){
  const options=[]
  function offer(id){
    if(id&&g.bag[id]&&!options.includes(id))options.push(id)
  }
  if(g.bleed>0)offer(nextDressing(g))
  if(g.infection&&s.infection>=feverLimit)offer(['salve','feverStrip','serum'].find(k=>g.bag[k]&&
    s.infection-items[k].infection<feverLimit))
  if(g.illness>sickLimit)offer(g.bag.travelDrops?'travelDrops':'tonic')
  const ready=Object.keys(g.bag).filter(id=>{
    const it=items[id]
    return g.bag[id]>0&&it?.group==='Provisions'&&!it.ingredient&&!it.risk&&id!=='spoiled'&&
      (it.water??0)>=0&&(it.food??0)>=0&&(firstExpiry(g.perishable[id])??Infinity)>g.clock
  })
  const expiring=id=>loss.some(r=>r.id===id)
  for(const k of ['water','food']){
    const need=cost[k]-g[k]
    if(g[k]>=100)continue
    const choices=ready.filter(id=>items[id][k]>0&&(need>-18||expiring(id)))
    // A sufficient portion before a partial one, then first expiry,
    // then the smallest portion that covers the reserve.
    const enough=id=>Number(items[id][k]>=need)
    const date=id=>firstExpiry(g.perishable[id])??Infinity
    choices.sort((a,b)=>enough(b)-enough(a)||date(a)-date(b)||
      (items[a][k]-items[b][k])*(enough(a)?1:-1))
    offer(choices[0])
  }
  return options
}
