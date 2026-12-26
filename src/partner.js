import {RUN_SPEED,CROUCH_RUN_SPEED} from './pace.js'
import {add,clamp,decay,dist,dist2,dot,facing,heading,lerp,normal,segDist2,sub,turn,unit} from './geo.js'
import {onFlight} from './stair-frame.js'
import {boardingPartner} from './passenger.js'
import {quietPost,settle} from './company.js'
import {tickRound} from './last-round.js'
import {tickFirstLight} from './first-light.js'
import {tickTicket} from './crew/ticket.js'
import {endWatch} from './crew/passbook.js'
import {meeting,stopMeeting} from './crew/meet-record.js'
import {meetingStep,pauseMeeting} from './crew/meet-order.js'
import {meetingRules} from './crew/meet-story.js'
import {depthAt} from './swim.js'
import {groundStep} from './ground-motion.js'
import {planVault,planStep,travelFrame} from './traversal.js'
import {deckMove,deckFloor,dropFrame} from './mantle.js'
import {companionStep} from './action-noise.js'
import {impactNoise} from './impact-noise.js'
import {crawling,heightOf} from './injury.js'

// Keep short, height-aware breadcrumbs on the survivor's *actual* trail.
// This makes a sharp turn through a doorway or a stair landing replayable
// without running a general path search per frame. Cut a corner only after
// checking both boot and chest height. Never step through a closed door.
const radius=.29
function visible(g,a,q,y,r=radius){
  return Math.abs(a.y-y)<1.32&&g.space.cast(a.p,a.y+.419,q,y+.419,r)>.995&&
    g.space.cast(a.p,a.y+1.16,q,y+1.16,r)>.995
}
// A waiting contact can take one step out of the player's path. The
// address remains the anchor, including across a save in mid-stride.
// Never move a post, push a player sideways, or step into a traffic lane.
function yieldAtPost(g,a,dt,d){
  const post=a.post?.p
  if(!post||dt<=0||g.serverReplica||g.talking||a.travel||a.stagger>0||g.flight||g.driving)return
  const away=dist2(a.p,post)
  if(away>.85**2||!away&&d>3)return
  const space=g.space
  let target
  if(dist2(g.p,post)>2.65**2){
    if(away)target=post
  }else if(g.speed>.75&&Math.abs(g.y-a.y)<.71&&!g.air&&!g.support){
    const dir=unit(g.velocity),side=normal(dir),line=sub(post,g.p)
    const along=dot(dir,line),across=dot(side,line)
    if(along<=0||along>(.54+g.speed*.32)||Math.abs(across)>.63||
      !visible(g,a,g.p,g.y,.08))return
    const shift=Math.abs(across)>.06?Math.sign(across):-(g.shoulder||1)
    for(const sign of [shift,-shift]){
      if(sign!==shift&&Math.abs(across)>.18)break
      const q=add(post,side,clamp(sign*.81-across,-.84,.84))
      if(!space.get(q)||space.room(q)||space.water(q))continue
      const y=space.ground(q,a.y)
      if(Math.abs(y-a.y)>.22||space.solid(q,y,.31,1.84)||!quietPost(g,q,y)||!visible(g,a,q,y))continue
      target=q
      break
    }
  }
  if(!target)return
  const distance=dist(a.p,target)
  if(distance<1e-6){
    if(target===post&&distance)a.p=target.slice()
    return
  }
  const step=Math.min(1,(target===post?1.37:3.13)*dt/distance)
  const delta=add([0,0],sub(target,a.p),step)
  const p=space.move(a.p,delta,a.y,.29,1.74)
  const y=space.ground(p,a.y)
  if(dist2(p,post)>.85**2||Math.abs(y-a.y)>.22||space.water(p)||!quietPost(g,p,y))return
  groundStep(a,a.p,p,delta)
  a.velocity=sub(p,a.p).map(k=>k/dt)
  a.speed=Math.hypot(...a.velocity)
  a.p=p;a.y=y
}
// Broad objects take a standing mantle. A roof also has to reserve a
// landing beside the survivor, so use its occupied-deck check.
function crossing(s,p,y,u,support,avoid){
  if(!support&&s.tops.size){
    const plan=planStep({space:s,p,y,room:s.room(p,y)},u)
    if(!plan?.support)return plan
  }
  return planVault(s,p,y,u,support,avoid)
}
// Try the nearer side first, always checking a second complete crossing
// from that position. Narrow obstacles keep the original takeoff.
function takeoff(s,a,v){
  if(v.kind==='fence'||v.kind==='vault'||v.prop){
    const side=normal(v.u),first=Math.sign(dot(side,sub(a.p,v.start)))||1
    for(const sign of [first,-first]){
      const p=add(v.start,side,.86*sign)
      if(!s.get(p)||s.water(p,v.y))continue
      const y=s.ground(p,v.y)
      if(Math.abs(y-v.y)>.29||s.solid(p,y,radius,1.65)||
        s.cast(v.start,v.y+.48,p,y+.48,radius)<.995)continue
      const plan=crossing(s,p,y,v.u)
      if(plan?.kind===v.kind&&!!plan.prop===!!v.prop&&Math.abs(plan.floor-v.floor)<.36&&dist2(plan.land,v.land)<1.32**2)
        return {p,y,over:v.u}
    }
  }
  return {p:v.start,y:v.y,over:v.u}
}
function record(g,a){
  const last=a.trail.at(-1)
  if(g.vault){
    if(!last?.over&&!a.vault)a.trail.push(takeoff(g.space,a,g.vault))
  }else if(!g.air&&(!last||dist2(last.p,g.p)>.237**2)){
    a.trail.push({p:g.p.slice(),y:g.y})
  }
  if(a.trail.length>320)a.trail.splice(0,a.trail.length-320)
}
// A bridge or bend in a river can leave two dry spots with water
// between. Check the route as well as the new shoulder position.
function dry(s,a,q){
  const steps=Math.ceil(dist(a.p,q)/.43)
  for(let i=1;i<steps;i++)if(s.water(lerp(a.p,q,i/steps),a.y))return false
  return true
}
function exposedLane(g,a,p){
  for(const z of g.enemies){
    if(z.hp<=0||dist2(z.p,a.p)>5**2||segDist2(z.p,a.p,p)>1.81**2)continue
    const y=z.floorY??g.space.height(z.p)
    if(Math.abs(y-a.y)<1&&g.space.cast(a.p,a.y+.83,z.p,y+heightOf(z),.09)>.99)return true
  }
  return false
}
// The player may double back immediately at a landing. Make room on
// the current tread instead of chasing the new direction through them.
function stepAside(g,a){
  const u=unit(g.velocity),side=normal(u),offset=sub(a.p,g.p)
  const across=dot(side,offset),along=dot(u,offset)
  if(along<-.12||along>.68+g.speed*.36||Math.abs(across)>.61)return
  const moving=dot(a.velocity,side)
  const sign=Math.abs(across)>.12?Math.sign(across):Math.abs(moving)>.24?Math.sign(moving):-(g.shoulder||1)
  const s=g.space
  for(const reach of [.72,.56,.43,.32])for(const dir of [sign,-sign]){
    if(dir!==sign&&(Math.abs(across)>.29||along<.58)||reach<Math.abs(across))continue
    const p=add(a.p,side,dir*reach-across)
    if(!s.get(p)||s.water(p,a.y))continue
    const y=s.ground(p,a.y)
    if(Math.abs(y-a.y)<.34&&!s.solid(p,y,radius,1.65)&&visible(g,a,p,y))return {p,stop:0}
  }
}
// Follow the line of travel, even when aiming sideways or backing up.
// Keep a side through minor steering corrections. On a reversal, take
// the side already underfoot instead of running through the leader.
function formation(g,a){
  const forward=g.velocity&&dot(g.velocity,g.velocity)>.16?unit(g.velocity):facing(g.yaw)
  const right=normal(forward),offset=sub(a.p,g.p),lateral=dot(right,offset)
  let side=a.side||(Math.abs(lateral)>.38?Math.sign(lateral):-(g.shoulder||1))
  if(lateral*side<-.67&&dot(forward,offset)>-.7)side=-side
  const back=add(g.p,forward,-.76)
  for(let i=0;i<4;i++){
    const sign=i%2?-side:side
    const p=add(back,right,sign*(i<2?1.51:.71))
    // Fold in before the jamb. A clear point on this side of a doorway
    // does not mean there's room for the next stride through it.
    const ahead=add(p,forward,1.48+g.speed*.19),s=g.space
    if(segDist2(g.p,a.p,p)<.56**2||!s.get(p)||s.water(p,a.y)||s.room(p)||
      !s.get(ahead)||s.water(ahead,a.y)||s.room(ahead))continue
    const y=s.ground(p,a.y),h=s.ground(ahead,y)
    if(Math.abs(h-y)>.78||!visible(g,a,p,y)||s.cast(p,y+.51,ahead,h+.51,radius)<.995||
      !dry(s,a,p)||g.crouch&&exposedLane(g,a,ahead))continue
    a.side=sign
    return {p,stop:.16}
  }
}
function pursue(g,a,d,room,well){
  const trail=a.trail
  const inside=room||g.room
  const spiral=inside?.stairs?.kind==='wind'
  const spacing=well?.89:1.31
  if(a.support&&a.support!==g.support&&!g.vault)return {p:g.p,stop:.03}
  const direct=a.support===g.support||!a.support&&!g.support
  const ashore=!a.support&&!inside&&!a.immersion&&!g.swimming
  const clear=direct&&d<11&&(!spiral||Math.abs(a.y-g.y)<.72)&&visible(g,a,g.p,g.y)&&
    (!ashore||dry(g.space,a,g.p))
  if(clear){
    if(trail.length>12)trail.splice(0,trail.length-12)
    // The usual two-metre following distance can strand a swimmer just
    // off the bank even after the leader has stepped out of the water.
    if(a.immersion>.34&&!g.swimming&&!g.air&&!g.vault)return {p:g.p,stop:.56}
    if(d<2.34&&g.speed>.62&&Math.abs(g.y-a.y)<.63&&!g.swimming&&!g.air&&!a.immersion&&!a.support){
      const aside=stepAside(g,a)
      if(aside)return aside
    }
    if(ashore&&g.speed>.44&&!g.seat){
      const place=formation(g,a)
      if(place)return place
    }
    if(d<.93&&Math.abs(g.y-a.y)<.71&&!inside?.stairs&&!a.support&&!a.immersion){
      const u=d>.01?unit(sub(a.p,g.p)):normal(facing(g.yaw))
      for(const side of [0,1,-1]){
        const p=side?add(a.p,normal(u),side):add(g.p,u,1.11)
        const s=g.space
        if(!s.get(p)||s.water(p,a.y)||!dry(s,a,p))continue
        const y=s.ground(p,a.y)
        if(Math.abs(y-a.y)<.49&&visible(g,a,p,y))return {p,stop:.14}
      }
    }
    return {p:g.p,stop:inside||g.speed>.44&&!g.swimming?spacing:2.16}
  }
  // Never skip a landing by projecting across a different level.
  let until=Math.min(30,trail.length-1)
  for(let i=0;i<until;i++)if(trail[i].over)until=i
  for(let i=until;i>=0;i--){
    const t=trail[i]
    const distance=dist2(t.p,a.p)
    if(distance>9**2||spiral&&Math.abs(a.y-t.y)>.72)continue
    // At the round end of a stair divider the ray can start inside the
    // padded end cap. Let the actual walking capsule verify a short leg.
    if(!visible(g,a,t.p,t.y)&&!(i===0&&!a.support&&distance<1.57**2&&Math.abs(a.y-t.y)<1.16&&
      Math.abs(g.space.ground(t.p,a.y)-t.y)<.41&&
      dist2(g.space.move(a.p,sub(t.p,a.p),a.y,radius,1.65),t.p)<.012**2))continue
    if(ashore&&!g.space.water(t.p,t.y)&&!dry(g.space,a,t.p))continue
    if(i>0)trail.splice(0,i)
    if(distance<.14**2){
      if(t.over&&!a.air){
        // Reserve the leader's landing even while they're still in the
        // air. On a narrow crossing wait for them to clear it.
        const land=g.vault?.land||g.p
        const vault=crossing(g.space,a.p,a.y,t.over,a.support,land)
        if(vault&&dist2(vault.land,land)>.57**2){a.vault=vault;trail.shift();return}
      }else if(!t.over&&trail.length>1)trail.shift()
      // The retained trail now starts at zero. Earlier indices no longer
      // refer to the same points, especially if a door just shut.
      return
    }
    const stop=t.over||Math.abs(t.y-g.y)>1.14?.055:Math.max(.055,spacing-dist(t.p,g.p))
    return {p:t.p,stop}
  }
  const u=g.horde.flow
  if(!a.immersion&&!room?.level&&d<64){
    // Observing an infected doesn't imply this seat owns its simulation
    // or has a current field. Refresh on demand, including reopened doors.
    u.update(g)
    const delta=u.toward(a.p,g,a.y,undefined,g.p)
    if(delta)return {p:add(a.p,delta,1),stop:.1}
  }
}
// A wind-up belongs to one living actor. A load can restore the animation
// and cooldown, but never authorises a hit on the nearest replacement.
const swings=new WeakMap()
function enemy(g,a){
  const committed=a.attack>0&&swings.get(a)
  const near=a.follow&&!g.driving&&dist2(g.p,a.p)<7**2
  let target=null,best=(near?3.68:1.82)**2
  for(const z of g.enemies){
    if(z.hp<=0||z.dormant||z.vault||z.descent||committed&&z!==committed||
      (a.support||z.support)&&a.support!==z.support)continue
    const d=dist2(a.p,z.p)
    if(d>=best)continue
    // Keep a crouching pair quiet around an unaware listener or a lure.
    // An imminent bite or a confirmed chase still warrants intervention.
    if(!committed&&a.follow&&g.crouch&&d>1.59**2&&!z.attack&&
      (z.decoy||!z.see&&!z.force))continue
    const y=z.floorY??g.space.height(z.p)
    if(Math.abs(a.y-y)>(crawling(z)?.52:1)||g.space.cast(a.p,a.y+1,z.p,y+heightOf(z),.182)<.99||
      d>1.62**2&&g.effects.obscured(a.p,z.p,y))continue
    target=z;best=d
  }
  return target
}
function stopGuard(a){
  swings.delete(a)
  a.attack=a.speed=a.stuck=0
  a.foe=null
  if(a.velocity?.[0]||a.velocity?.[1])a.velocity=[0,0]
}
export function wound(g,a){
  if(g.serverReplica||a.shield>g.time||a.health<=0||a.ride||g.helm?.crew||g.pilot?.crew)return
  a.health=Math.max(0,a.health-14)
  stopGuard(a)
  a.shield=g.time+1.38;a.stagger=.46
  g.sound('hit',a.p,.74,a.y)
  impactNoise(g,a.p,a.y,7,{world:true})
  if(a.health<=0){
    stopMeeting(a)
    a.wait=0;a.board=null
    a.follow=false;a.trail=[]
    endWatch(g,a)
    g.log(a.name+' is down. Bring a bandage.')
    g.message(a.name+' needs a bandage',6)
  }else if(meeting(a))pauseMeeting(g,a,'hurt')
}
function defend(g,a,z,dt){
  if(a.attack>0){
    const f=a.attack
    a.attack=Math.max(0,f-dt*1.82)
    if(z&&swings.get(a)===z&&f>.64&&a.attack<=.64&&dist2(z.p,a.p)<1.82**2&&
      Math.abs(turn(a.yaw,heading(sub(z.p,a.p))))<1.16){
      const hp=z.hp
      g.horde.hurt(z,37,.93,a)
      if(hp>z.hp)impactNoise(g,z.p,z.floorY??g.space.height(z.p),z.hp>0?8:12,{world:true})
    }
    if(!a.attack)swings.delete(a)
  }
  a.wait=Math.max(0,a.wait-dt)
  if(!z)return
  const d=dist(z.p,a.p)
  if(!a.wait&&!a.attack&&!a.stagger&&d<1.54&&Math.abs(turn(a.yaw,heading(sub(z.p,a.p))))<.79){
    swings.set(a,z)
    a.attack=1;a.wait=1.31
  }
  // A watch keeps its position even as new threats pass.
  const hold=!a.follow||g.driving||g.space.water(z.p,a.y)||!dry(g.space,a,z.p)
  return {p:z.p,stop:hold?d:1.01}
}
function groundPartner(g,a,dt,previous=a.p){
  if(a.support){
    a.immersion=0
    a.y=deckFloor(g.space,a)
  }else{
    // Continue the bank transition when the last stride ended on land.
    // A dry stance must not retain a swimmer's interaction restrictions.
    if(a.speed>.001||a.immersion||g.tick%12===0){
      a.immersion=decay(a.immersion,depthAt(g.space,a.p,a.y),24,dt)
      if(a.immersion<.002)a.immersion=0
      a.damp=Math.min(1,Math.max(a.damp,a.immersion*1.62))
    }
    // Keep both feet on the same broad top as the survivor. Apply
    // gravity only after stepping off its rim, not on a stair tread.
    const s=g.space
    let floor=s.ground(a.p,a.y)-a.immersion*.89
    if(a.y>floor+.024)floor=Math.max(floor,s.topAt(a.p,a.y+.024,radius))
    if(!a.air&&!a.immersion&&a.y-floor>.23&&s.topAt(previous,a.y+.024,radius)>floor+.2){
      a.air=true;a.vertical=0
    }
    if(a.air){
      a.vertical=(a.vertical||0)-12.25*dt
      a.y=Math.max(floor,a.y+a.vertical*dt)
      if(a.y===floor){a.air=false;a.vertical=0}
    }else a.y=decay(a.y,floor,27,dt)
  }
  a.damp=decay(a.damp,0,.069,dt)
}
export function updatePartner(g,dt){
  const a=g.partner
  const order=meeting(a)
  if(!a||g.serverReplica||boardingPartner(g,a,dt))return
  if(!g.space.get(a.p)||dist2(a.p,g.p)>100**2){
    if(order)pauseMeeting(g,a,'away')
    stopGuard(a)
    return
  }
  if(a.follow&&!g.driving)record(g,a)
  // Finish a committed crossing even when struck near the crest. Freezing
  // here would leave a downed companion suspended inside the obstacle.
  if(a.vault||a.descent){
    const {distance,y}=a.vault?travelFrame(a,dt):dropFrame(a,dt)
    a.y=y;a.speed=distance/dt;a.velocity=[0,0]
    if(!a.vault&&!a.descent)companionStep(g,a,true)
    return
  }
  const d=dist(a.p,g.p)
  if(!a.joined||a.health<=0){
    if(d<12)a.yaw+=clamp(turn(a.yaw,heading(sub(g.p,a.p))),-dt*2.9,dt*2.9)
    a.stagger=Math.max(0,a.stagger-dt*2.3)
    stopGuard(a)
    if(!a.joined&&a.health>0)yieldAtPost(g,a,dt,d)
    else if(a.joined)groundPartner(g,a,dt)
    return
  }
  if(!order){
    if(g.tick%7===0)settle(g)
    if(a.round&&!a.round.ending)tickRound(g,dt)
    else if(a.firstLight?.job)tickFirstLight(g,dt)
    else if(a.passbook?.ticket)tickTicket(g,dt)
  }
  const room=g.space.room(a.p,a.y),well=room?.stairs&&onFlight(room.stairs,a.p,a.y,.26)
  const z=!a.air&&a.immersion<.48&&!well&&enemy(g,a)
  a.foe=z?.p??null
  const guard=defend(g,a,z,dt)
  const next=order?meetingStep(g,a,order,guard):guard||(a.follow&&!g.driving&&!a.stagger&&!a.attack&&pursue(g,a,d,room,well))
  const gap=next?dist(a.p,next.p)-next.stop:0,low=a.follow&&g.crouch
  a.stagger=Math.max(0,a.stagger-dt*2.3)
  let speed=0
  if(next&&gap>.003&&a.stagger<=0&&!a.attack){
    const max=guard?3.8:well?RUN_SPEED:low?(g.sprint?CROUCH_RUN_SPEED+.6:2.42):a.immersion>.62?2.56:7.57
    const gain=guard?9:well?6.5:7.35
    speed=order?Math.min(max,meetingRules.pace,gap/dt):Math.min(max,gap*gain,gap/dt)
  }
  if(guard||speed>.075||d<6){
    const yaw=heading(sub((guard||speed>.075)?(guard||next).p:g.p,a.p))
    a.yaw+=clamp(turn(a.yaw,yaw),-8*dt,8*dt)
  }
  const movement=speed?unit(sub(next.p,a.p)):[0,0]
  let delta=add([0,0],movement,speed*dt)
  if(next&&!order&&!guard&&!a.attack&&!a.stagger&&!well&&!a.support&&!g.support&&!a.immersion){
    const aim=add([0,0],movement,speed)
    const pace=lerp(a.velocity,aim,1-Math.exp(-(speed?13:19)*dt))
    const step=Math.hypot(...pace)*dt
    delta=step<.0001?[0,0]:add([0,0],pace,Math.min(dt,dt*dist(next.p,a.p)/step))
    if(!g.swimming&&g.space.water(add(a.p,delta),a.y)&&!g.space.water(next.p,a.y))
      delta=add([0,0],movement,speed*dt)
  }
  const h=low?1.26:1.65
  const dest=a.support?deckMove(g.space,a,delta,a.y,radius,h,a.support===g.support?g.p:null):
    g.space.move(a.p,delta,a.y,radius,h)
  const previous=a.p,air=a.air
  groundStep(a,a.p,dest,delta,a.immersion<.28&&!a.descent&&!air)
  a.velocity=sub(dest,a.p).map(k=>k/dt)
  a.speed=Math.hypot(...a.velocity)
  // A shut door or slab can separate people who are almost touching on
  // the map. Sample only a stopped walker without a direct approach.
  const waiting=a.follow&&!guard&&!a.attack&&a.speed<.09&&a.stagger<=0&&!g.driving&&
    (d>3.64||Math.abs(a.y-g.y)>1.26||next?.p!==g.p&&(a.stuck>0||g.tick%11===0)&&!visible(g,a,g.p,g.y,.08))
  a.stuck=waiting?(a.stuck||0)+dt:0
  if(a.stuck>2.15&&a.stuck-dt<=2.15)g.message(a.name+' cannot get through',3)
  if(a.speed>.001)a.p=dest
  groundPartner(g,a,dt,previous)
  if(!a.vault&&!a.descent&&!a.air)companionStep(g,a,air)
}

