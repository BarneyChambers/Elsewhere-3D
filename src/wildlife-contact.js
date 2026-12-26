import {add,clamp,cross,dist2,dot,facing,lerp,mix,normal,sub,turn} from './geo.js'
import {animalBody} from './cattle.js'
import {carSpec} from './range.js'
import {infectedWear} from './vehicle-contact.js'

// Clip the relative sweep against both pairs of oriented faces. Long
// animals crossing the lane can touch the bumper with just their head.
// Project both poses so a turning car and moving herd share one time line.
export function sweepAnimal(car,a,p=a.p,y=a.y,yaw=a.yaw){
  if(!car.approach)return segment(car,a,p,y,yaw)
  const {cut,approach}=car
  const mid={kind:a.kind,size:a.size,p:lerp(p,a.p,cut),y:mix(y,a.y,cut),yaw:yaw+turn(yaw,a.yaw)*cut}
  const first=segment(approach,mid,p,y,yaw)
  if(first)first.t*=cut
  if(first||cut===1)return first
  const second=segment(car,a,mid.p,mid.y,mid.yaw)
  if(second)second.t=cut+(1-cut)*second.t
  return second
}
function segment(car,a,p,y,yaw){
  const b=animalBody[a.kind],half=(b.front+b.rear)*a.size*.5
  const shift=(b.front-b.rear)*a.size*.5,width=b.width*a.size
  const u=facing(a.yaw),u0=facing(yaw)
  const d=sub(add(a.p,u,shift),car.p),d0=sub(add(p,u0,shift),car.from)
  let enter=0,exit=1,nearest=-Infinity,n,push
  function axis(axis0,axis){
    const reach=(f,v)=>Math.abs(dot(f,v)),side=(f,v)=>Math.abs(cross(f,v))
    const span=(q,v,f)=>car.bumper*reach(q,v)+car.projected*side(q,v)+half*reach(q,f)+width*side(q,f)
    const r0=span(axis0,car.axis,u0),r=span(axis,car.u,u)
    const x0=dot(d0,axis0),x=dot(d,axis)
    for(let sign=-1;sign<=1;sign+=2){
      const start=x0*sign-r0,end=x*sign-r
      if(start>0&&end>0)return false
      if(end>0)exit=Math.min(exit,start/(start-end))
      const t=start>0?start/(start-end):0
      if(t>enter||!enter&&start>nearest){
        enter=t;nearest=start;push=-end
        n=sign>0?axis:[-axis[0],-axis[1]]
      }
    }
    return enter<=exit
  }
  if(!axis(car.axis,car.u)||!axis(normal(car.axis),normal(car.u))||
    !axis(u0,u)||!axis(normal(u0),normal(u)))return
  // Along the horizontal overlap the deck and the roof are piecewise
  // linear. Split only at changes of slope. A bird can clear the bonnet
  // but meet the windscreen, or descend while over a moving roof.
  const x0=dot(d0,car.axis),x1=dot(d,car.u),z0=cross(car.axis,d0),z1=cross(car.u,d)
  const sample=t=>{
    const x=clamp(mix(x0,x1,t),-car.bumper,car.bumper)
    const z=clamp(mix(z0,z1,t),-car.projected,car.projected)
    const floor=car.y-car.travel.y*(1-t)+x*car.front.y+(car.capsized?0:z*car.side.y)
    const height=mix(y,a.y,t)-floor
    return {x,z,floor,top:car.roofAt(x)+.02-height,bottom:height+b.height*a.size+.06}
  }
  let at=sample(enter)
  if(!Number.isFinite(at.top))return
  if(at.top<0||at.bottom<0){
    const above=at.top<0,steps=[exit]
    const split=t=>{if(t>enter&&t<exit)steps.push(t)}
    for(const edge of [-car.bumper,car.bumper])split((edge-x0)/(x1-x0))
    for(const edge of [-car.projected,car.projected])split((edge-z0)/(z1-z0))
    for(const [edge] of car.profile)split((edge-x0)/(x1-x0))
    steps.sort((a,b)=>a-b)
    let left=enter,found=false
    for(const right of steps){
      const end=sample(right)
      const k=at.top<0?'top':'bottom'
      if(end[k]>=0){
        enter=mix(left,right,-at[k]/(end[k]-at[k]))
        at=sample(enter)
        found=true
        break
      }
      left=right;at=end
    }
    if(!found)return
    if(above&&car.speed>0){
      const v=normal(car.u)
      n=add([car.u[0]*car.v/car.speed,car.u[1]*car.v/car.speed],v,car.lateral/car.speed)
      push=0
    }
  }
  const {x,z,floor}=at
  const speed=dot(n,car.u)*(car.v-car.spin*z)+cross(car.u,n)*(car.lateral+car.spin*x)
  if(speed<=.01)return
  return {n,push,speed,t:enter,floor}
}

function collide(g,car,a,dt,p,y,yaw){
  if(!car||!car.approach&&car.speed<.01&&Math.abs(car.spin)<.01)return
  const speedBound=Math.max(car.speed,car.approach?.speed||0)
  if(dist2(car.p,p)>(Math.max(5.6,car.length+2.7)+speedBound*dt+Math.hypot(p[0]-a.p[0],p[1]-a.p[1]))**2)return
  const hit=sweepAnimal(car,a,p,y,yaw)
  if(!hit)return
  const {n,push,speed,t,floor}=hit,b=animalBody[a.kind]
  const from=car.positionAt(t),to=lerp(p,a.p,t)
  if(g.space.cast(from,floor+.69,to,mix(y,a.y,t)+.49*b.height*a.size,.035,car.id)<.995)return
  const v=g.vehicles[car===g.horde.contacts.trailer?g.driving:car.id]||g.wreckage[car.id]
  if(!v)return
  const strike=speed>=3.4&&!(a.impactUntil>g.time)
  const travel=strike?clamp(.11*speed,.45,2.9):Math.max(0,push)+.003
  const q=g.space.move(a.p,[n[0]*travel,n[1]*travel],a.y,b.width*a.size,b.height*a.size,car.id)
  const ground=g.space.height(q)
  if(Math.abs(ground-(a.y-a.air))<.19+.51*travel&&!g.space.water(q)&&!g.space.room(q)){
    a.p=q;a.y=ground+a.air
  }
  if(!strike){
    if(a.impactUntil>g.time)a.impactUntil=g.time+.72
    return from
  }
  a.impactUntil=g.time+.72
  const kg=b.kg*a.size**3,loss=kg/(carSpec(v).kg+kg)
  const wear=infectedWear(v,speed)*(kg/80)**.68
  v.v*=1-loss
  if(v.lateral)v.lateral*=1-loss
  if(v.id===g.driving){
    g.damageCar(wear)
    g.speed=Math.hypot(v.v,v.lateral||0)
    g.velocity=add([v.u[0]*v.v,v.u[1]*v.v],normal(v.u),v.lateral||0)
  }else if(!v.wreck)v.hp=Math.max(0,v.hp-wear)
  g.sound('runover',to,clamp(.17+Math.sqrt(kg)*speed*.004,.18,.97))
  g.wildlife.strike(g,a,(speed-2.5)*14,from,{p:to,y:mix(y,a.y,t)})
  return from
}

export function vehicleAnimal(g,a,dt,p,y,yaw){
  const c=g.horde.contacts
  const from=collide(g,c.car,a,dt,p,y,yaw)||collide(g,c.trailer,a,dt,p,y,yaw)
  if(from)return from
  if(c.loose)for(const h of c.loose){
    const struck=collide(g,h,a,dt,p,y,yaw)
    if(struck)return struck
  }
}
