import {add,dot,normal,sub} from './geo.js'

// A parking bay is a reservation inside the existing house, including its
// enclosing walls. The original street address and floor outline never move.
export const shutterHeight=2.46,garageDrop=.069
export function inGarage(room,p){
  const g=room?.garage
  if(!g||room.level)return false
  const d=sub(p,g.p)
  return Math.abs(dot(d,g.u))<g.width*.5&&Math.abs(dot(d,g.out))<g.d*.5
}

export function inBay(g,p,u,w,d){
  if(!g)return false
  const delta=sub(p,g.p),v=normal(u)
  for(const axis of [g.u,g.out,u,v]){
    const a=g.width*Math.abs(dot(g.u,axis))+g.d*Math.abs(dot(g.out,axis))
    const b=w*Math.abs(dot(u,axis))+d*Math.abs(dot(v,axis))
    if(Math.abs(dot(axis,delta))>=(a+b)*.5+.158)return false
  }
  return true
}

export function livingSpace(f,g){
  if(!g)return f
  // Cut a notch into the front wall. Passing a hole that touches its
  // containing ring can leave a triangular strip of house flooring behind.
  const a=add(g.door,g.u,-g.width*.5),b=add(g.door,g.u,g.width*.5),p=f.p.slice()
  p.splice(g.wall+1,0,a,add(a,g.out,-g.d),add(b,g.out,-g.d),b)
  return {...f,p}
}
