import {RUN_SPEED,CROUCH_RUN_SPEED} from './pace.js'
import {add,clamp,decay,dist,dist2,dot,facing,heading,right,sub,turn,unit} from './geo.js'
import {onFlight} from './stair-frame.js'
import {boardingPartner} from './passenger.js'
import {settle} from './company.js'
import {tickRound} from './last-round.js'
import {depthAt} from './swim.js'
import {groundStep} from './ground-motion.js'
import {planVault,travelFrame} from './traversal.js'
import {deckMove,deckFloor,dropFrame} from './mantle.js'

// Keep short, height-aware breadcrumbs on the survivor's *actual* trail.
// This makes a sharp turn through a doorway or a stair landing replayable
// without running a general path search per frame. Cut a corner only after
// checking both boot and chest height. Never step through a closed door.
function visible(g,a,q,y,r=.297){
  return Math.abs(a.y-y)<1.32&&g.space.cast(a.p,a.y+.419,q,y+.419,r)>.995&&
    g.space.cast(a.p,a.y+1.16,q,y+1.16,r)>.995
}
function record(g,a){
  const last=a.trail.at(-1)
  if(g.vault){
    if(!last?.over)a.trail.push({p:g.vault.start,y:g.vault.y,over:g.vault.u})
    return
  }
  if(!g.air&&(!last||dist2(last.p,g.p)>.237**2)){
    a.trail.push({p:g.p.slice(),y:g.y})
    if(a.trail.length>320)a.trail.shift()
  }
}
function pursue(g,a,d,room){
  const trail=a.trail
  const inside=room||g.room
  if(a.support&&a.support!==g.support&&!g.vault)return {p:g.p,stop:.03}
  const direct=(!a.support&&!g.support||a.support===g.support)&&d<11&&visible(g,a,g.p,g.y)
  if(direct){
    if(trail.length>12)trail.splice(0,trail.length-12)
    if(!inside&&!g.swimming&&g.speed>.44&&!g.seat&&!a.immersion){
      // Take up a position on the free shoulder, away from the chase camera.
      const side=right(g.yaw),advance=facing(g.yaw)
      if(!a.side||g.speed<.61)a.side=dot(side,sub(a.p,g.p))>.5?1:-1
      const offset=add(add(g.p,side,a.side*1.57),advance,-1.1)
      if(!g.space.water(offset)&&!g.space.room(offset)&&visible(g,a,offset,g.space.height(offset)))return {p:offset,stop:.19}
    }
    if(d<.93&&d>.01&&Math.abs(g.y-a.y)<.71&&!inside?.stairs)
      return {p:add(g.p,unit(sub(a.p,g.p)),1.11),stop:.14}
    return {p:g.p,stop:inside?1.31:2.16}
  }
  // Never skip a landing by projecting across a different level.
  let until=Math.min(30,trail.length-1)
  for(let i=0;i<until;i++)if(trail[i].over)until=i
  for(let i=until;i>=0;i--){
    const t=trail[i]
    if(dist2(t.p,a.p)>9**2||!visible(g,a,t.p,t.y))continue
    if(i>0)trail.splice(0,i)
    if(dist2(t.p,a.p)<.14**2){
      if(t.over){
        const vault=planVault(g.space,a.p,a.y,t.over,a.support,g.support&&g.p)
        if(vault){a.vault=vault;trail.shift();return}
      }else if(trail.length>1)trail.shift()
      else return
    }else return {p:t.p,stop:.055}
  }
  const u=g.horde.flow
  if(!a.immersion&&!room?.level&&d<64){
    if(!g.enemies.length)u.update(g)
    const delta=u.toward(a.p,g)
    if(delta)return {p:add(a.p,delta,1),stop:.1}
  }
}
function enemy(g,a){
  let target=null,best=3.68**2
  for(const z of g.enemies){
    if(z.hp<=0)continue
    const d=dist2(a.p,z.p)
    if(d>=best||dist2(g.p,a.p)>7**2&&a.follow&&d>1.81**2)continue
    const y=z.floorY??g.space.height(z.p)
    if(Math.abs(a.y-y)>1||g.space.cast(a.p,a.y+1,z.p,y+1,.182)<.99)continue
    target=z;best=d
  }
  return target
}
export function wound(g,a){
  if(a.shield>g.time||a.health<=0)return
  a.health=Math.max(0,a.health-14)
  a.shield=g.time+1.38;a.attack=0;a.stagger=.46
  g.sound('hit',a.p,.74)
  if(a.health<=0){
    a.follow=false;a.trail=[]
    g.log(a.name+' is down. Bring a bandage.')
    g.message(a.name+' needs a bandage',6)
  }
}
function defend(g,a,z,dt){
  if(a.attack>0){
    const f=a.attack
    a.attack=Math.max(0,f-dt*1.82)
    if(z&&f>.64&&a.attack<=.64&&dist2(z.p,a.p)<1.82**2){
      g.horde.hurt(z,37,.93,a)
    }
  }
  a.wait=Math.max(0,a.wait-dt)
  if(!z)return
  const d=dist(z.p,a.p)
  if(!a.wait&&!a.attack&&d<1.54&&Math.abs(turn(a.yaw,heading(sub(z.p,a.p))))<.79){
    a.attack=1;a.wait=1.31
  }
  return {p:z.p,stop:1.01}
}
export function updatePartner(g,dt){
  const a=g.partner
  if(!a||boardingPartner(g,a,dt)||!g.space.get(a.p)||dist2(a.p,g.p)>100**2)return
  const d=dist(a.p,g.p)
  if(!a.joined||a.health<=0){
    if(d<12)a.yaw+=clamp(turn(a.yaw,heading(sub(g.p,a.p))),-dt*2.9,dt*2.9)
    a.stagger=Math.max(0,a.stagger-dt*2.3)
    a.speed=0;return
  }
  if(a.follow&&!g.driving)record(g,a)
  if(a.vault||a.descent){
    const {distance,y}=a.vault?travelFrame(a,dt):dropFrame(a,dt)
    a.y=y;a.speed=distance/dt;a.velocity=[0,0]
    if(!a.vault&&!a.descent)g.sound(a.support?'roof':'step',a.p,.38,a.y)
    return
  }
  if(g.tick%7===0)settle(g)
  if(a.round&&!a.round.ending)tickRound(g,dt)
  const room=g.space.room(a.p,a.y),well=room?.stairs&&onFlight(room.stairs,a.p,a.y,.26)
  const z=!g.driving&&a.immersion<.48&&!well&&enemy(g,a)
  a.foe=z?.p??null
  const guard=defend(g,a,z,dt)
  const next=guard||(a.follow&&!g.driving&&pursue(g,a,d,room))
  const gap=next?dist(a.p,next.p)-next.stop:0
  a.stagger=Math.max(0,a.stagger-dt*2.3)
  let speed=0
  if(next&&gap>.003&&a.stagger<=0&&!a.attack){
    const max=guard?3.8:well?RUN_SPEED:g.crouch?(g.sprint?CROUCH_RUN_SPEED+.6:2.42):a.immersion>.62?2.56:7.57
    const gain=guard?9:well?6.5:7.35
    speed=Math.min(max,gap*gain,gap/dt)
  }
  if(guard||speed>.075||d<6){
    const yaw=heading(sub((guard||speed>.075)?next.p:g.p,a.p))
    a.yaw+=clamp(turn(a.yaw,yaw),-8*dt,8*dt)
  }
  const movement=speed?unit(sub(next.p,a.p)):[0,0]
  const delta=add([0,0],movement,speed*dt),h=g.crouch?1.26:1.65
  const dest=a.support?deckMove(g.space,a,delta,a.y,.29,h,a.support===g.support?g.p:null):
    g.space.move(a.p,delta,a.y,.29,h)
  groundStep(a,a.p,dest,delta,a.immersion<.28&&!a.descent)
  a.velocity=sub(dest,a.p).map(k=>k/dt)
  a.speed=Math.hypot(...a.velocity)
  const waiting=a.follow&&!guard&&!a.attack&&d>3.64&&a.speed<.09&&a.stagger<=0
  a.stuck=waiting?(a.stuck||0)+dt:0
  if(a.stuck>2.15&&a.stuck-dt<=2.15)g.message(a.name+' cannot get through',3)
  if(a.speed>.001){
    a.p=dest
    a.immersion=decay(a.immersion,depthAt(g.space,a.p),24,dt)
    if(a.immersion<.002)a.immersion=0
    a.damp=Math.min(1,Math.max(a.damp,a.immersion*1.62))
  }
  a.y=a.support?deckFloor(g.space,a):decay(a.y,g.space.ground(a.p,a.y)-a.immersion*.89,27,dt)
  a.damp=decay(a.damp,0,.069,dt)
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
    footfall:(p,side)=>g.footfall.call({support:a.support,y:a.y,room:g.space.room(p,a.y),space:g.space,time:g.time,yaw:a.yaw,
      wet:g.wet,packSnow:g.packSnow,tracks:g.tracks,speed:a.speed,sound:(kind,q)=>g.sound(kind,q,.38)},p,side)
  }
}
