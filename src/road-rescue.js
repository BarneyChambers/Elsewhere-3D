import {dist2} from './geo.js'
import {recoveryNeeds} from './road-needs.js'
import {packingAfter} from './packing.js'
import {canMarkRoadCar,markRoadCar,roadJob,roadTarget,stopped} from './road-recovery.js'
import {followRoad,onFoot,roadTitle,roadWalk} from './road-trail.js'
import {departure,markSurvey,rememberTrip} from './map-return.js'
import {applyRoute} from './itinerary.js'

export {recoveryNeeds}

// Preserve the original vehicle when opening a donor. Replacing a return
// remains a separate, explicit action on the vehicle's own storage sheet.
export function rescueCar(g,f){
  if(g.coopWorld||!onFoot(g))return
  const record=roadTarget(g)
  if(!record&&g.serverReplica)return
  const v=record?record.v:f?.vehicle&&canMarkRoadCar(g,f)&&g.vehicles[f.vehicle]
  if(v&&stopped(v)&&g.space.decks.get(v.id)?.v===v)return v
}
const action={wreck:'strip',donor:'draw',back:'patch'}
export function recoveryPrice(job,needs){
  if(job==='back'&&(needs.take||needs.repair!=='patch'))return
  return roadJob(action[job])
}

// Price the walking portion with a copy. Budget for the scrap in the
// survivor's pack, even if an unchecked donor might have scrap available.
export function recoveryWalk(g,f,avoid){
  const car=rescueCar(g,f)
  if(!car)return
  const needs=recoveryNeeds(g,car),{strip,draw,take,charge}=needs
  const counter=avoid?.job==='counter'
  const jobs=counter?['counter','back']:take?['back']:[...(strip?['wreck']:[]),...(draw?['donor']:[]),'back']
  const legs=[],budget={left:4600},walker=Object.create(g),delta={}
  const trip={car,needs,legs,origin:g.p.slice(),avoid,counter,metres:0,seconds:0,noise:0}
  if(charge)trip.missing='Battery needed · Check a repair counter'
  for(const job of jobs){
    const leg=roadWalk(walker,car,job,budget,avoid?.job===job?avoid.p:null)
    if(!leg){
      trip.blocked=job
      break
    }
    if(leg.order){
      trip.needs=leg.order.after
      leg.load=leg.order.peak
      leg.capacity=leg.order.capacity
      delete trip.missing
    }
    const spec=recoveryPrice(job,trip.needs)
    if(spec&&job!=='back'){
      for(const [id,n] of Object.entries(spec.cost||{}))delta[id]=(delta[id]||0)-n
      for(const [id,n] of Object.entries(spec.gain||{}))delta[id]=(delta[id]||0)+n
      const after=packingAfter(g,delta)
      leg.load=after.load
      leg.capacity=after.capacity
      if(after.reason){
        trip.pack=after.reason
        trip.blocked=job
        break
      }
    }
    walker.p=leg.p.at(-1)
    walker.y=leg.y
    trip.metres+=leg.metres
    trip.seconds+=leg.seconds+(spec?.seconds||0)
    trip.noise=Math.max(trip.noise,spec?.noise||0)
    legs.push(leg)
  }
  return trip
}

// Replan against current authority, positions, supplies and obstacles.
// A stale button may not mark another vehicle, even with the same plate.
export function startRecovery(g,f,quote,linked=false){
  const first=quote?.legs[0]
  if(!first?.metres||dist2(g.p,quote.origin)>.25**2||rescueCar(g,f)!==quote.car)return
  const trip=recoveryWalk(g,f,quote.avoid)
  const next=trip?.legs[0]
  if(!next?.metres||next.road.id!==first.road.id||next.road.job!==first.road.job||
    next.order?.items!==first.order?.items||dist2(next.aim,first.aim)>.25**2||dist2(next.p.at(-1),first.p.at(-1))>1.6**2)return
  if(linked){
    if(g.serverReplica||g.roadSeat||trip.counter||trip.blocked||trip.legs.length<2||trip.legs.length!==quote.legs.length||
      trip.legs.some((l,i)=>l.road.id!==quote.legs[i].road.id||dist2(l.aim,quote.legs[i].aim)>.25**2))return
    next.road.tail=trip.legs.slice(1).map(l=>l.road.id)
  }
  if(!g.roadReturn&&!markRoadCar(g,f))return
  return setLeg(g,next)
}
function setLeg(g,next){
  const name=roadTitle(next.road.job)
  markSurvey(g,next.p.at(-1),name)
  applyRoute(g,next)
  rememberTrip(g,name,departure(g))
  return next
}

// Advance only the pin, on the actual successful strip or draw. Changing
// the route, driving off or losing the authorised vehicle ends the chain.
export function continueRecovery(g,finished){
  const plan=g.routePlan,road=plan?.road,tail=road?.tail
  if(!tail||g.serverReplica||g.roadSeat||g.coopWorld||!finished.finished||
    finished.plan.v.id!==road.id||action[road.job]!==finished.plan.kind||
    g.marker&&(plan.p!==g.route||dist2(g.marker,plan.p.at(-1))>.01**2))return
  plan.road={id:road.id,job:road.job}
  const v=rescueCar(g)
  if(!v||tail.at(-1)!==v.id)return
  const needs=recoveryNeeds(g,v)
  if(needs.strip||needs.take||needs.draw!==(tail.length===2))return
  if(needs.draw&&packingAfter(g,{scrap:-1,roadTin:1}).reason)return
  const next=followRoad(g,tail)
  if(!next?.metres)return
  setLeg(g,next)
  return roadTitle(next.road.job)+' · '+Math.ceil(next.metres)+' m'
}
