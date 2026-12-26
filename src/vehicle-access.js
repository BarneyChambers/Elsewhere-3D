import {add,dist,dist2,dot,lerp,normal,sub} from './geo.js'
import {coachPlan,doorMount,footprint} from './coach/plan.js'
import {doorRotation,swingPoint} from './coach/mounts.js'
import {inGarage} from './garage-space.js'

// Plan in the car's frame on its actual deck. Boarding never searches a
// disc for a free point. The door, the feet and the walk all need a path.
function survey(g,v){
  const s=g.space,p=coachPlan(v),bounds=footprint(v),side=normal(v.u)
  const room=s.room(v.p,v.y)
  const at=(x,z)=>add(add(v.p,v.u,x),side,z)
  return {g,s,v,p,side,at,garage:inGarage(room,v.p)?room:null,
    half:Math.max(p.w,bounds.d*.5),end:Math.max(p.L,bounds.w)*.5+.58}
}
function stance(c,q){
  const {s,garage,v}=c
  if(!s.get(q)||s.water(q,v.y))return false
  const room=s.room(q,v.y)
  if(garage?room!==garage||!inGarage(room,q):room)return false
  const y=s.ground(q,v.y)
  return Math.abs(y-v.y)<=.69&&!s.solid(q,y,.33,1.77)
}

// The articulated leaves use the actual hinge axis, including scissor and
// gullwing coachwork. Stop at the last clear arc before a wall or neighbour.
// A narrow gap is usable only if the bottom edge clears a person's hips.
function sweep(c,sign){
  const {p,s,v,at}=c
  const [tail,hinge,base,skin]=doorMount(p)
  const pivot=p.hingeY??base,top=Math.max(base+.12,p.top-.113)
  // Overlap the swept columns along the whole leaf. A narrow bollard
  // can sit between the hinge and the handle without touching either.
  const strips=Math.max(2,Math.ceil((hinge-tail)/.13))
  let last=0
  for(let i=1;i<=8;i++){
    const angle=i*1.18/8,axis=doorRotation(p.motion,sign,sign*angle)
    for(let j=0;j<=strips;j++){
      const x=(tail-hinge)*(1-j/strips),z=sign*(p.w-skin)
      const [a,b,d]=swingPoint(x,base-pivot,z,axis)
      const [u,w,h]=swingPoint(x,top-pivot,z,axis)
      const q=at(hinge+a,sign*skin+d),end=at(hinge+u,sign*skin+h)
      if(s.solid(q,v.y+pivot+b-.035,.068,.07+Math.max(.01,w-b),v.id)||
          p.motion&&s.cast(q,v.y+pivot+b,end,v.y+pivot+w,.053,v.id)<.999)return last
    }
    if(p.motion?i>=6:Math.sin(angle)*(hinge-tail)>=Math.min(.584,(hinge-tail)*.805))last=angle
  }
  return last
}
function openDoor(c,side){
  const {p,s,at,v,half}=c
  if(p.sidecar){
    // The tub is open above its right rail. The rider climbs on the
    // opposite side, so neither approach can cut through the other seat.
    const x=p.seatX+(side===1?.205:-.009)
    const edge=side===1?p.w:p.left
    for(const gap of [.462,.399,.586]){
      const goal=at(x,side*(edge+gap))
      const seat=at(x,side===1?p.sideZ:0)
      if(stance(c,goal)&&s.cast(seat,v.y+.64,goal,s.ground(goal,v.y)+.64,.251,v.id)>.995)
        return {side,goal,sidecar:true}
    }
    return null
  }
  const limit=sweep(c,side)
  if(!limit)return null
  const x=p.doorB-.129
  const lane=Math.max(1.49,p.w+.62,half+.415)
  for(const [along,z] of [[x,lane],[x,half+.408],[x-.226,lane],[x-.226,half+.408],[x,half+.704]]){
    const goal=at(along,side*z)
    if(!stance(c,goal))continue
    const y=s.ground(goal,v.y)
    const start=at(x+.253,side*(p.w-.14))
    if(s.cast(start,v.y+.4,goal,y+.4,.269,v.id)<.999||
        s.cast(start,v.y+1.19,goal,y+1.19,.269,v.id)<.999)continue
    return {side,goal,limit}
  }
  return null
}
function walk(c,p,q){
  const {s,v}=c
  const a=s.ground(p,v.y),b=s.ground(q,v.y)
  if(s.cast(p,a+.45,q,b+.45,.306)<.999||s.cast(p,a+1.25,q,b+1.25,.306)<.999)return false
  const n=Math.ceil(dist(p,q)/.33)
  let y=a
  for(let i=1;i<=n;i++){
    const step=i===n?q:lerp(p,q,i/n)
    const z=s.ground(step,v.y)
    if(!s.get(step)||Math.abs(y-z)>.294||s.water(step,z)||s.solid(step,z,.305,1.73))return false
    y=z
  }
  return true
}
function approach(c,a,door,driver){
  const {at,end,half,p:plan,v}=c,{goal,side}=door
  const lane=Math.max(1.62,half+.61)
  const aisle=sign=>plan.sidecar?(sign>0?plan.w:plan.left)+.475:
    sign===side&&door.limit<1.18?Math.abs(dot(sub(goal,v.p),c.side)):lane
  let best=Infinity,path
  for(const x of [end,-end]){
    const far=at(x,side*aisle(side)),near=at(x,-side*aisle(-side))
    // When swapping sides, go round different ends. Keep the closer
    // end as a fallback if a trailer or a wall cuts off the other one.
    const busy=driver&&driver.approach<1&&(driver.path??driver.steps)?.some(
      step=>Math.abs(dot(sub(step.b,v.p),v.u)-x)<.18)
    for(const points of [[far,goal],[near,far,goal]]){
      let p=a.p,cost=busy?4*end:0
      for(const q of points){
        cost+=dist(p,q)
        if(cost>=best||!walk(c,p,q)){cost=Infinity;break}
        p=q
      }
      if(cost<best){best=cost;path=points}
    }
  }
  return path
}

