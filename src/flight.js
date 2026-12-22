import {viewNumber,viewParams} from '../Elsewhere/app/view-link.js'
import {keyName} from './key-bindings.js'
import {cancelLift} from './cycles/mount.js'
import {linked,settleCaravan} from './caravan.js'
import {add,clamp,dist,dist2,facing,right,tileAt,unit} from './geo.js'
import {resetCar} from './car-impact.js'
import {metroVolume} from './underworld-space.js'
import {supportPoint} from './levels.js'
import {roofClear,roofHeight} from './roof-height.js'
import {inWell} from './stairs.js'
import {cancelField} from './field-state.js'
import {immersion} from './swim.js'
import {together} from './company.js'
import {seedClimate,setWeather} from './climate.js'

// A landing request may be retried. It must never outlive the player's
// decision to keep flying, even when a worker replies much later.
const landingLimit=6
export function flightObjective(g){
  const f=g.flight,terrain=g.space.get(g.p)
  if(f.pending||!terrain&&g.landingWait>=landingLimit){
    const action=f.pending?'cancel':'retry'
    return {title:f.pending?'Loading landing area…':'Flight resumed',
      hint:keyName('flight')+' '+action+' · '+keyName('return')+' return to takeoff'}
  }
  const h=terrain?Math.round(f.y-g.space.height(g.p))+' m AGL':'Loading ground…'
  return {title:f.level?'Noclip  /  Level':'Noclip',hint:Math.round(f.rate||38*f.scale)+' m/s  ·  '+h}
}

