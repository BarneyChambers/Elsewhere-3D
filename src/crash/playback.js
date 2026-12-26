import {clamp,facing,mix,turn} from '../geo.js'

const scalars=['x','z','y','ride','pitch','offset','steer','wheelAngle','travel','tip','speed']
function body(id,a,b,k){
  const v={...id,...a}
  for(const field of scalars)v[field]=mix(a[field],b[field],k)
  v.yaw=a.yaw+turn(a.yaw,b.yaw)*k
  v.bank=a.bank+turn(a.bank,b.bank)*k
  v.u=facing(v.yaw)
  v.p=[v.x,v.z]
  if(a.wheelPhases&&b.wheelPhases)v.wheelPhases=a.wheelPhases.map((n,i)=>n+turn(n,b.wheelPhases[i])*k)
  if(a.flex&&b.flex)v.flex=a.flex.map((n,i)=>mix(n,b.flex[i],k))
  v.v=v.speed
  return v
}

// Pose sampling is independent of wall time. Jumping backwards to an
// impact must give the same damage and lean each time, including frame 0.
export function sample(cut,t){
  const f=cut.frames
  t=clamp(t,f[0].t,cut.end)
  let lo=0,hi=f.length
  while(lo+1<hi){
    const mid=(lo+hi)>>1
    if(f[mid].t>t)hi=mid
    else lo=mid
  }
  const a=f[lo],b=f[hi]||a
  const k=a===b?0:(t-a.t)/(b.t-a.t)
  return {t,index:lo,car:body(cut.car,a.car,b.car,k),bike:body(cut.bike,a.bike,b.bike,k),
    metres:mix(a.metres,b.metres,k)}
}

export function marks(cut){
  const from=cut.frames[0].t
  return [...(from<0?[['Approach',from]]:[]),['Impact',0],
    ...(cut.landing&&cut.landing<cut.end?[['Landing',cut.landing]]:[]),
    ...(cut.end>0?[[cut.ended||'Latest',cut.end]]:[])]
}
export function describe(cut,t){
  if(t<0)return 'Approach'
  if(!t&&cut.end)return 'Impact'
  if(t>=cut.end)return cut.ended||'Latest'
  if(cut.pauses?.some(([start,end])=>t>=start&&t<end))return 'At rest'
  if(cut.landing&&t>=cut.landing)return t<cut.landing+.1?'Landing':'Sliding'
  return cut.landing?'Falling':'Moving'
}
export function signedTime(t){
  const seconds=Math.abs(t)
  const digits=seconds>.0001&&seconds<.01?3:2
  return (t<-.0001?'−':t>.0001?'+':'')+seconds.toFixed(digits)+' s'
}
export const kmh=v=>(v*3.6).toFixed(1)+' km/h'
export const tilt=v=>Math.round(Math.abs(v.tip)*180/Math.PI)+'°'
export function reelSummary(cut){
  const f=cut.frames,post=f[f.indexOf(cut.contact)+1]||cut.contact
  const before=cut.contact.car.speed
  return {incoming:before,after:post.car.speed,metres:f.at(-1).metres,
    retained:before>.01?post.car.speed/before:null}
}
