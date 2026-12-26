import {dist2,heading,sub} from './geo.js'
import {fieldStep,fieldWalk} from './ground-walk.js'
import {walkingRoute,walkingStep} from './walking-route.js'
import {reachPoint} from './coach/plan.js'
import {roadLeads,roadTarget,stopped} from './road-recovery.js'
import {withinReach} from './vicinity.js'
import {facingText} from './map-bearing.js'
import {keyName} from './key-bindings.js'
import {nearbyCounters} from './road-counter.js'

const places={wreck:'Wreck',donor:'Fuel donor',back:'Your vehicle',counter:'Parts counter',park:'Parked vehicle'}
export const roadTitle=job=>places[job]
export const onFoot=g=>!g.dead&&!g.flight&&!g.air&&!g.support&&!g.seat&&!g.evading&&!g.vault&&!g.descent&&!g.swimming&&
  !g.room&&!g.trainTrip&&!g.board&&!g.pilot&&!g.helm&&!g.driving&&!g.passenger&&!g.roadWork&&!g.roadPose

// Route to somewhere the character can actually do the job. Searching
// a wreck requires reaching its rear box, while a boot opens at the side.
// Do not consult any vehicle's inventory or create an interaction here.
function station(g,v,job){
  if(!v||!stopped(v)||!g.space.get(v.p)||g.space.decks.get(v.id)?.v!==v)return
  const box=job==='wreck'&&g.space.nearby(v.p,'containers',8).find(f=>f.kind==='car'&&f.id===v.id)
  if(job==='wreck'&&!box)return
  const p=box?box.p:v.p
  const valid=(q,y)=>{
    if(Math.abs(v.y-y)>1.08||g.space.room(q,y)||g.space.water(q,y))return false
    const aim=box?v.p:reachPoint(v,q)
    if(dist2(q,aim)>(box?3.86:3.25)**2||g.space.cast(q,y+1.18,aim,v.y+1.19,.062,v.id)<.986)return false
    return !box||withinReach({space:g.space,p:q,y},box)
  }
  return {p,valid,job,id:v.id,y:v.y}
}

// Reject a flooded or boxed-in stop before expanding a route. Test the
// very same destination cells the walking grid can reach, relative to
// this leg's departure point. The full walk still checks every crossing.
function hasLanding(g,stop,near,radius){
  const s=g.space,d=walkingStep,[x,z]=sub(stop.p,g.p)
  for(let i=Math.ceil((x-radius)/d);i<=(x+radius)/d;i++){
    for(let j=Math.ceil((z-radius)/d);j<=(z+radius)/d;j++){
      const p=[g.p[0]+i*d,g.p[1]+j*d]
      if(!s.get(p)||dist2(p,stop.p)>=radius**2)continue
      const y=s.ground(p,stop.y)
      if(Number.isFinite(y)&&near(p,y)&&!s.solid(p,y,.358,1.74))return true
    }
  }
  return false
}

function search(g,stop,budget){
  const {p:target,job,id,valid}=stop
  if(dist2(g.p,target)>181**2)return
  const radius=job==='wreck'?1.67:2.48
  const near=(p,y)=>dist2(p,target)<radius**2&&valid(p,y)
  if(near(g.p,g.y))return {p:[g.p.slice()],metres:0,seconds:0,y:g.y,aim:target.slice(),road:{job,id}}
  if(!hasLanding(g,stop,near,radius))return
  const path=walkingRoute(g.space,g.p,g.y,target,near,Math.min(budget.left,1900),fieldStep)
  budget.left-=path.visits
  if(!path.points)return
  const trail=fieldWalk(g,path.points,'road')
  if(!trail||trail.p.length<2)return
  return {...trail,y:path.y,aim:target.slice(),road:{job,id}}
}

