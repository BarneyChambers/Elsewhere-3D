import {add,sub,dot,normal} from './geo.js'

// A return stair needs one opening through every slab. x runs away from
// the lobby. Positive z goes up, the far landing connects the two flights.
export const local=(s,p)=>[dot(sub(p,s.p),s.u),dot(sub(p,s.p),s.v)]
export const onStair=(s,x,z)=>add(add(s.p,s.u,x),s.v,z)
export function inWell(s,p,pad=0){
  const [x,z]=local(s,p)
  return x>=-pad&&x<=s.length+pad&&Math.abs(z)<=s.half+pad
}
export function reserved(s,p,u,w,d,pad=.23){
  if(!s)return false
  // Separating axes for the candidate fixture and the stair plus its lobby.
  const delta=sub(p,onStair(s,(s.length-1.864)/2,0))
  const v=normal(u),a=(s.length+1.864)/2+pad,b=s.half+pad
  for(const axis of [s.u,s.v,u,v]){
    const r=a*Math.abs(dot(s.u,axis))+b*Math.abs(dot(s.v,axis))
    const h=w*.5*Math.abs(dot(u,axis))+d*.5*Math.abs(dot(v,axis))
    if(Math.abs(dot(axis,delta))>=r+h)return false
  }
  return true
}
