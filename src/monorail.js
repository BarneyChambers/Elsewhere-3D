import {serviceMotion} from './isle-carriages.js'
import {Batch,T} from './mesh.js'
import {clamp,dist,lerp,mix,sub,unit} from './geo.js'

// One single-track shuttle per line. Each leg has equal acceleration and
// braking distances, a capped cruise speed and a dwell at either end.
// Positions are evaluated from simulation time so that unloading and
// reloading a station cannot spawn a second train or reset its journey.
export function monorailSchedule(route){
  return movementSchedule(route.transit.stops,serviceMotion[route.transit.service]??{dwell:12,acceleration:1.42,cruise:15})
}
export function movementSchedule(stops,{dwell,acceleration,cruise,circuit}){
  const legs=[]
  let period=0
  const leg=(a,b)=>{
    const metres=Math.abs(b.at-a.at)
    const velocity=Math.min(cruise,Math.sqrt(acceleration*metres))
    const start=period,ramp=velocity/acceleration,duration=metres/velocity+ramp
    period+=dwell+duration
    legs.push({start,end:period,from:a,to:b,metres,velocity,ramp,duration,sign:Math.sign(b.at-a.at)})
  }
  for(let i=1;i<stops.length;i++)leg(stops[i-1],stops[i])
  if(circuit)leg(stops.at(-1),{...stops[0],at:stops[0].at+circuit})
  else for(let i=stops.length-1;i>0;i--)leg(stops[i],stops[i-1])
  return {period,legs,dwell,acceleration}
}
export function trainPosition(schedule,seconds){
  const {period,legs,dwell,acceleration}=schedule
  const time=((seconds%period)+period)%period,leg=legs.find(l=>time<l.end)||legs[0]
  const {from,to,velocity,duration,ramp,sign,metres}=leg
  const t=clamp(time-leg.start-dwell,0,duration)
  const travelled=t<ramp?.5*acceleration*t*t:t>duration-ramp?
    metres-.5*acceleration*(duration-t)**2:velocity*(t-ramp*.5)
  return {at:from.at+sign*travelled,from,to,sign,stopped:t===0,
    speed:Math.min(velocity,acceleration*t,acceleration*(duration-t))}
}
function sampleBeam(route,d){
  const {distances,service}=route.transit,{path,heights}=route.structure
  let lo=0,hi=path.length-1
  while(hi-lo>1){
    const k=(hi+lo)>>1
    if(distances[k]<d)lo=k;else hi=k
  }
  const ratio=(d-distances[lo])/(distances[hi]-distances[lo]||1),t=service?ratio:clamp(ratio)
  return {p:lerp(path[lo],path[hi],t),y:mix(heights[lo],heights[hi],t)}
}
// Each car hangs from two independent bogies. Orient the body to the
// chord through those actual contacts, even on a bend or vertical curve.
export function carriagePose(route,at){
  if(route.transit.service){
    // Retain the surveyed door centre at a stop. Side-on cabins hang
    // upright through every cable sag and the incline has stepped seats.
    const {p,y}=sampleBeam(route,at)
    const a=sampleBeam(route,at-1),b=sampleBeam(route,at+1)
    return {p,y,u:unit(sub(b.p,a.p)),pitch:0,grade:Math.atan2(b.y-a.y,dist(a.p,b.p))}
  }
  const a=sampleBeam(route,at-3.12),b=sampleBeam(route,at+3.12),u=unit(sub(b.p,a.p))
  return {p:lerp(a.p,b.p,.5),y:(a.y+b.y)*.5,u,pitch:Math.atan2(b.y-a.y,dist(a.p,b.p))}
}

export function monorailCar(){
  const m=new Batch(),teal=0x08716e,glass=0x263c46,light=0xf0ede0,metal=0x4a5960,gold=0xf8b52c
  const box=(x,y,z,w,h,d,c,t=T.metal)=>m.box([x,z],y,w,h,d,c,t,[1,0],true)
  for(const x of [-3.12,3.12]){
    box(x,-.26,0,1.14,.3,.67,metal)
    box(x,-.83,0,.32,.65,.39,metal)
    box(x,-.87,0,.89,.19,1.33,metal)
    for(const sign of [-1,1])box(x,-.31,sign*.25,.51,.11,.08,gold)
  }
  box(0,-1.05,0,9.32,.24,2.36,light)
  box(0,-1.24,0,9.61,.2,2.55,teal)
  box(0,-2.71,0,9.58,1.48,2.48,0x354e5d,T.glass)
  box(0,-3.66,0,9.66,.98,2.55,light)
  box(0,-3.84,0,9.38,.2,2.34,teal)
  box(0,-3.92,0,8.91,.09,2.18,metal)
  for(const end of [-1,1]){
    const z=end*1.28
    box(0,-3.36,z,9.66,.42,.03,teal)
    box(0,-3.02,z,9.67,.084,.04,gold)
    for(const x of [-4.56,-2.33,-.77,.77,2.33,4.56])box(x,-2.7,z,.129,1.52,.056,light)
    for(const x of [-3.43,3.43]){
      box(x,-3.73,z,1.54,2.5,.061,teal)
      for(const j of [-1,1]){
        box(x+j*.36,-2.49,z+end*.04,.59,1.085,.048,0x354e5d,T.glass)
        box(x+j*.13,-2.88,z+end*.056,.071,.29,.038,metal)
      }
      box(x,-3.7,z+end*.058,.03,2.46,.035,glass)
    }
    box(0,-3.56,z+end*.03,1.06,.38,.03,teal)
    for(const j of [-1,1])box(end*4.839,-3.21,j*.79,.042,.17,.29,0xffe4a2,T.light)
    box(end*4.825,-3.56,0,.11,.22,1.31,teal)
    box(end*4.814,-1.62,0,.075,.28,1.52,glass)
    box(end*4.854,-1.52,0,.019,.073,.92,gold,T.light)
    for(const sign of [-1,1]){
      box(end*4.792,-2.69,sign*1.18,.095,1.48,.106,teal)
      box(end*4.825,-2.57,sign*.51,.03,.045,.72,glass)
    }
  }
  return m.bake()
}
