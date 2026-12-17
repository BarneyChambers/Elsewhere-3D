import {cancelLift} from './cycles/mount.js'
import {linked,settleCaravan} from './caravan.js'
import {add,clamp,dist,dist2,facing,right,tileAt,unit} from './geo.js'
import {resetCar} from './car-impact.js'
import {inWell} from './stairs.js'
import {cancelField} from './field-state.js'
import {immersion} from './swim.js'
import {together} from './company.js'
import {seedClimate,setWeather} from './climate.js'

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
  cancelLift(g)
  g.support=g.descent=null
  cancelField(g)
  g.interaction=g.seat=g.board=g.evading=g.vault=g.shotFX=g.gesture=null
  g.melee.reset(g)
  g.crouch=g.air=g.swimming=g.focus=g.sprint=g.vaultHint=false
  g.velocity=[0,0];g.immersion=g.attack=g.cooldown=g.vertical=g.speed=g.stagger=0
  g.room=g.prompt=g.directions=null
}
export function toggleFlight(g){
  if(!g?.ready||g.dead||g.benchmark||g.pilot)return
  if(g.flight){
    if(g.flight.pending){g.flight.pending=false;return}
    return land(g)
  }
  const f=g.flight={scale:1,origin:g.p.slice(),y:g.y+eye,clock:0,heading:g.camYaw,crew:!!together(g)}
  if(g.driving){
    const v=g.vehicles[g.driving]
    resetCar(v);v.parked=true;v.headlights=v.highBeam=false
    g.space.reposition(v)
    const t=linked(g,v)
    if(t)settleCaravan(g.space,t,v)
    g.roadClock=null;g.driving=null;f.y=v.y+2.59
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
  // Older saves can be airborne before their first playable wave. Keep
  // the camera aloft if this landing would strand the survivor.
  if(g.mode==='horde'&&g.horde.needsWave){
    g.room=g.space.room(g.p,g.y)
    g.navVersion++
    if(!g.horde.startRound()){
      g.p=at;g.y=f.y-eye;g.room=null;f.pending=false
      g.message('No room for the horde · move inland and press U to land',5)
      return
    }
  }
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

export function flightURL(g,source){
  const f=g.flight,addr=new URL(source)
  // A map opened on foot or in a vehicle records the rendered camera,
  // including its shoulder offset. No actor or inventory data is copied.
  const lens=!f&&g.aim
  const position=lens?.p||g.p,alt=f?.y??lens?.y??(g.y+eye)
  const h=lens?Math.atan2(lens.axis[0],-lens.axis[2]):g.camYaw
  const pitch=lens?Math.asin(clamp(lens.axis[1],-1,1)):-g.pitch
  const yaw=((h*180/Math.PI)%360+360)%360
  const params=new URLSearchParams({
    seed:g.seed,x:position[0].toFixed(3),y:position[1].toFixed(3),z:'17',
    alt:alt.toFixed(3),yaw:yaw.toFixed(3),pitch:(pitch*180/Math.PI).toFixed(3),
    clock:g.clock.toFixed(3)
  })
  if(f?.level)params.set('level','1')
  const fov=g.aim?.fov??f?.fov
  if(Number.isFinite(fov))params.set('fov',fov.toFixed(2))
  const sky=g.climateControl?.sky||g.weather
  if(sky)params.set('sky',sky)
  const base=['https:','http:'].includes(addr.protocol)?addr.origin+addr.pathname:''
  return base+'#'+params.toString()
}
export function beginFlightView(g,p,view){
  if(g.mode!=='explore'||g.flight||!g.ready)return false
  toggleFlight(g)
  const f=g.flight
  if(!f)return false
  // Use the requested point, not the dry-ground spawn found by readyAtSpawn.
  g.p=f.origin=p.slice()
  g.yaw=g.camYaw=f.heading=view.yaw*Math.PI/180
  g.pitch=view.pitch?clamp(-view.pitch*Math.PI/180,-1.566,1.566):0
  f.y=f.takeoff=clamp(view.alt??g.space.height(p)+view.agl,-12000,32000)
  if(view.fov)f.fov=view.fov
  f.level=!!view.level
  g.y=f.y-eye
  g.clock=view.clock??g.clock
  seedClimate(g)
  if(view.sky)setWeather(g,{sky:view.sky,rate:0})
  return true
}

