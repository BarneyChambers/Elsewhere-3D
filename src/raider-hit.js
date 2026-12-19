import {capsuleDepth,pointOnRay} from './actor-ray.js'
import {clamp,dist2,dot,facing,mix,normal,sub} from './geo.js'
import {driverLean,exitHand,exitHead,exitStance,leadSide} from './driver-exit.js'
import {coachPlan} from './coach/plan.js'
import {getawayDriver,hitGetaway} from './getaway.js'
import {head,trunk,leftArm,rightArm,leftLeg,rightLeg,legs,crawling} from './injury.js'
import {raiderHeight,raiderChest,raiderDescent} from './raider-injury.js'
import {shotPower} from './fire-control.js'

const sides=[[-1,leftArm,leftLeg],[1,rightArm,rightLeg]]

// Relative metres keep the same nearest-contact test stable far from the
// origin. Positive side is the actor's right, regardless of the camera.
function silhouette(a,aim,seat,exit,minimum,now){
  const x=a.p[0]-aim.p[0],z=a.p[1]-aim.p[1],y=a.y-aim.y
  const axis=aim.axis
  if(Math.abs(x*axis[2]-z*axis[0])>.78)return
  const u=seat?[0,0]:facing(a.yaw)
  const point=(h,side=0,fwd=0)=>[x+u[0]*fwd-u[1]*side,y+h,z+u[1]*fwd+u[0]*side]
  let d=Infinity,part
  const check=(bit,p,q,r)=>{
    const t=capsuleDepth(axis,p,q,r)
    if(t<d){part=bit;d=t}
  }
  if(seat){
    const top=point(0)
    check(head,top,top,a.radius)
    check(trunk,point(a.base-a.y+.17),point(-.25),.205)
  }else{
    const down=crawling(a),limp=!!(a.missing&legs),crouched=!limp&&a.crouched
    const raised=a.state==='aim'||a.state==='warn'
    const duck=exit?.duck||0,lead=exit&&leadSide(a.seed),h=exit&&exitHead(lead,exit)
    const fall=down?raiderDescent(a,now):0
    const headReach=down?mix(.16,-.10,fall):limp?.16:crouched?.23:raised?.1:.06
    const top=h?point(h.y,h.side,h.forward):point(raiderHeight(a,now),0,headReach)
    check(head,top,top,.16)
    const chest=exit?1.21-.25*duck:raiderChest(a,now)
    const start=down&&fall<1?raiderChest(a,a.groundedAt):chest
    const hip=down?mix(start*.70,.19,fall):crouched?chest*.65:exit ? .85-.116*duck : chest*.70
    const forward=down?mix(.09,-.08,fall):limp?.09:crouched?.14:.145*duck
    check(trunk,point(hip),point(chest+.04,0,forward),down?.182:.206)
    for(const [s,arm,leg] of sides){
      if(!(a.missing&leg)){
        const knee=point(hip*.56,s*(limp?.106:.143),crouched?.23:.063+duck*.13)
        check(leg,point(hip,s*.103),knee,.113)
        check(leg,knee,point(.107,s*(limp?.109:.148)),.095)
      }
      if(a.missing&arm)continue
      const shoulder=point(chest+.11,s*.208,forward)
      let elbow,wrist
      if(down){
        // Keep the hands up at first contact. They brace beside the
        // survivor only at the end of the same fall the rig is playing.
        elbow=point(mix(start-.10,.35,fall),s*.278,mix(.15,-.124,fall))
        const grip=raised?(a.missing&rightArm?-.12:.12):s*.26
        wrist=point(mix(start+(raised?.12:-.16),.14,fall),mix(grip,s*.30,fall),
          mix(raised&&s<0?.49:.25,-.165,fall))
      }else if(a.role==='driver'){
        const hand=exit&&exitHand(s,lead===s,exit.brace)
        elbow=point(chest-.098,s*.265,.028)
        wrist=hand?point(mix(.94,hand.y+.056,duck),mix(s*.26,hand.side,duck),mix(.1,hand.forward,duck)):
          point(chest-.27,s*.26,.1)
      }else if(raised){
        // The support forearm crosses to the grip. With only the left
        // hand it takes over the trigger and the stock changes shoulders.
        const pitch=clamp((a.pitch||0)+(a.state==='warn'?.27:0),-.78,.92)
        const swap=a.missing&rightArm,reach=(s>0||swap ? .25 : .46)-(crouched?.06:0)
        elbow=point(chest-.104-.13*Math.sin(pitch),s*.276,forward+.127)
        wrist=point(chest+(crouched?.17:.14)-reach*Math.sin(pitch),swap?-.12:.12,forward+reach*Math.cos(pitch))
      }else{
        elbow=point(chest-.112,s*.268,forward+.04)
        wrist=point(chest-(s>0?.024:.122),s>0?.086:-.15,forward+(s>0?.21:.36))
      }
      check(arm,shoulder,elbow,.094)
      check(arm,elbow,wrist,.079)
    }
  }
  if(d>=minimum&&Number.isFinite(d))return {d,score:d*.031,part,contact:pointOnRay(aim,d)}
}

// Hitscan, moving projectiles and an aimed melee strike share the same
// limb gaps. A projectile can already be touching a body at the step edge.
export function raiderRay(g,a,aim,minimum=.04){
  const exit=!(a.missing&legs)&&exitStance(driverLean(g,a))
  return silhouette(a,aim,false,exit,minimum,a.poseTime??g.time)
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
    if(dist2(aim.p,a.p)>(depth+.78)**2)continue
    const hit=raiderRay(g,a,aim)
    if(hit&&hit.d<=depth)hits.push({...hit,person:actor,body:a})
  }
  if(g.traffic?.cars.size)for(const car of g.traffic.cars.values()){
    if(!car.getaway||!(car.driverHP>0))continue
    const vehicle=history?.get(car)||g.traffic.pose(car)
    if(dist2(aim.p,vehicle.p)>(range+3)**2)continue
    const body=getawayDriver(vehicle)
    const hit=silhouette(body,aim,true,null,.04)
    if(hit&&hit.d<=range&&throughCabin(vehicle,aim,hit.contact))
      hits.push({...hit,driver:car,vehicle,body})
  }
}

export function hitHuman(g,hit,id,fx){
  const {driver,person,body,part}=hit
  const distance=Math.sqrt(dist2(g.p,body.p))
  const power=shotPower(id,distance,part,false)
  let hp
  if(driver){
    hitGetaway(g,driver,power,false,{part,weapon:id})
    hp=driver.driverHP??0
    if(!g.serverReplica)g.sound('shatter',body.p,.83,body.y)
  }else{
    g.raids.hurt(person,power,{part,weapon:id,distance,from:g.p,stun:id==='fw189'?2.26:undefined})
    hp=person.hp
  }
  if(fx.serial)(fx.targets??=[]).push([(driver||person).id,Math.round(hp)])
  if(hp<=0)fx.down++
}
