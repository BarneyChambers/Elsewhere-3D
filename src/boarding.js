import {bikeBoard,tickLift} from './cycles/mount.js'
import {classics} from './classics.js'
import {add,sub,dot,normal,clamp,dist,lerp} from './geo.js'
import {cabins} from './cabin.js'
import {coachPlan,doorMount} from './coach/plan.js'
import {doorRotation,swingPoint} from './coach/mounts.js'

// Tail edge, hinge, lower seam, outer skin. Both front leaves are cut out
// of the original paintwork and pivot about the same point as the handle.
export const carDoors=[
  [-.198,.789,.309,.783],[-.032,.791,.344,.79],[-.354,.88,.404,.762],[.594,1.732,.719,.809],
  ...classics.map(v=>v.door)
]
export const ease=x=>clamp(x)**2*(3-2*clamp(x))
export function boarding(g,v,exit=false){
  const k=(v.model||0),delta=sub(g.p,v.p),lateral=dot(delta,normal(v.u))
  const side=Math.sign(lateral),along=dot(delta,v.u)
  const plan=coachPlan(v),mount=doorMount(plan),[back]=mount
  if(g.speed>1.23||g.horde.pressure>1||Math.abs(lateral)<1.19||Math.abs(along-back)>2.25||g.air)return null
  const goal=add(add(v.p,v.u,back-.129),normal(v.u),side*Math.max(1.49,plan.w+.62))
  const y=g.space.ground(goal)
  if(g.space.solid(goal,y,.317,1.72,v.id)||g.space.water(goal)||Math.abs(g.y-y)>.53)return null
  const d=dist(goal,g.p)
  const b={id:v.id,k,side,mount,sill:plan.sill,along,lateral,exit,p:g.p.slice(),y:g.y,goal,yaw:g.yaw,camYaw:g.camYaw,
    duration:1.34,travel:Math.max(.161,d/2.57),distance:d,elapsed:0}
  if(plan.motion)Object.assign(b,{motion:plan.motion,hingeY:plan.hingeY,skin:plan.w})
  updateBoard(b,v)
  return b
}
function updateBoard(b,v){
  const t=b.exit?b.travel+b.duration-b.elapsed:b.elapsed
  const f=b.progress=clamp((t-b.travel)/b.duration)
  const approach=b.approach=clamp(t/b.travel)
  b.travelled=b.distance*approach
  b.stepping=Math.min(ease(approach/.25),ease((1-approach)/.25))*ease(b.distance/.416)
  b.door=ease((f-.107)/.247)*ease((1-f)/.233)
  b.angle=b.side*b.door*1.18
  b.seated=ease((f-.394)/.423)
  b.hold=ease((f-.651)/.342)
  b.cam=ease((f-.096)/.846)
  b.target=lerp(lerp(b.p,b.goal,approach),v.p,b.cam)
}
export function tickBoard(g,input,dt){
  const b=g.board,v=g.vehicles[b.id]
  if(b.pickup)return tickLift(g,v,b,dt)
  if(!v||g.dead||g.stagger||g.interaction||g.vault||g.seat||g.evading||g.attack||g.air||g.focus||
     (b.exit&&(g.speed>.15||input.hit))||(!b.exit&&Math.abs(v.v)>.54)){
    g.board=null
    return
  }
  b.elapsed+=dt
  if(b.elapsed>=b.duration+b.travel){
    g.board=null
    if(!b.bike)g.sound('carClose')
  }else if(b.bike)bikeBoard(b,v)
  else updateBoard(b,v)
}
export function exitPoint(v){
  const p=coachPlan(v)
  return add(add(v.p,normal(v.u),Math.max(1.694,p.w+.74)),v.u,p.hip[0]-.416)
}
export function latchPoint(b){
  const [tail,hinge,,z]=b.mount??carDoors[b.k]
  const x=tail+.151-hinge,angle=b.angle
  if(b.motion){
    const [u,v,w]=swingPoint(x,b.sill-.127-b.hingeY,b.side*(b.skin+.021-z),doorRotation(b.motion,b.side,angle))
    return [hinge+u,b.hingeY+v,b.side*z+w]
  }
  return [hinge+x*Math.cos(angle),(b.sill??cabins[b.k].sill)-.114,b.side*z-x*Math.sin(angle)]
}

