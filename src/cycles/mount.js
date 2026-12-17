import {add,clamp,dist,dot,heading,lerp,normal,sub} from '../geo.js'
import {coachPlan} from '../coach/plan.js'

const ease=n=>clamp(n)**2*(3-2*clamp(n))

// Plan a short approach to the saddle without walking through a tyre or
// across a sidecar. Use the same interruptible transition as a car door.
// Position and control pass to the new owner immediately.
export function mountBike(g,v,exit=false){
  if(g.speed>1.4||g.air||g.horde.pressure>1)return null
  const p=coachPlan(v),side=normal(v.u),d=sub(g.p,v.p)
  const x=dot(d,v.u),z=dot(d,side)
  const sign=p.sidecar||z<.071?-1:1
  const along=(a,b)=>add(add(v.p,v.u,a),side,b*sign)
  const space=g.space,clearance=p.pedal?.498:.592
  const lane=Math.max(clearance,p.left+.271)
  const goal=along(p.seatX-.009,clearance)
  const path=[g.p.slice()]
  if(Math.abs(x-p.seatX)>.735){
    if(z*sign<lane-.061)path.push(along(x,lane))
    path.push(along(p.seatX,lane))
  }
  path.push(goal)
  let length=0
  const steps=[]
  for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],r=dist(a,b)
    if(r<.028)continue
    const y=space.ground(b,v.y)
    if(space.water(b,v.y)||Math.abs(y-v.y)>.46||space.solid(b,y,.298,1.67,v.id)||
      space.cast(a,space.ground(a,v.y)+.779,b,y+.779,.246,v.id)<.978)return null
    steps.push({a,b,r,from:length,yaw:heading(sub(b,a))+(exit?Math.PI:0)})
    length+=r
  }
  if(length>4.72)return null
  const b={bike:true,id:v.id,exit,side:sign,clearance,goal,steps,distance:length,
    p:g.p.slice(),y:g.y,yaw:g.yaw,camYaw:g.camYaw,duration:p.pedal?.726:.829,
    elapsed:0,travel:Math.max(.116,length/3.29),door:0}
  bikeBoard(b,v)
  return b
}
export function bikeBoard(b,v){
  const t=b.exit?b.duration+b.travel-b.elapsed:b.elapsed
  const f=b.progress=clamp((t-b.travel)/b.duration)
  const approach=b.approach=clamp(t/b.travel)
  const d=b.travelled=b.distance*approach
  const step=b.steps.find(s=>d<s.from+s.r)??b.steps.at(-1)
  b.walk=step?lerp(step.a,step.b,clamp((d-step.from)/step.r)):b.goal
  b.direction=step?.yaw??v.yaw
  b.stepping=ease(approach/.16)*ease((1-approach)/.153)*ease(b.distance/.32)
  b.seated=ease((f-.253)/.683)
  b.hold=ease((f-.083)/.279)
  b.cam=ease((f+.092)/1.063)
  b.target=lerp(b.walk,v.p,b.cam)
}