export function companionPose(g,a){
  const passenger=!a.approach&&(a.ride||a.board)&&g.vehicles[a.ride||a.board.id]
  const talking=!!g.talking,down=a.health<=0
  return {...a,groundTravel:a.groundTravel,
    space:g.space,time:g.time,room:passenger?null:g.space.room(a.p,a.y),
    driving:passenger&&a.ride,passenger,vehicles:g.vehicles,
    camYaw:passenger?g.camYaw:a.yaw,pitch:down?.52:.12,stamina:100,
    horde:{alerted:a.foe?1:0,nearest:a.foe?dist(a.p,a.foe):Infinity},
    rain:g.rain,degrees:g.degrees,dark:g.dark,equip:{},swimming:a.immersion>.28,crouch:down||a.follow&&g.crouch,
    talking:talking&&!down,down,prompt:{action:a.foe?'guard':'partner',item:{p:a.foe||g.p}},
    // The metro layer is selected at the actor's centre. The boot can
    // land on a different material at the edge of a stair or landing.
    footfall:(p,side,tread)=>g.footfall.call({p:a.p,support:a.support,y:a.y,room:g.space.room(p,a.y),
      space:g.space,time:g.time,yaw:a.yaw,wet:g.wet,packSnow:g.packSnow,tracks:g.tracks,speed:a.speed,
      rain:g.rain,clock:g.clock,crouch:a.follow&&g.crouch,sprint:a.follow&&g.sprint,
      sound:(kind,q,gain,y)=>g.sound(kind,q,gain*.46,y)},p,side,tread)
  }
}