export const eye=1.59
export const speedFor=(f,i)=>i.slow?5:i.run?192*f.scale:38*f.scale
export function changeFlightSpeed(g,direction){
  if(g.flight)g.flight.scale=clamp(g.flight.scale*Math.pow(2,-Math.sign(direction)*.5),.125,4)
}
export function recall(g){
  const f=g.flight
  if(!f||!f.origin)return
  g.landingWait=0
  f.pending=false;f.loaded=false
  g.p=f.origin.slice();f.y=f.takeoff??f.y;g.y=f.y-eye
  // Ordinary takeoffs and saves made before angled starts return level.
  g.pitch=Number.isFinite(f.takeoffPitch)?clamp(f.takeoffPitch,-1.566,1.566):0
  g.yaw=g.camYaw=f.heading??g.camYaw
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
  if(!g?.ready||g.dead||g.benchmark||g.pilot||g.helm)return
  g.landingWait=0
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
// Choose the layer once, before searching for capsule clearance. A blocked
// train, roof vent or occupied landing must not send the player upstairs.
function landingLayer(space,p,alt){
  const d=space.get(p),feet=alt-eye
  const inside=metroVolume(d,p,alt)
  if(inside)return inside
  const base=space.room(p)
  if(base){
    const roof=roofHeight(base,p)
    if(roof!=null&&alt>=roof)return {kind:'roof',base,y:roof}
    if(alt>=base.y&&alt<base.top){
      const s=base.stairs,index=s?clamp(Math.floor((alt-base.y)/s.rise+1e-9),0,s.levels-1):0
      return {kind:'room',base,index,y:space.level(base,index).y}
    }
  }
  if(alt<space.height(p)-.15&&d.underground?.length){
    // In the gap between two stacked decks use the closest surveyed
    // support to the feet. On a wall, look a short way along its face.
    let best,score=Infinity
    for(const s of d.underground){
      const y=supportPoint(s,p)
      if(y==null||Math.abs(y-feet)>=score)continue
      score=Math.abs(y-feet);best={kind:'metro',y}
    }
    if(best)return best
    for(let i=1;i<=74;i++){
      const q=offset(p,i),floor=metroVolume(space.get(q),q,alt)
      if(floor)return floor
    }
  }
  return space.publicFloor(p,feet)
}
function offset(p,i){
  return i?add(p,facing(i*2.39996323),.31+.042*i):p.slice()
}
function safeGround(g){
  const center=g.p,a=g.space,target=landingLayer(a,center,g.flight.y)
  for(let i=0;i<260;i++){
    const p=offset(center,i)
    if(!a.get(p))continue
    let y
    if(target?.kind==='roof'){
      const base=a.room(p)
      if(base!==target.base||!roofClear(base,p,.4))continue
      y=roofHeight(base,p)
    }else if(target?.kind==='room'){
      const {base,index}=target
      if(a.room(p)!==base||base.stairs&&inWell(base.stairs,p,.32))continue
      y=a.level(base,index).y
    }else if(target){
      const floor=a.publicFloor(p,target.y)
      if(!floor||floor.kind!==target.kind||floor.clearance<1.79||Math.abs(floor.y-target.y)>.86)continue
      y=floor.y
    }else{
      const room=a.room(p)
      if(room?.stairs&&inWell(room.stairs,p,.32))continue
      y=a.ground(p)
    }
    if(!Number.isFinite(y)||a.solid(p,y,.399,1.79)||
      g.enemies.some(z=>z.hp>0&&Math.abs((z.floorY??z.y??y)-y)<1.8&&dist2(z.p,p)<1.32**2))continue
    return {p,y}
  }
  if(target)return null
  const p=a.safeSpot(center,.43,true,55)
  return p?{p,y:a.ground(p)}:null
}
function land(g){
  const f=g.flight
  if(!g.space.get(g.p)){f.pending=true;g.velocity=[0,0];g.speed=0;return}
  const q=safeGround(g)
  if(!q){f.pending=false;g.message('No clear landing on this level · move and try '+keyName('flight')+' again');return}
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
      g.message('No room for the horde · move inland and press '+keyName('flight')+' to land',5)
      return
    }
  }
  g.pitch=clamp(g.pitch,-.76,.75);g.flight=null
  g.y=immersion(g,0)
  if(f.crew&&g.partner){
    const a=g.partner
    const side=add(g.p,right(g.camYaw),-1.79)
    const y=g.space.ground(side,g.y)
    const clear=g.space.get(side)&&Math.abs(y-g.y)<.8&&!g.space.solid(side,y,.36,1.79)
    a.p=clear?side:g.p.slice();a.y=clear?y:g.y
    a.trail=[];a.ride=a.board=a.approach=a.vault=null;a.speed=a.stuck=0
    a.velocity=[0,0]
  }
  g.navVersion++
  g.reindex();g.updateContext()
  if(g.mode==='survival'){
    g.horde.prune()
    g.horde.seedArea()
    g.horde.count=g.enemies.filter(z=>z.hp>0).length
  }
  if(dist(g.p,f.origin)>128)seedClimate(g)
  g.sound('ui');g.message('Landed'+(dist(g.p,at)>.5?' · moved to clear ground':''),2)
  g.onSave()
}
export function fly(g,dt,i){
  const f=g.flight
  if(f.pending){
    if(g.space.get(g.p)){
      g.landingWait=0
      land(g)
    }else{
      g.landingWait=(g.landingWait||0)+dt
      if(g.landingWait>=landingLimit-1e-9){
        g.landingWait=landingLimit
        f.pending=false
      }
    }
    return
  }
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
    if(f.loaded)g.landingWait=0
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
  const degrees=h*180/Math.PI%360,yaw=degrees<0?degrees+360:degrees
  const params=viewParams({seed:g.seed,x:position[0],y:position[1],z:17})
  params.set('alt',viewNumber(alt))
  params.set('yaw',viewNumber(yaw))
  params.set('pitch',viewNumber(pitch*180/Math.PI))
  params.set('clock',viewNumber(g.clock))
  if(f?.level)params.set('level','1')
  const fov=g.aim?.fov??f?.fov
  if(Number.isFinite(fov))params.set('fov',viewNumber(fov))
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
  g.pitch=f.takeoffPitch=view.pitch?clamp(-view.pitch*Math.PI/180,-1.566,1.566):0
  f.y=f.takeoff=clamp(view.alt??g.space.height(p)+view.agl,-12000,32000)
  if(view.fov)f.fov=view.fov
  f.level=!!view.level
  g.y=f.y-eye
  g.clock=view.clock??g.clock
  seedClimate(g)
  if(view.sky)setWeather(g,{sky:view.sky,rate:0})
  return true
}

