import {add,clamp,dist,dot,heading,lerp,normal,sub,turn} from '../geo.js'
import {coachPlan} from '../coach/plan.js'
import {letGo,parkedSide} from './parking.js'
import {settleBike} from './contact.js'

const ease=n=>clamp(n)**2*(3-2*clamp(n))

function walkable(space,v,path,exit){
  let length=0
  const steps=[]
  for(let i=1;i<path.length;i++){
    const a=path[i-1],b=path[i],r=dist(a,b)
    if(r<.028)continue
    const y=space.ground(b,v.y)
    if(space.solid(b,y,.298,1.67,v.id)||
      space.cast(a,space.ground(a,v.y)+.779,b,y+.779,.246,v.id)<.978)return null
    const count=Math.ceil(r/.41)
    for(let j=1;j<=count;j++){
      const q=lerp(a,b,j/count)
      if(!space.get(q)||space.water(q,v.y)||Math.abs(space.ground(q,v.y)-v.y)>.46)return null
    }
    steps.push({a,b,r,from:length,yaw:heading(sub(b,a))+(exit?Math.PI:0)})
    length+=r
  }
  return {steps,length}
}

// Plan a short approach to the saddle without walking through a tyre or
// across a sidecar. Use the same interruptible transition as a car door.
// Fallen bikes reserve the frame first. Control stays on foot until the
// rider reaches the bars, raises the bike and swings over the saddle.
export function mountBike(g,v,exit=false){
  if(g.air||!v.tip&&(g.speed>1.4||g.horde.pressure>1))return null
  const p=coachPlan(v),side=normal(v.u),d=sub(g.p,v.p)
  const x=dot(d,v.u),z=dot(d,side)
  const sign=Math.sign(v.tip||0)||(p.sidecar||z<.071?-1:1)
  const along=(a,b)=>add(add(v.p,v.u,a),side,b*sign)
  const space=g.space,clearance=p.pedal?.498:.592
  const lane=Math.max(clearance,p.left+.271)
  const pickup=v.tip?liftPlan(p,v.tip,v.crank):null
  const goal=pickup?along(pickup.x,pickup.z):along(p.seatX-.009,clearance)
  const paths=[]
  if(pickup){
    const stance=along(p.seatX,clearance)
    if(space.solid(stance,v.y,.266,1.74,v.id)||space.water(stance,v.y)||
      space.cast(goal,v.y+.724,stance,v.y+.724,.26,v.id)<.978)return null
    // Try the closer end first. A wall or another parked machine
    // behind the rear wheel shouldn't make the front route unusable.
    const far=p.F+.443,nearest=Math.sign(x||-1)
    if(z*sign<.01){
      const edge=-Math.max(.56,-z*sign)
      for(const end of [nearest,-nearest]){
        const rim=end*far
        if(end===nearest&&Math.abs(x)>=far)paths.push([along(x,pickup.z)])
        else paths.push([along(x,edge),along(rim,edge),along(rim,pickup.z)])
      }
    }else if(z*sign<pickup.z-.098&&Math.abs(x)>far-.25){
      paths.push([along(nearest*Math.max(far,Math.abs(x)),pickup.z)])
    }else paths.push([])
    // In a gap between parked cars there may be no space beside the
    // player. Advance to the tyre first, then round it closer to the bike.
    if(Math.abs(x)>.01+far){
      const rim=nearest*far
      paths.push([along(rim,z*sign),along(rim,pickup.z)])
      paths.push([along(rim,0),along(rim,pickup.z)])
    }
  }else{
    const path=[]
    if(Math.abs(x-p.seatX)>.735){
      if(z*sign<lane-.061)path.push(along(x,lane))
      path.push(along(p.seatX,lane))
    }
    paths.push(path)
  }
  let route
  for(const path of paths){
    const row=walkable(space,v,[g.p.slice(),...path,goal],exit)
    if(row&&row.length<=(pickup?7.92:4.72)){route=row;break}
  }
  if(!route)return null
  const {steps,length}=route
  const b={bike:true,id:v.id,exit,side:sign,clearance,goal,steps,distance:length,
    p:g.p.slice(),y:g.y,yaw:g.yaw,camYaw:g.camYaw,duration:p.pedal?.726:.829,
    elapsed:0,travel:pickup?Math.max(.249,length/2.81):Math.max(.116,length/3.29),door:0}
  if(pickup)b.pickup=pickup
  bikeBoard(b,v)
  return b
}
// Keep the tempo proportional to the mass of the machine. A light road
// bicycle comes up in one motion, a heavy cruiser needs a longer heave.
export function liftPlan(p,tip,crank){
  const x=p.seatX+(p.barX-p.seatX)*.39
  const z=parkedSide(p,Math.sign(tip),crank)+.38
  const weight=clamp((p.kg-11)/251)
  const bend=.416+.091*weight,lift=.646+.592*weight
  return {x,z,tip,bend,lift,time:bend+lift+.26}
}
// Interpolate headings on an unwrapped arc. Switching directly between
// waypoint directions would swing the whole body through 90° in a frame.
function approachYaw(b,v,d,t){
  let yaw=b.yaw,last=yaw
  for(const step of b.steps){
    if(step.r<.19)continue
    const delta=turn(last,step.yaw)
    yaw+=delta*(step.from?ease(.5+(d-step.from)/.96):ease(t/Math.min(.34,b.travel)))
    last+=delta
  }
  const face=v.yaw-b.side*Math.PI/2
  return yaw+turn(last,face)*ease((t/b.travel-.633)/.367)
}

