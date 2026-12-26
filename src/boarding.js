import {bikeBoard,retraceBike,tickLift} from './cycles/mount.js'
import {classics} from './classics.js'
import {add,sub,dot,normal,clamp,dist,lerp,turn,heading} from './geo.js'
import {cabins} from './cabin.js'
import {coachPlan,doorMount} from './coach/plan.js'
import {doorRotation,swingPoint} from './coach/mounts.js'
import {canRetrace,entryRoute,freeLanding,stillClear} from './vehicle-access.js'
import {vehicleContact} from './vehicle-noise.js'
export {exitPoint} from './vehicle-access.js'

// Tail edge, hinge, lower seam, outer skin. Both front leaves are cut out
// of the original paintwork and pivot about the same point as the handle.
export const carDoors=[
  [-.198,.789,.309,.783],[-.032,.791,.344,.79],[-.354,.88,.404,.762],[.594,1.732,.719,.809],
  ...classics.map(v=>v.door)
]
export const ease=x=>clamp(x)**2*(3-2*clamp(x))
// A reversed approach should release its occupancy on the exact return
// tick even after summing dozens of non-representable frame durations.
const complete=b=>b.elapsed+1e-8>=b.travel+b.duration
export function boarding(g,v,exit=false,route=entryRoute(g,v),rider=false){
  if(!route||route.inside||g.speed>1.23||g.horde.pressure>1||g.air)return null
  const k=(v.model||0),delta=sub(g.p,v.p),lateral=dot(delta,normal(v.u))
  const {side,goal,limit,path,wait}=route,along=dot(delta,v.u)
  const plan=coachPlan(v)
  let d=0,p=g.p.slice()
  const steps=[]
  for(const q of path??[goal]){
    const length=dist(p,q)
    if(length>.001){
      steps.push({a:p,b:q,from:d,length,yaw:heading(sub(q,p))})
      d+=length
    }
    p=q
  }
  const cross=!plan.single&&side!==(rider?-1:1)
  const b={id:v.id,k,side,sill:plan.sill,along,lateral,exit,p:g.p.slice(),y:g.y,goal,yaw:g.yaw,camYaw:g.camYaw,
    duration:plan.sidecar?1.27:cross?1.79:1.34,travel:Math.max(.161,d/2.57),distance:d,elapsed:wait?-wait:0}
  if(steps.length>1)b.path=steps
  if(limit<1.18)b.limit=limit
  if(plan.sidecar)b.sidecar=true
  else{
    b.mount=doorMount(plan)
    if(plan.motion)Object.assign(b,{motion:plan.motion,hingeY:plan.hingeY,skin:plan.w})
  }
  updateBoard(b,v)
  return b
}
export function updateBoard(b,v){
  const t=b.exit?b.travel+b.duration-b.elapsed:b.elapsed
  const f=b.progress=clamp((t-b.travel)/b.duration)
  const approach=b.approach=clamp(t/b.travel)
  b.travelled=b.distance*approach
  if(b.path){
    const step=b.path.find(s=>b.travelled<=s.from+s.length)??b.path.at(-1)
    b.walk=lerp(step.a,step.b,clamp((b.travelled-step.from)/step.length))
    let yaw=b.path[0].yaw
    for(const next of b.path)yaw+=turn(yaw,next.yaw)*ease(.5+(b.travelled-next.from)/.86)
    b.direction=yaw
  }
  b.stepping=Math.min(ease(approach/.25),ease((1-approach)/.25))*ease(b.distance/.416)
  b.door=b.sidecar?0:ease((f-.107)/.247)*ease((1-f)/.233)
  b.angle=b.side*b.door*(Number.isFinite(b.limit)?clamp(b.limit,.2,1.18):1.18)
  b.seated=b.sidecar?ease((f-.226)/.556):ease((f-.394)/.423)
  b.hold=b.sidecar?ease((f-.101)/.262):ease((f-.651)/.342)
  if(b.sidecar){
    if(!b.path){
      b.walk=lerp(b.p,b.goal,approach)
      b.direction=b.distance>.001?heading(sub(b.goal,b.p)):b.yaw
    }
    if(b.exitClip??b.exit)b.direction+=Math.PI
  }
  b.cam=ease((f-.096)/.846)
  if(v)b.target=lerp(b.walk??lerp(b.p,b.goal,approach),v.p,b.cam)
}

// Keep the boarding yaw continuous when the door or saddle motion
// reverses, while leaving any further player look input in control.
export function transferYaw(b,yaw){
  if(!Number.isFinite(b.camYaw))return yaw
  if(!b.exit)return yaw+turn(yaw,b.camYaw)*(1-b.cam)
  return Number.isFinite(b.returnYaw)?yaw+turn(b.camYaw,b.returnYaw)*b.cam:yaw
}
// Looking up during a mount can use the last part of the pitch range.
// Reverse only the tilt still available at the current viewing angle.
export function transferTilt(b,pitch){
  const side=b.exit?-1:1
  return side*(clamp(pitch+side*b.tilt,-1.2,1.27)-pitch)
}