// A bollard or a short run of rail can cut both diagonals to the
// bumpers while leaving a clear aisle along the body. Step into that
// aisle first, then follow the sill. Check every leg at boot and chest
// height, including any sideways step round the end of the rail.
function alongSill(c,a,door){
  const {at,half,v}=c,{goal,side}=door
  const start=dot(sub(a.p,v.p),v.u),end=dot(sub(goal,v.p),v.u)
  const lane=side*(half+.408)
  for(const shift of [0,.46,-.46]){
    const inner=at(start+shift,lane)
    if(!walk(c,a.p,inner))continue
    if(walk(c,inner,goal))return [inner,goal]
    const stop=at(end,lane)
    if(walk(c,inner,stop)&&walk(c,stop,goal))return [inner,stop,goal]
  }
}

// Drivers use the nearer workable door. Passengers prefer the passenger
// side, even if it means taking the longer walk round the bonnet.
export function entryRoute(g,v,a=g,rider=false,driver=rider?g.board:null){
  const c=survey(g,v)
  if(Math.abs(a.y-c.s.ground(a.p,v.y))>.69)return null
  const first=rider||dot(sub(a.p,v.p),c.side)<0?-1:1
  // Old saves and scripted recoveries can start inside the parked hull.
  // There is no outside approach to animate, but a door must still open.
  const inside=c.s.solid(a.p,a.y,.31,1.72)&&!c.s.solid(a.p,a.y,.31,1.72,v.id)
  for(const side of c.p.sidecar?[rider?1:-1]:[first,-first]){
    const door=openDoor(c,side)
    if(!door)continue
    if(inside)return {...door,inside:true}
    if(walk(c,a.p,door.goal))return door
    const path=approach(c,a,door,driver)||!c.p.sidecar&&alongSill(c,a,door)
    if(path)return {...door,path}
  }
  return null
}
export function canRetrace(g,v,b){
  const c=survey(g,v)
  if(!stance(c,b.p))return false
  const door=openDoor(c,b.side)
  if(!door||dist2(b.goal,door.goal)>.025||!door.sidecar&&door.limit<(b.limit??1.18))return false
  return b.path?b.path.every(step=>walk(c,step.a,step.b)):walk(c,b.p,b.goal)
}
// A car may stop beside the opening, a shutter can close, or the driver
// can creep away. Recheck on contact and at full swing, never every frame.
export function stillClear(g,v,b,previous){
  if(!g.space||g.serverReplica)return true
  const low=Math.min(previous,b.progress),high=Math.max(previous,b.progress)
  if(!(low<.09&&high>=.09||low<.31&&high>=.31||low<.83&&high>=.83))return true
  const c=survey(g,v),door=openDoor(c,b.side)
  if(!door||dist2(b.goal,door.goal)>.036)return false
  if(door.limit<(b.limit??1.18)){
    if(Math.abs(b.angle)>door.limit)return false
    b.limit=door.limit
  }
  return true
}
export function exitPoint(v,side=1){
  const p=coachPlan(v)
  return add(add(v.p,normal(v.u),side*Math.max(1.694,p.w+.74)),v.u,p.hip[0]-.416)
}
// The wall index has no people. Never release a seat into another
// standing body, even when the ground and the door itself are clear.
export function freeLanding(g,v,q){
  const onFoot=a=>{
    if(!a?.p||dist2(a.p,q)>.67**2||a.hp<=0||a.health<=0||a.dead||a.ragdoll||a.ride||a.driving||
      a.passenger||a.car&&!a.car.board?.exit)return false
    const y=g.space.ground(q,v.y),h=a.floorY??a.y??g.space.ground(a.p,v.y)
    return Math.abs(h-y)<1.21&&g.space.cast(q,y+.82,a.p,h+.82,.09,v.id)>.995
  }
  if(onFoot(g.partner)||g.enemies?.some(onFoot)||onFoot(g.peer)||g.peers?.some(onFoot))return false
  if(g.metroParty)for(const player of g.metroParty.values())if(player!==g&&onFoot(player))return false
  if(g.raids?.actors)for(const a of g.raids.actors.values())if(onFoot(a))return false
  return true
}
function land(c,side){
  if(c.v.tumble?.rest&&side*Math.sin(c.v.tumble.angle)>.7)return null
  const door=openDoor(c,side)
  if(!door)return null
  const q=exitPoint(c.v,side)
  if(stance(c,q)&&walk(c,q,door.goal)&&freeLanding(c.g,c.v,q))return {...door,p:q}
  if(freeLanding(c.g,c.v,door.goal))return {...door,p:door.goal}
  for(const shift of [-.84,.84,-1.27,1.27]){
    const p=add(door.goal,c.v.u,shift)
    if(stance(c,p)&&walk(c,p,door.goal)&&freeLanding(c.g,c.v,p))return {...door,p}
  }
  return null
}

