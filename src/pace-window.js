import {add,clamp,facing,normal} from './geo.js'
import {isBike} from './cycles/catalogue.js'
import {coachPlan} from './coach/plan.js'
import {sidecarTyre} from './cycles/contact.js'
import {runningGear} from './vehicle-surface.js'
import {handling} from './tuning.js'
import {roadBed} from './road-plume.js'
import {tyreWarning,worstTyre} from './tyre-condition.js'

// Advisory speeds in km/h, not speed limits read from the map. Look along
// the driver's current arc, on the deck actually carrying the vehicle.
// Neither off-screen entities nor unloaded sectors are queried for hazards.
const loose={grass:32,gravel:43,mud:24,sand:29}
const names={grass:'Grass',gravel:'Gravel',mud:'Mud',sand:'Sand'}

export function paceWindow(g,v,profile){
  const speed=Math.max(0,v.v||0),bike=isBike(v)&&coachPlan(v),fit=!bike&&runningGear(v)
  const limits=[{cap:profile.kph,reason:'',distance:0}]
  const view={limits,slope:0}
  // Keep successively tighter limits in travel order. A distant bog must
  // never relax the local speed for a soft tyre or a slippery surface.
  function reduce(cap,reason,distance=0){
    const last=limits.at(-1)
    if(cap>=last.cap)return
    if(distance===last.distance)limits.pop()
    limits.push({cap,reason,distance})
  }
  const motor=bike?bike.max:handling(v).max*3.6
  if(motor<profile.kph)reduce(Math.max(8,Math.floor(motor*.95)),'Motor')
  if(v.chains)reduce(64,'Chains')
  if(v.tow)reduce(52,'Towing')
  if(v.hp<27)reduce(38,'Damage')
  const low=worstTyre(v)
  if(low>=0)reduce(v.flats[low]>.91?18:26,tyreWarning(v,low,fit))
  if(!g.space?.get||!v.u||!bike&&!fit)return view
  const half=fit&&fit.z-.11,side=normal(v.u)
  const front=bike?bike.front:fit.axle[1]
  const slick=bike&&bike.kit.tyres==='Slick'
  const bonus=slick?-6:v.trail||bike.trail||bike&&bike.kit.tyres==='Off road'?6:0
  let y=v.y
  function sample(p,d){
    const bed=roadBed(g,p,y)
    if(!bed)return
    if(bed.flooded)reduce(12,'Water',d)
    else if(bed.pool>.45)reduce(28,'Spill',d)
    if(bed.name==='snow')reduce(v.chains?44:slick?24:31,'Snow',d)
    else if(loose[bed.name])reduce(loose[bed.name]+bonus,names[bed.name],d)
    else if(bed.wet>.45)reduce(slick?39:52,slick?'Wet slicks':'Wet road',d)
    if(bed.label==='Cobbles')reduce(42,'Cobbles',d)
    return bed.y
  }
  function axle(q,axis,d,single=false){
    if(bike||single)return sample(q,d)
    const a=sample(add(q,axis,-half),d),b=sample(add(q,axis,half),d)
    if(a!=null&&b!=null)return (a+b)*.5
  }
  let last=bike?bike.rear:fit.axle[0]
  const back=axle(add(v.p,v.u,last),side,0)
  if(back==null)return view
  y=back
  const horizon=speed<.5?0:clamp(9+2.37*speed,14,55)
  const n=Math.ceil(horizon/6)
  const curve=speed>2?clamp((v.spin||0)/speed,-.16,.16):0
  for(let i=0;i<=n;i++){
    const distance=n?i*horizon/n:0,d=front+distance
    const angle=curve*distance
    // At full lock the arc can loop back on itself within the horizon.
    if(Math.abs(angle)>1.05)break
    const forward=angle?facing(v.yaw+angle):v.u,axis=angle?normal(forward):side
    const p=angle?add(v.p,facing(v.yaw+angle*.5),2*Math.sin(angle*.5)/curve):add(v.p,v.u,distance)
    if(bike.sidecar)sample(sidecarTyre(bike,p,forward,axis),distance)
    const ground=axle(add(p,forward,front),axis,distance,fit.single)
    if(ground==null)break
    const grade=(ground-y)/(d-last)
    if(!i)view.slope=clamp(grade,-.34,.34)
    if(i===1)view.slope=.35*view.slope+.65*clamp(grade,-.34,.34)
    if(grade<-.077)reduce(grade<-.15?29:42,'Descent',distance)
    else if(grade>.142)reduce(39,'Climb',distance)
    last=d;y=ground
  }
  return view
}