export function bikeBoard(b,v){
  const t=b.exit?b.duration+b.travel-b.elapsed:b.elapsed
  const k=b.pickup
  const f=b.progress=clamp((t-b.travel-(k?.time||0))/b.duration)
  const approach=b.approach=clamp(t/b.travel)
  // Brake into the last step, leaving the boots at rest for the lift.
  const d=b.travelled=b.distance*(!k?approach:approach<.8?approach/.9:1-(1-approach)**2/.36)
  const step=b.steps.find(s=>d<s.from+s.r)??b.steps.at(-1)
  b.walk=step?lerp(step.a,step.b,clamp((d-step.from)/step.r)):b.goal
  b.direction=k?approachYaw(b,v,d,t):step?.yaw??v.yaw
  b.stepping=ease(approach/.16)*ease((1-approach)/.153)*ease(b.distance/.32)
  b.seated=ease((f-.253)/.683)
  b.hold=ease((f-.083)/.279)
  b.cam=ease((f+.092)/1.063)
  b.target=lerp(b.walk,v.p,b.cam)
  if(k){
    const time=t-b.travel
    b.bend=ease(time/k.bend)
    b.rise=ease((time-k.bend)/k.lift)
    b.pivot=ease((time-k.bend-k.lift)/.26)
    b.grasp=ease((time/k.bend-.12)/.833)
    b.hold=Math.max(b.hold,b.grasp)
    b.frame=ease((approach-.192)/.808)*(1-b.cam)
    b.target=lerp(b.target,v.p,(.498+.252*b.rise)*b.frame)
  }
}

// The same progress drives steering-head contact, body roll and the two
// palms. An interrupted lift always releases a physical, unoccupied bike.
export function cancelLift(g,manual=false){
  const b=g.board
  if(!b?.pickup)return
  const v=g.vehicles[b.id]
  g.board=null
  if(!v||g.serverReplica)return
  if(b.rise>0){
    // Once upright it can tip away from the rider. A partial lift must
    // fall back the same way, so step clear of the bar on that side.
    if(b.rise<1&&!g.space.solid(b.goal,v.y,.288,1.71,v.id)){
      g.p=b.goal.slice()
      g.y=g.space.ground(g.p,v.y)
    }
    letGo(g,v)
  }
  if(!v.tip)delete v.tip
  if(manual&&b.approach>.01){
    g.yaw=b.direction
    g.releasedBike={id:v.id,origin:g.p.slice(),time:g.time,yaw:g.camYaw,from:b}
  }
}
export function tickLift(g,v,b,dt){
  if(!v||g.dead||g.stagger||g.evading||g.interaction||g.flight||g.air||g.seat||!v.hp||
    v.rolling||v.fall||!coachPlan(v).pedal&&!v.fuel){cancelLift(g);return}
  const grasp=b.grasp,raised=b.rise
  b.elapsed+=dt
  bikeBoard(b,v)
  if(!grasp&&b.grasp)g.sound('bikeLift',v.p)
  if(raised<1&&b.rise===1)g.sound('mountBike',v.p)
  // Replicas interpolate this pose but only the authoritative game
  // may claim the saddle, log the trip or start the engine.
  const p=coachPlan(v)
  v.tip=b.rise===1?0:b.pickup.tip*(1-b.rise)
  settleBike(g.space,v,p)
  g.space.reposition(v)
  const gap=p.w+.46
  const inset=Math.max(gap,(p.top+.021)*Math.sin(Math.abs(v.tip))+p.w*Math.cos(v.tip)+.391)
  const foot=add(add(v.p,v.u,p.seatX),normal(v.u),b.side*Math.min(inset,b.pickup.z))
  g.p=lerp(b.walk,foot,b.rise)
  g.y=g.space.ground(g.p,v.y)
  if(b.progress<1||g.serverReplica)return
  g.board=null
  delete v.tip
  g.drive(v,false,true)
}