function reversible(g,v,b){
  return b?.id===v.id&&!b.pickup&&!v.tip&&!v.fall&&!v.tumble&&!v.airborne&&
    Math.hypot(v.v||0,v.lateral||0)<.12&&Math.abs(v.spin||0)<.12&&
    (b.bike?retraceBike(g,v,b):canRetrace(g,v,b))
}
// Sample a copy of the pose for a reversal or a short camera probe.
// Never fire latch sounds, change seats or run a physics step here.
export function sampleTransfer(pose,v,elapsed){
  pose.elapsed=elapsed
  if(pose.bike)bikeBoard(pose,v)
  else updateBoard(pose,v)
  return pose
}
function reverse(g,v,b){
  const next={...b,exit:!b.exit}
  // Run the original step and seated pose backwards. Swapping to the
  // other clip at the same phase flips the torso and the planted boot.
  if(!b.bike)next.exitClip=b.exitClip??b.exit
  else if(b.tilt)next.tilt=transferTilt(b,g.pitch)
  return sampleTransfer(next,v,b.travel+b.duration-Math.max(0,b.elapsed))
}
// Reverse from the exact gait, hand and door phase on a second press.
// A changed landing or moving car invalidates the old route.
export function turnBack(g,v,b){
  if(!b||b.exit||b.progress>=.7||!reversible(g,v,b)||!freeLanding(g,v,b.p))return null
  const exit=reverse(g,v,b)
  exit.returnYaw=g.camYaw
  return exit
}

// The simulation releases a seat before the feet reach the ground.
// Standing still beside a row of cars keeps the same boot within reach
// through that short transition. A deliberate new aim always wins.
export function departingCar(g){
  const b=g.board
  if(!b?.exit||!b.p||b.elapsed<0||!Number.isFinite(b.camYaw)||dist(g.p,b.p)>.15||Math.abs(turn(g.camYaw,b.camYaw))>.31)return
  const v=g.vehicles[b.id]
  if(v?.parked&&!v.rolling&&!v.fall&&!v.tip&&!v.tumble)return v
}
export function reenter(g,v,b){
  if(!b?.exit||b.elapsed<0||dist(g.p,b.p)>.15||g.horde.pressure>1||!reversible(g,v,b))return null
  const next=reverse(g,v,b)
  if(Number.isFinite(b.returnYaw))next.returnYaw+=turn(b.camYaw,g.camYaw)
  next.camYaw=g.camYaw
  return next
}

// The door can be shared, queued or reversed mid-action. Sound the
// latch when the leaf actually leaves or returns to the jamb, never
// merely because somebody requested a seat on the far side of the car.
function latch(g,v,b,open){
  const [x,,z]=latchPoint(b)
  vehicleContact(g,v,open?'carOpen':'carClose',open?10:17,add(add(v.p,v.u,x),normal(v.u),z))
}
function moveDoor(g,v,b,actor){
  const previous=b.progress,open=b.door>0
  updateBoard(b,v)
  if(!stillClear(actor,v,b,previous)){
    if(open)latch(g,v,b,false)
    return false
  }
  if(open!==(b.door>0))latch(g,v,b,!open)
  return true
}
function releaseDoor(g,v,b){
  if(!v||g.dead||b.bike||b.sidecar)return
  if(b.door>0||!b.exit&&(g.driving===v.id||g.passenger===v.id))latch(g,v,b,false)
}

// This timed pose never owns the seat or blocks an input. The server puts
// the rider on the chassis immediately and can release it at any time.
export function tickPassengerBoard(g,input,dt){
  const b=g.rideBoard,v=g.vehicles[b.id]
  b.elapsed+=dt
  if(!v||g.dead||g.driving||g.board||g.stagger||v.tumble||Math.hypot(v.v||0,v.lateral||0)>.54||Math.abs(v.spin||0)>.46||
      complete(b)||(!b.exit&&g.passenger!==b.id)||
      b.exit&&(g.passenger||g.speed>.15||g.air||g.focus||g.interaction||g.evading||g.seat||g.vault||input.hit)){
    releaseDoor(g,v,b)
    g.rideBoard=null
    return
  }
  if(!moveDoor(g,v,b,g))g.rideBoard=null
}
export function tickBoard(g,input,dt,owner=g){
  const b=g.board,v=g.vehicles[b.id]
  if(b.pickup)return tickLift(g,v,b,dt,input)
  if(!v||g.dead||g.stagger||g.interaction||g.vault||g.seat||g.evading||g.attack||g.air||g.focus||
     (b.exit&&(g.speed>.15||input.hit))||Math.hypot(v.v||0,v.lateral||0)>.54||Math.abs(v.spin||0)>.46){
    releaseDoor(owner,v,b)
    g.board=null
    return
  }
  b.elapsed+=dt
  if(complete(b)){
    releaseDoor(owner,v,b)
    g.board=null
  }else if(b.bike)bikeBoard(b,v)
  else if(!moveDoor(owner,v,b,g))g.board=null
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

