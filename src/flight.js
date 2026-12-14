import {add,clamp,dist,dist2,facing,right,tileAt,unit} from './geo.js'
import {inWell} from './stairs.js'
import {immersion} from './swim.js'
import {together} from './company.js'
import {seedClimate} from './climate.js'

export const eye=1.59
export const speedFor=(f,i)=>i.slow?5:i.run?192*f.scale:38*f.scale
export function changeFlightSpeed(g,direction){
  if(g.flight)g.flight.scale=clamp(g.flight.scale*Math.pow(2,-Math.sign(direction)*.5),.125,4)
}
export function recall(g){
  const f=g.flight
  if(!f||!f.origin)return
  f.pending=false;f.loaded=false
  g.p=f.origin.slice();f.y=f.takeoff??f.y;g.y=f.y-eye
  g.pitch=0;g.yaw=g.camYaw=f.heading??g.camYaw
  g.speed=0;g.velocity=[0,0]
  g.message('Returned to takeoff',2)
}
function resetMovement(g){
  g.interaction=g.seat=g.board=g.evading=g.climbing=g.vault=g.pulseEffect=g.gesture=null
  g.crouch=g.air=g.swimming=g.focus=g.sprint=g.pendingStrike=g.vaultHint=false
  g.velocity=[0,0];g.immersion=g.attack=g.cooldown=g.vertical=g.speed=g.stagger=0
  g.pendingTargets=g.room=g.prompt=g.directions=null
}
export function toggleFlight(g){
  if(!g?.ready||g.dead||g.benchmark)return
  if(g.flight){
    if(g.flight.pending){g.flight.pending=false;return}
    return land(g)
  }
  const f=g.flight={scale:1,origin:g.p.slice(),y:g.y+eye,clock:0,heading:g.camYaw,crew:!!together(g)}
  if(g.driving){
    const v=g.vehicles[g.driving]
    v.v=0;v.parked=true;v.headlights=false
    g.driving=null;f.y=v.y+2.59
  }
  if(g.partner?.ride){g.partner.ride=g.partner.board=g.partner.approach=null}
  resetMovement(g)
  g.y=f.y-eye;g.yaw=g.camYaw
  f.takeoff=f.y;g.pitch=0;g.damage=0
  g.messages=[];g.introAt=g.time-5
  g.sound('ui')
}
function safeGround(g){
  const center=g.p,a=g.space
  if(!a.get(center))return null
  for(let i=0;i<260;i++){
    const p=i?add(center,facing(i*2.39996323),.31+.042*i):center.slice()
    if(!a.get(p))continue
    const room=a.room(p)
    let y=a.ground(p)
    if(room){
      if(room.stairs&&g.y>room.y+.59&&g.y<room.top){
        const s=room.stairs,index=clamp(Math.floor((g.y-room.y+.24)/s.rise),0,s.levels-1)
        const floor=a.level(room,index)
        y=floor.y
      }
      if(room.stairs&&inWell(room.stairs,p,.32))continue
    }
    if(a.solid(p,y,.399,1.79)||g.enemies.some(z=>z.hp>0&&dist2(z.p,p)<1.32**2))continue
    return {p,y}
  }
  const p=a.safeSpot(center,.43,true,55)
  return p?{p,y:a.ground(p)}:null
}
function land(g){
  const f=g.flight
  if(!g.space.get(g.p)){f.pending=true;g.velocity=[0,0];g.speed=0;return}
  const q=safeGround(g)
  if(!q){f.pending=false;g.message('No clear ground here · move and try U again');return}
  const at=g.p
  resetMovement(g)
  g.p=q.p;g.y=q.y;g.yaw=g.camYaw
  g.pitch=clamp(g.pitch,-.76,.75);g.flight=null
  g.y=immersion(g,0)
  if(f.crew&&g.partner){
    const a=g.partner
    const spot=g.space.safeSpot(add(g.p,right(g.camYaw),-1.79),.36,true,12)
    a.p=spot||g.p.slice();a.y=spot?g.space.ground(spot):g.y
    a.trail=[];a.ride=a.board=a.approach=a.vault=null;a.speed=a.stuck=0
    a.velocity=[0,0]
  }
  g.navVersion++
  g.reindex();g.updateContext()
  if(g.mode==='survival'){
    g.horde.prune()
    for(const d of g.space.sectors.values())g.horde.seedArea(d)
    g.horde.count=g.enemies.filter(z=>z.hp>0).length
  }
  if(dist(g.p,f.origin)>128)seedClimate(g)
  g.sound('ui');g.message('Landed'+(dist(g.p,at)>.5?' · moved to clear ground':''),2)
  g.onSave()
}
export function fly(g,dt,i){
  const f=g.flight
  if(f.pending){if(g.space.get(g.p))land(g);return}
  // A true free camera. No capsule sweeps, ground following, gravity,
  // aim assist or activation of containers while passing through a wall.
  const forward=+!!i.w-+!!i.s,strafe=+!!i.d-+!!i.a
  const rise=+!!i.rise-+!!i.sink
  const axis=facing(g.camYaw),side=right(g.camYaw)
  const pitch=f.level?0:g.pitch
  const y=rise-Math.sin(pitch)*forward
  const planar=add(add([0,0],axis,forward*Math.cos(pitch)),side,strafe)
  const total=Math.hypot(...planar,y),speed=speedFor(f,i)
  const length=total>.00001?speed*dt/total:0
  f.rate=speed;f.clock+=dt
  g.time+=dt;g.yaw=g.camYaw
  g.speed=length?speed:0
  g.p=add(g.p,planar,length);f.y=clamp(f.y+y*length,-12000,32000);g.y=f.y-eye
  g.velocity=add([0,0],unit(planar),length?Math.hypot(...planar)*length/dt:0)
  const cell=tileAt(g.p)
  if(cell!==f.cell||g.space.get(g.p)&&!f.loaded){
    f.cell=cell;f.loaded=!!g.space.get(g.p)
    g.street=f.loaded?g.space.road(g.p)?.name||'':''
  }
  if(f.clock>12){f.clock=0;g.onSave()}
}

