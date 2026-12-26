import {applyDrive,replayDrive} from './vehicle-replay.js'
import {add,clamp,facing,mix,turn} from './geo.js'
import {camper,hitch} from './caravan.js'
import {roadSpeed} from './chassis.js'
import {coachPlan} from './coach/plan.js'
import {compareSeats} from './targeting.js'
import {entryRoute} from './vehicle-access.js'

// The first nearby peer may be on foot. Keep the HUD and Shift+E on the
// same eligible car even while the observer list changes order.
export function rideCandidate(g,peers){
  if(g.dead||g.health<=0||g.passenger||g.driving||g.flight||g.pilot||g.helm||g.board||g.air||g.interaction||g.descent||g.trainTrip)return null
  let selected=null,others
  for(const peer of peers){
    if(!peer.car||peer.car.trim?.occupied||peer.car.board?.exit||peer.car.board?.pickup||peer.dead||peer.passenger)continue
    const id=peer.car.id,v=g.vehicles[id]
    if(!v||g.driverOf?.(id)!==peer.role||v.parked||v.tumble||v.airborne||v.rolling||
        roadSpeed(v)>.35||Math.abs(v.spin||0)>=.25)continue
    if(!g.canReachSeat?.(v)||coachPlan(v).single||peers.some(other=>other.passenger===id))continue
    if(!selected)selected=peer
    else (others??=[selected]).push(peer)
  }
  if(!others)return selected
  others.sort((a,b)=>compareSeats(g,g.vehicles[a.car.id],g.vehicles[b.car.id]))
  // Preserve the blocked-door explanation if none of the seats can be
  // reached. A closed aisle must not hide another usable car.
  return others.find(peer=>entryRoute(g,g.vehicles[peer.car.id],g,true,peer.car.board))??others[0]
}

// The driver rig, the passenger camera and the drawbar must all use the
// same playhead. A later chassis sample must not move the trailer ahead
// of the vehicle being rendered.
function interpolateTow(g,v,left,right,t){
  const a=left.trailer,b=right.trailer,body=g.caravans[v.tow]
  if(!body||a?.id!==body.id||b?.id!==body.id)return
  body.yaw=a.yaw+turn(a.yaw,b.yaw)*t
  body.u=facing(body.yaw)
  body.p=add(hitch(v),body.u,-camper.arm)
  body.bend=turn(v.yaw,body.yaw)
  for(const key of ['y','ride','pitch','bank','v','travel','angleRate','rollRate','heaveSpeed'])
    body[key]=mix(a[key]||0,b[key]||0,t)
  g.space.reposition(body)
}

export class PassengerMotion{
  samples=[]
  receive(frame,base,reset){
    const last=this.samples.at(-1)
    if(!last||reset||base.driver!==last.base.driver||base.car.id!==last.base.car.id||
        frame.time<last.time||frame.time-last.time>.45)this.samples.length=0
    if(this.samples.length===8)this.samples.shift()
    this.samples.push({base,time:frame.time,at:Math.round(frame.time*1000)})
    this.projected=null
  }
  follow(g,peer,motion){
    const latest=this.samples.at(-1)
    if(!latest||g.passenger!==latest.base.car.id)return false
    const {base}=latest,v=g.vehicles[g.passenger]
    if(!v||peer?.car?.id!==v.id||peer.dead||base.driver&&peer.role!==base.driver)return false
    const playhead=motion.playhead
    if(motion.extrapolated>0&&base.motion?.input&&peer.stamp===latest.at&&!peer.car.board){
      // Beyond the newest sample, replay only the driver's motor input.
      // A passenger cannot steer. Stop with the ordinary peer horizon.
      const duration=Math.min(90,motion.extrapolated)
      if(this.duration!==duration||!this.projected){
        const commands=[]
        for(let remaining=duration/1000;remaining>1e-8;){
          const dt=Math.min(1/60,remaining)
          commands.push({input:base.motion.input,dt})
          remaining-=dt
        }
        this.projected=replayDrive(g,base,latest.time,commands)
        this.duration=duration
      }
      applyDrive(g,base,this.projected,false)
      peer.p=v.p.slice();peer.y=v.y;peer.yaw=v.yaw
      peer.car={...peer.car,ride:v.ride||0,pitch:v.pitch||0,bank:v.bank||0,
        trim:{...peer.car.trim,steer:v.wheelAngle||0,travel:v.travel||0,crank:v.crank}}
      peer.velocity=g.velocity.slice();peer.speed=v.v
      if(playhead>latest.at+90){
        g.speed=peer.speed=0
        g.velocity=peer.velocity=[0,0]
      }
      return true
    }
    const car=peer.car
    v.p=(car.p||peer.p).slice();v.y=car.y??peer.y;v.yaw=car.yaw??peer.yaw;v.u=facing(v.yaw)
    v.v=peer.speed;v.ride=car.ride||0;v.springY=v.y+v.ride
    v.pitch=car.pitch||0;v.bank=car.bank||0
    v.travel=car.trim?.travel||0;v.wheelAngle=car.trim?.steer||0
    g.p=v.p.slice();g.y=v.y;g.yaw=v.yaw
    g.velocity=peer.velocity?.slice()||[v.u[0]*v.v,v.u[1]*v.v]
    g.speed=Math.hypot(...g.velocity)
    v.lateral=g.velocity[1]*v.u[0]-g.velocity[0]*v.u[1]
    g.space.reposition(v)
    let i=0
    while(i+1<this.samples.length&&this.samples[i+1].at<=playhead)i++
    const a=this.samples[i],b=this.samples[i+1]||a
    const t=a.at===b.at?0:clamp((playhead-a.at)/(b.at-a.at))
    if(v.tow)interpolateTow(g,v,a.base,b.base,t)
    return true
  }
}
