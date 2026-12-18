import {add,dist,dot,facing,heading,normal,sub,turn,unit,clamp} from './geo.js'
import {hasSidecar} from './cycles/catalogue.js'
import {dismount} from './cycles/access.js'
import {boarding,tickBoard,updateBoard} from './boarding.js'
import {together} from './company.js'
import {coachPlan,driverMount} from './coach/plan.js'

function doorRoute(g,a,v){
  const route=(x,z)=>add(add(v.p,v.u,x),normal(v.u),z)
  const {doorB,w,L,seatX,sidecar}=coachPlan(v)
  const sign=sidecar?1:-1
  const goal=route(sidecar?seatX:doorB-.129,sign*Math.max(1.49,w+.62))
  if(g.space.water(goal)||g.space.solid(goal,g.space.ground(goal),.36))return
  const options=[[goal]]
  const end=Math.max(2.81,L*.5+.58)
  for(const x of [-end,end]){
    const far=route(x,sign*Math.max(1.62,w+.7)),near=route(x,-sign*Math.max(1.59,w+.69))
    options.push([near,far,goal],[far,goal])
  }
  let path,best=Infinity
  for(const points of options){
    let p=a.p,cost=0
    for(const q of points){
      if(g.space.cast(p,g.space.ground(p)+.54,q,g.space.ground(q)+.54,.323)<.995||
        g.space.cast(p,g.space.ground(p)+1.21,q,g.space.ground(q)+1.21,.323)<.995){cost=Infinity;break}
      cost+=dist(p,q);p=q
    }
    if(cost<best){path=points;best=cost}
  }
  return path
}
function begin(g,a,v,exit){
  if(hasSidecar(v))return null
  const proxy={...a,space:g.space,speed:0,camYaw:v.yaw,horde:g.horde}
  return boarding(proxy,v,exit)
}

// Use the same collision-tested passenger route as the companion. Reserve
// the actual seat immediately, then let the visible rider walk round the
// car and work the left door. A blocked route keeps the ordinary seat snap.
export function passengerBoard(g,v,exit=false,driverBoard){
  if(!v||v.tumble||hasSidecar(v)||g.horde.pressure>1)return null
  if(exit){
    const b=boarding(g,v,true)
    return b?.side===-1?b:null
  }
  const path=doorRoute(g,g,v)
  if(!path)return null
  const goal=path.at(-1)
  const b=boarding({p:goal,y:g.space.ground(goal),speed:0,yaw:g.yaw,camYaw:g.camYaw,space:g.space,horde:g.horde},v)
  if(!b)return null
  b.p=g.p.slice();b.y=g.y;b.distance=0
  const steps=[]
  let p=b.p
  for(const q of path){
    const length=dist(p,q)
    if(length>.001){
      steps.push({a:p,b:q,from:b.distance,length,yaw:heading(sub(q,p))})
      b.distance+=length
    }
    p=q
  }
  if(steps.length>1)b.path=steps
  b.travel=Math.max(.161,b.distance/2.57)
  if(driverBoard?.side===-1)b.elapsed=Math.min(0,driverBoard.elapsed-driverBoard.duration-driverBoard.travel)
  updateBoard(b,v)
  return b
}
function tick(g,a,v,dt){
  const proxy={board:a.board,vehicles:g.vehicles,sound:g.sound}
  tickBoard(proxy,{},dt)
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
      const seat=car&&driverMount(car)[0]
      const near=car?add(add(car.p,normal(car.u),-1.76),car.u,seat-.361):a.p
      a.p=hasSidecar(car)?dismount(g,car,true)||g.p.slice():g.space.safeSpot(near,.39,true,5)||g.p.slice()
      a.y=g.space.ground(a.p);a.ride=null;a.trail=[];a.speed=0
      a.velocity=[0,0];a.approach=null
      const free=car&&!car.tumble&&dot(sub(a.p,car.p),normal(car.u))<-1.19
      a.board=free?begin(g,a,car,true):null
    }
    if(a.board){
      const car=g.vehicles[a.board.id]
      if(!car||dist(car.p,g.p)>5.5||g.partner.health<=0)a.board=null
      else{tick(g,a,car,dt);return true}
    }
    return false
  }
  if(!a.ride){
    if(v.tumble||coachPlan(v).single||g.passengerOf?.(v.id))return false
    if(!together(g,9.4)||Math.abs(a.y-v.y)>1.61||g.space.cast(a.p,a.y+1,v.p,v.y+1,.129,v.id)<.985)return false
    a.ride=v.id;a.trail=[];a.attack=0;a.vault=a.support=a.descent=null;a.air=false;a.foe=null;a.board=null
    // A blocked door has no walking route. Keep this saved field JSON-safe.
    a.approach=(g.horde.pressure<2&&doorRoute(g,a,v))||null
  }
  if(Math.abs(v.v)>.54){a.approach=null;a.board=null}
  if(a.approach){
    const to=a.approach[0],d=dist(a.p,to)
    if(d>.047){
      const pace=Math.min(3.06,d/dt)
      const delta=add([0,0],unit(sub(to,a.p)),pace*dt)
      a.p=add(a.p,delta);a.velocity=delta.map(n=>n/dt)
      a.speed=pace;a.y=g.space.ground(a.p)
      a.yaw+=clamp(turn(a.yaw,heading(delta)),-dt*10,dt*10)
      return true
    }
    a.approach.shift()
    if(a.approach.length)return true
    if(!hasSidecar(v)&&g.board?.side===-1){
      a.approach.push(to);a.speed=0;a.velocity=[0,0];return true
    }
    a.approach=null;a.yaw=heading(facing(v.yaw+1.56))
    a.board=begin(g,a,v,false)
  }
  if(a.board)tick(g,a,v,dt)
  a.p=v.p.slice();a.y=v.y;a.yaw=v.yaw;a.speed=0;a.immersion=0;a.velocity=[0,0]
  return true
}

