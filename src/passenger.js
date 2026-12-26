import {add,dist,dot,facing,heading,normal,sub,turn,unit,clamp} from './geo.js'
import {hasSidecar} from './cycles/catalogue.js'
import {dismount} from './cycles/access.js'
import {boarding,tickBoard,updateBoard} from './boarding.js'
import {resetCompanionMotion,together} from './company.js'
import {coachPlan} from './coach/plan.js'
import {emergencyPoint,entryRoute,exitRoute} from './vehicle-access.js'

function begin(g,a,v,exit,route){
  const proxy={...a,space:g.space,speed:0,camYaw:v.yaw,horde:g.horde}
  return boarding(proxy,v,exit,route??entryRoute(g,v,a,true),true)
}

// Keep seat authority immediate. If both need the same door, wait for
// the other person to clear it before starting the approach.
export function passengerBoard(g,v,exit=false,driverBoard,route){
  if(!v||v.tumble||g.horde.pressure>1)return null
  const door=route?.goal?route:entryRoute(g,v,g,true)
  const b=boarding(g,v,exit,door,true)
  if(!b||exit||driverBoard?.side!==b.side)return b
  b.elapsed=Math.min(0,driverBoard.elapsed-driverBoard.duration-driverBoard.travel)
  updateBoard(b,v)
  return b
}

// Release in the same simulation turn as the driver. A save taken before
// the companion tick must not retain a phantom passenger on a parked car.
export function leavePartnerSeat(g,v,door){
  const a=g.partner
  if(!a||a.ride!==v.id)return
  const walking=!!a.approach
  a.ride=a.approach=a.board=null
  a.velocity=[0,0];a.trail=[];a.speed=0
  if(walking&&!g.space.solid(a.p,a.y,.31,1.72)&&dist(a.p,g.p)>.76)return
  const bike=hasSidecar(v)
  a.p=door?.p??(bike?dismount(g,v,true,null,g.p):null)??emergencyPoint(g,v,true,g.p)
  a.y=g.space.ground(a.p,v.y)
  if(door&&!bike&&!v.tumble)a.board=begin(g,a,v,true,door)
}
function tick(g,a,v,dt){
  const proxy={board:a.board,vehicles:g.vehicles,sound:g.sound,space:g.space}
  tickBoard(proxy,{},dt,g)
  a.board=proxy.board
  if(!a.board&&!a.ride)a.yaw=v.yaw-Math.PI*.5
}

// Don't force the player to wait for a companion before accelerating.
// With a parked car and a clear route, go round to the passenger side,
// use that door independently, then anchor both feet in the other well.
export function boardingPartner(g,a,dt){
  const v=g.vehicles[g.driving]
  if(!v){
    if(a.ride){
      const car=g.vehicles[a.ride]
      if(car)leavePartnerSeat(g,car,hasSidecar(car)?null:exitRoute(g,car,{rider:true}))
      else{a.ride=a.board=a.approach=null;a.trail=[]}
    }
    if(a.board){
      const car=g.vehicles[a.board.id]
      if(!car||dist(car.p,g.p)>5.5||g.partner.health<=0)a.board=null
      else{tick(g,a,car,dt);return true}
    }
    return false
  }
  const moving=Math.hypot(v.v||0,v.lateral||0)>.54||Math.abs(v.spin||0)>.46
  if(!a.ride){
    // The motor runs before the follower. Preserve the first departure
    // tick from rest, even if pressure skipped the driver's door pose.
    // Passing somebody at speed isn't a fresh boarding opportunity.
    const leaving=g.board?.id===v.id&&!g.board.exit||g.roadClock?.v===v&&g.roadClock.speed<.15
    if(moving&&!leaving||a.vault||a.descent||a.air||a.stagger>0||a.immersion>.34)return false
    if(v.tumble||coachPlan(v).single||g.passengerOf?.(v.id))return false
    if(!together(g,9.4)||Math.abs(a.y-v.y)>1.61||g.space.cast(a.p,a.y+1,v.p,v.y+1,.129,v.id)<.985)return false
    const door=entryRoute(g,v,a,true)
    if(!door)return false
    resetCompanionMotion(a)
    a.ride=v.id
    a.approach=g.horde.pressure>=2||door.inside?null:door.path??[door.goal]
  }
  if(moving){a.approach=null;a.board=null}
  if(a.approach){
    const to=a.approach[0],d=dist(a.p,to)
    const side=Math.sign(dot(sub(to,v.p),normal(v.u)))
    if(a.approach.length===1&&d<1.08&&g.board?.side===side&&!hasSidecar(v)){
      a.speed=0;a.velocity=[0,0];return true
    }
    if(d>.047){
      const pace=Math.min(3.06,d/dt)
      const delta=add([0,0],unit(sub(to,a.p)),pace*dt)
      const next=add(a.p,delta),y=g.space.ground(next,v.y)
      // Traffic and shutters can close the aisle after it was selected.
      // Give the seat back and let the ordinary follower find another way.
      if(!g.space.get(next)||g.space.water(next,y)||Math.abs(y-a.y)>.35||g.space.solid(next,y,.29,1.72)){
        a.ride=a.approach=null;a.speed=0;a.velocity=[0,0];return false
      }
      a.p=next;a.velocity=delta.map(n=>n/dt)
      a.speed=pace;a.y=y
      a.yaw+=clamp(turn(a.yaw,heading(delta)),-dt*10,dt*10)
      return true
    }
    a.approach.shift()
    if(a.approach.length)return true
    a.approach=null;a.yaw=heading(facing(v.yaw-side*1.56))
    a.board=begin(g,a,v,false)
  }
  if(a.board)tick(g,a,v,dt)
  a.p=v.p.slice();a.y=v.y;a.yaw=v.yaw;a.speed=0;a.immersion=0;a.velocity=[0,0]
  return true
}