// Two people using one door must end in separate places. The nearer seat
// clears first and walks along the sill. The second waits inside the car.
function sharedDoor(c,door){
  for(const x of [-1.17,1.17,-.865,.865]){
    const p=add(door.goal,c.v.u,x)
    if(dist2(door.p,p)<.8**2||!stance(c,p)||!walk(c,p,door.goal)||!freeLanding(c.g,c.v,p))continue
    const first={...door,p}
    const second={...door,wait:1.46+Math.abs(x)/2.57}
    return door.side===1?{...first,rider:second}:{...second,rider:first}
  }
  return null
}
export function exitChoices(g,v,pair){
  const c=survey(g,v)
  const right=land(c,1),left=land(c,-1)
  if(!pair)return {right,left}
  return {right:right&&(left?{...right,rider:left}:sharedDoor(c,right)),left:left&&sharedDoor(c,left)}
}
export function exitRoute(g,v,{rider=false,other=false,pair=false}={}){
  const {right,left}=exitChoices(g,v,pair)
  return rider||other?left||right:right||left
}
export const hasRider=(g,v)=>g.partner?.ride===v.id||!!g.passengerOf?.(v.id)

// Only for a server-forced release or the bounded Stuck? command. Never
// return a survivor to a boarding origin that may now be a town away.
export function emergencyPoint(g,v,rider,apart){
  const {s,garage}=survey(g,v)
  const q=exitPoint(v,rider?-1:1)
  for(const dry of [true,false]){
    for(const x of [0,-1.29,1.29]){
      const spot=s.safeSpot(add(q,v.u,x),.41,dry,12,garage,v.y)
      if(spot&&(!apart||dist2(apart,spot)>.81**2))return spot
    }
  }
  return v.p.slice()
}
