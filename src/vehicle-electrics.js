import {clamp} from './geo.js'

// Direction follows driver coordinates, with +1 to the right. Hazards
// override steering and stay lit for a short time after a hard impact.
export function indicate(v,side,time,automatic=false){
  if(v.signal===side&&!automatic)v.signal=0
  else v.signal=side
  v.signalStart=time
  v.signalUntil=time+(automatic?12:side===2?3600:16)
  v.turned=v.ticked=false
}
export function blink(v,t,steady=false){
  return v.signal&&v.signalUntil>t&&(steady||(t-v.signalStart)%.71<.345)?v.signal:0
}
export function wiperAngle(v){
  const f=Math.min(1,(v.sweep||0)/.94)
  return .061+.825*(1-Math.cos(f*2*Math.PI))
}
export function electrics(g,v,dt,bike=false){
  if(v.signal){
    if(v.signal!==2&&v.steer*v.signal>.36&&Math.abs(v.v)>1.8)v.turned=true
    if(g.time>=v.signalUntil||v.turned&&v.steer*v.signal<.115)v.signal=0
    const lit=!!blink(v,g.time)
    if(lit!==v.ticked)g.sound(lit?'relayOn':'relayOff')
    v.ticked=lit
  }
  if(bike)return
  const rain=clamp((g.rain||0)-.71*(g.snow||0))
  if(!v.sweep&&rain<.031)return
  const prev=v.sweep||0
  // Vary sweep speed and the pause at the foot of the screen separately.
  const wait=2.36*(1-rain)**3
  const next=prev+dt*(.73+.56*rain+Math.min(.22,Math.abs(v.v)*.005))
  if(next<.94&&(!prev||prev<.47&&next>=.47)&&g.cockpit)g.sound('squeegee',null,.49+.51*rain)
  v.sweep=next>=.94+wait||rain<.031&&next>=.94?0:next
}
export function lampBits(v,t,driving,loaded,steady=false){
  const state=blink(v,t,steady)
  return (v.brake&&driving?1:0)|(loaded?2:0)|(state===-1||state===2?4:0)|
    (state>0?8:0)|(v.gear===-1&&driving?16:0)
}
export function lampPower(v,t,out,steady=false){
  const side=blink(v,t,steady)
  const dim=clamp(1-(v.dents?.[2]||0)*1.19,.064,1)
  return out.set(side===-1||side===2?dim:0,side>0?dim:0,v.brake?dim:v.headlights?dim*.228:0,v.gear===-1?dim:0)
}
