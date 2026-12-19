import {capsuleDepth,pointOnRay} from './actor-ray.js'
import {dist2,dot,facing,mix,normal,sub} from './geo.js'
import {driverLean,exitHand,exitHead,exitStance,leadSide} from './driver-exit.js'
import {coachPlan} from './coach/plan.js'
import {getawayDriver,hitGetaway} from './getaway.js'
import {head,trunk} from './injury.js'
import {shotPower} from './fire-control.js'

// Match the standing rig in metres. Distinct legs allow a clear shot
// between them. A downed human never absorbs another shot.
function silhouette(a,aim,seat,exit){
  const x=a.p[0]-aim.p[0],z=a.p[1]-aim.p[1],y=a.y-aim.y
  const axis=aim.axis
  if(Math.abs(x*axis[2]-z*axis[0])>.65)return
  const u=seat?[0,0]:facing(a.yaw)
  const point=(h,side=0,fwd=0)=>[x+u[0]*fwd-u[1]*side,y+h,z+u[1]*fwd+u[0]*side]
  const duck=exit?.duck||0,lead=exit&&leadSide(a.seed),h=exit&&exitHead(lead,exit)
  const top=h?point(h.y,h.side,h.forward):point(seat?0:1.59,0,.055)
  const crown=capsuleDepth(axis,top,top,seat?a.radius:.172)
  let body=seat?capsuleDepth(axis,point(a.base-a.y+.17),point(-.25),.205):
    capsuleDepth(axis,point(.86-.116*duck),point(1.245-.284*duck,0,.154*duck),.225)
  if(!seat){
    for(const s of [-1,1]){
      const hand=exit&&exitHand(s,lead===s,exit.brace)
      const wrist=hand?point(mix(.94,hand.y+.056,duck),mix(s*.26,hand.side,duck),mix(.1,hand.forward,duck)):point(.94,s*.26,.1)
      body=Math.min(body,capsuleDepth(axis,point(.12,s*.148),point(.83-.116*duck,s*.11),.118),
        capsuleDepth(axis,wrist,point(1.31-.284*duck,s*.215,.145*duck),.107))
    }
  }
  const d=Math.min(crown,body)
  if(d>=.04&&Number.isFinite(d))return {d,score:d*.031,part:crown<=body?head:trunk,contact:pointOnRay(aim,d)}
}

function local(v,point){
  const delta=sub(point.p,v.p)
  const forward=dot(delta,v.u),side=dot(delta,normal(v.u)),height=point.y-v.y-(v.ride||0)
  const pitch=v.pitch||0,bank=v.bank||0
  const up=height*Math.cos(pitch)-forward*Math.sin(pitch)
  return [forward*Math.cos(pitch)+height*Math.sin(pitch),up*Math.cos(bank)+side*Math.sin(bank),
    side*Math.cos(bank)-up*Math.sin(bank)]
}

// Collision decks are opaque boxes. Permit a driver hit only where the
// shot actually enters the glazed band of this cabin, not through a wheel,
// door skin or roof. Retain every other deck, wall and window in both rays.
export function throughCabin(v,from,to){
  const plan=coachPlan(v),a=local(v,from),b=local(v,to)
  let t=1
  for(const axis of [0,2]){
    const d=a[axis]-b[axis]
    if(Math.abs(d)<1e-7)continue
    const edge=axis===0?(d>0?plan.doorA+.21:plan.doorB-.52):Math.sign(d)*plan.glassW
    t=Math.min(t,(edge-b[axis])/d)
  }
  const y=b[1]+t*(a[1]-b[1])
  return t>=0&&y>=plan.sill-.035&&y<=plan.roof-.038
}

export function humansInView(g,aim,depth,range,hits,history){
  if(g.raids?.actors.size)for(const actor of g.raids.actors.values()){
    if(actor.hp<=0)continue
    const a=history?.get(actor)||actor
    if(dist2(aim.p,a.p)>(depth+.65)**2)continue
    const hit=silhouette(a,aim,false,exitStance(driverLean(g,a)))
    if(hit&&hit.d<=depth)hits.push({...hit,person:actor,body:a})
  }
  if(g.traffic?.cars.size)for(const car of g.traffic.cars.values()){
    if(!car.getaway||!(car.driverHP>0))continue
    const vehicle=history?.get(car)||g.traffic.pose(car)
    if(dist2(aim.p,vehicle.p)>(range+3)**2)continue
    const body=getawayDriver(vehicle)
    const hit=silhouette(body,aim,true)
    if(hit&&hit.d<=range&&throughCabin(vehicle,aim,hit.contact))
      hits.push({...hit,driver:car,vehicle,body})
  }
}

export function hitHuman(g,hit,id,fx){
  const {driver,person,body,part}=hit
  const power=shotPower(id,Math.sqrt(dist2(g.p,body.p)),part,false)
  let hp
  if(driver){
    hitGetaway(g,driver,power)
    hp=driver.driverHP??0
    if(!g.serverReplica)g.sound('shatter',body.p,.83,body.y)
  }else{
    g.raids.hurt(person,power,{part:part===head?'head':'body',from:g.p,stun:id==='fw189'?2.26:undefined})
    hp=person.hp
  }
  if(fx.serial)(fx.targets??=[]).push([(driver||person).id,Math.round(hp)])
  if(hp<=0)fx.down++
}
