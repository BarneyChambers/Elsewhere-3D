import {add,dist,dist2,facing} from './geo.js'
import {walkStep} from './walking-route.js'
import {stage} from './horde-rules.js'

export const stopRadius=2.25,stopSeconds=1
const legs=['pickup','return','delivered','missed']
const foot=g=>!g.flight&&!g.pilot&&!g.helm&&!g.driving&&!g.board&&!g.trainTrip&&!g.passenger&&
  !g.air&&!g.swimming&&!g.vault&&!g.support&&!g.descent&&!g.seat&&!g.evading
const validHeight=y=>Number.isFinite(y)&&Math.abs(y)<=2**20

// Only offer a course the survivor can walk directly, in both directions.
// A dry spawn flood for infected cannot guarantee a human can get back.
// Probe at less than half a metre with the actual player collision sweep.
function leg(space,from,y,to,end){
  const count=Math.ceil(dist(from,to)/.42)
  let previous=from
  for(let i=1;i<=count;i++){
    const p=i===count?to:[from[0]+(to[0]-from[0])*i/count,from[1]+(to[1]-from[1])*i/count]
    y=walkStep(space,previous,p,y,.37,.33)
    if(y===undefined||space.room(p,y))return false
    previous=p
  }
  return Math.abs(end-y)<.22
}

function open(space,p,y){
  return validHeight(y)&&Math.abs(p[0])<=2**39&&Math.abs(p[1])<=2**39&&space.get(p)&&
    !space.room(p,y)&&!space.metro(p,y)&&!space.water(p,y)&&!space.solid(p,y,.52,1.78)
}

// Planning runs on the round sheet and once again on acceptance. No
// simulation RNG is consumed, no waypoint, parcel or loot is installed.
const offsets=[0,1,-1,2,-2,3,-3,4,-4,5,-5,6,-6,7,-7,8]
export function courierCourse(g){
  const {space,p}=g
  if(g.mode!=='horde'||!g.round.cleared||g.dead||!g.ready||g.benchmark||!foot(g)||!open(space,p,g.y))return
  const homeY=space.ground(p,g.y)
  if(!validHeight(homeY)||Math.abs(g.y-homeY)>.22)return
  for(const metres of [18+stage(g.round.number+1),16]){
    for(const offset of offsets){
      const pickup=add(p,facing(g.camYaw+offset*Math.PI/8),metres)
      if(!space.get(pickup))continue
      const pickupY=space.ground(pickup,homeY)
      if(open(space,pickup,pickupY)&&leg(space,p,homeY,pickup,pickupY)&&leg(space,pickup,pickupY,p,homeY))
        return {home:p.slice(),homeY,pickup,pickupY,leg:'pickup',held:0}
    }
  }
}

export function validLeg(key,number,elapsed,held=0){
  const stops=key==='delivered'?2:key==='return'?1:0
  return number>1&&legs.includes(key)&&elapsed+1e-6>=stops*stopSeconds+held
}
export function validDelivery(d,point,number,elapsed){
  if(!d||typeof d!=='object'||Array.isArray(d)||
    !Object.keys(d).every(k=>['home','homeY','pickup','pickupY','held','leg'].includes(k))||
    !point(d.home)||!point(d.pickup)||!validHeight(d.homeY)||!validHeight(d.pickupY))return false
  const length=dist(d.home,d.pickup)
  return (Math.abs(length-16)<.01||Math.abs(length-(18+stage(number)))<.01)&&
    Math.abs(d.homeY-d.pickupY)<length*.8+1&&Number.isFinite(d.held)&&d.held>=0&&d.held<stopSeconds&&
    validLeg(d.leg,number,elapsed,d.held)&&(d.leg==='pickup'||d.leg==='return'||d.held===0)
}

export function courierStop(d){
  if(d?.leg==='pickup')return d.pickup
  if(d?.leg==='return')return d.home
}
export const stopHeight=d=>d.leg==='pickup'?d.pickupY:d.homeY

export function leaveCourse(g){
  const d=g.round.series?.delivery
  if(!courierStop(d))return
  d.leg='missed';d.held=0
  g.message('Delivery abandoned · Clear for base points',5,'horde')
}

export function advanceCourier(g,dt){
  const d=g.round.series.delivery,p=courierStop(d)
  if(!p||!g.horde.count||g.health<=0)return
  if(g.flight)return leaveCourse(g)
  if(!foot(g)||dist2(g.p,p)>stopRadius**2||Math.abs(g.y-stopHeight(d))>.55){
    d.held=0
    return
  }
  d.held+=dt
  if(d.held+1e-6<stopSeconds)return
  d.held=0
  const pickup=d.leg==='pickup'
  d.leg=pickup?'return':'delivered'
  g.message(pickup?'Dispatch collected · Take it back to the start':
    'Delivered · Clear the wave to double your points',4,'horde')
}

export function deliveryProgress(g){
  const d=g.round.series.delivery
  if(d.leg==='delivered')return 'Delivered · Clear the wave'
  if(d.leg==='missed')return 'Delivery missed · Clear the wave'
  if(!foot(g))return 'Reach the stop on foot'
  if(d.held)return 'Stay in the circle · '+(Math.ceil((stopSeconds-d.held)*10)/10).toFixed(1)+' s'
  return d.leg==='pickup'?'1/2 · Collect dispatch':'2/2 · Return to start'
}