// Bounded, user-requested searches. Try a few other accessible leads if
// the nearest is across a wall or on the far side of a channel.
export function roadWalk(g,home,job,budget,away){
  if(job==='counter'){
    for(const stop of nearbyCounters(g,home)){
      const leg=search(g,stop,budget)
      if(leg)return {...leg,order:stop.order,name:stop.name}
      if(!budget.left)break
    }
    return
  }
  const targets=job==='back'?[home]:[...roadLeads(g,job,home.id,away)]
    .sort((a,b)=>dist2(a.p,g.p)-dist2(b.p,g.p)).slice(0,5)
  for(const v of targets){
    const stop=station(g,v,job)
    if(!stop)continue
    const plan=search(g,stop,budget)
    if(plan)return plan
    if(!budget.left)break
  }
}

// Recheck the chosen lead by identity. A vanished or looted wreck cannot
// silently change the destination to a new car after a save.
export function roadStop(g,road){
  if(!road||!onFoot(g))return
  const {job,id}=road
  if(job==='park'){
    const v=g.vehicles[id]
    if(!v?.parked||v.tow||g.driverOf?.(id)||v.tripTime==null&&v.generated&&!v.metres&&
      !g.tickets?.some(t=>t.park?.id===id))return
    return station(g,v,job)
  }
  const home=roadTarget(g)
  if(!home)return
  if(job==='back')return home.id===id&&station(g,home.v,job)
  if(job==='counter')return nearbyCounters(g,home.v,id).next().value
  if(!['wreck','donor'].includes(job)||!g.space.decks.has(id))return
  for(const v of roadLeads(g,job,home.id))if(v.id===id)return station(g,v,job)
}

// The map selection can outlive a shove or a second driver taking the
// machine. Route to a real, visible standing point beside the same ride.
export function parkWalk(g,id,p){
  const stop=roadStop(g,{job:'park',id})
  if(!stop||dist2(p,stop.p)>.25**2)return
  return search(g,stop,{left:1900})
}

// A completed job gets a small one-off search for the already approved
// next stop. Never scan for a substitute during a simulation tick.
export function followRoad(g,tail){
  const id=tail[0],job=tail.length===1?'back':'donor'
  const stop=roadStop(g,{job,id})
  if(!stop)return
  const leg=search(g,stop,{left:300})
  if(leg?.metres&&tail.length>1)leg.road.tail=tail.slice(1)
  return leg
}

export function resumeRoadWalk(g,road,marker,origin){
  const stop=roadStop(g,road)
  if(!stop||dist2(stop.p,marker)>3.6**2)return
  if(!g.space.get(marker))return
  const y=g.space.ground(marker,stop.y)
  if(!Number.isFinite(y)||g.space.solid(marker,y,.34,1.74)||!stop.valid(marker,y))return
  const target={...stop,p:marker,valid:(p,h)=>dist2(p,marker)<.83**2&&stop.valid(p,h)}
  const plan=search(g,target,{left:1900})
  if(!plan)return
  const points=plan.p
  if(dist2(points.at(-1),marker)>1e-8)points.push(marker.slice())
  const trail=fieldWalk(g,points,'road')
  if(trail&&trail.p.length>1)return {...trail,origin:origin.slice(),road,aim:stop.p.slice()}
}

export function roadArrival(g,plan){
  const a=roadStop(g,plan.road)
  if(plan.road?.job==='park'&&(!a||!a.valid(g.p,g.y)))return 'Parking changed · Check Vehicles on the map'
  if(!a||!a.valid(g.p,g.y))return 'Stop changed · '+keyName('journal')+' → Cars to check again'
  const face=facingText(heading(sub(a.p,g.p))).replace(/^Facing /,'Face ')
  if(a.job==='park')return places.park+' · '+face+' · '+keyName('use')+' to enter · '+keyName('boot')+' for storage'
  if(a.job==='counter')return a.name+' · '+face+' · '+keyName('use')+' for supplies'
  return places[a.job]+' · '+face+' · '+(a.job==='wreck'?keyName('use')+' to search':keyName('boot')+' for storage')
}
