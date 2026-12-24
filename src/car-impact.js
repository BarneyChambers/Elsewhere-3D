import {isBike} from './cycles/catalogue.js'
import {trip,rollStep,settleRoll} from './rollover.js'
import {clipWheel,wheels} from './tyre-condition.js'
import {vehicleFit} from './vehicle-surface.js'
import {carSpec} from './range.js'
import {commissioned,footprint} from './coach/plan.js'
import {carPair,exchange} from './car-pair.js'
import {indicate} from './vehicle-electrics.js'
import {add,sub,dot,normal,clamp,dist2,facing} from './geo.js'

import {breakThrough} from './breakage.js'
import {bodyContact} from './body-contact.js'
import {coveredBridgeSupport} from './levels.js'
export {bodyContact}

export function dent(v,x,z,strength){
  const damage=v.dents??=[0,0,0,0]
  const side=Math.abs(x)/2.16>Math.abs(z)/.89?(x>0?0:2):(z>0?1:3)
  damage[side]=clamp(damage[side]+strength)
  v.modified=true
}

// Cosmetic damage and an audio cue follow the contact impulse, not the
// speedometer. Scraping along a kerb should never cost a full-speed crash.
export function impact(g,v,c,speed,sliding,attenuation){
  if(speed<2.36){
    if(sliding>3.6&&g.time>=(g.scrapeAt||0)){
      g.scrapeAt=g.time+.56
      g.sound('scrape',v.p,clamp(sliding/26,.21,.89))
    }
    return
  }
  const driver=v.id===g.driving
  const last=driver?g.carImpact:v.bump
  if(last&&g.time<last.time+.161&&last.id===v.id&&speed<last.speed*1.42)return
  const intensity=clamp((speed-1.8)/21,.06,1)
  const side=normal(v.u),p=add(add(v.p,v.u,c.x),side,c.z)
  const loss=clamp((speed-2.15)**1.39*.472*attenuation,.16,97)
  dent(v,c.x,c.z,Math.sqrt(loss/80)*.831)
  const puncture=clipWheel(v,vehicleFit[v.model||0],c.x,c.z,loss)
  const other=g.vehicles[c.entity]
  if(other&&other.id!==v.id){
    const local=sub(p,other.p)
    const x=dot(local,other.u),z=dot(local,normal(other.u))
    if(!isBike(other))clipWheel(other,vehicleFit[other.model||0],x,z,loss*.73)
    dent(other,x,z,Math.sqrt(loss/84)*.681)
    other.hp=Math.max(0,other.hp-loss*.73)
  }
  const out=[c.nx*v.u[0]+c.nz*side[0],c.nx*v.u[1]+c.nz*side[1]]
  g.sound('crash',p,.28+.72*intensity)
  g.horde.hear(p,51+73*intensity,1.86)
  if(!driver){
    if(!v.wreck)v.hp=Math.max(0,v.hp-loss)
    v.bump={id:v.id,time:g.time,speed}
    return
  }
  g.carImpact={id:v.id,time:g.time,speed,p,y:v.y+.59,out,x:c.x,z:c.z,intensity}
  if(loss>9.8)indicate(v,2,g.time,true)
  g.damageCar(loss)
  if(v.hp<=0)g.message('Vehicle disabled · use a repair kit',4.1)
  else if(puncture>=0)g.message(wheels[puncture]+' puncture · stop and open the boot',4.1)
  else if(speed>11)g.message('Crash · '+Math.ceil(v.hp)+'% condition',2)
  // The dynamic part of the suspension absorbs the hit even on level roads.
  v.heaveSpeed-=intensity*.63
  v.pitchRate+=c.nx*intensity*1.11
  v.rollRate-=c.nz*intensity*1.56
}

function resolve(g,v,c,tune){
  const {nx,nz,arm}=c
  const close=-(v.v*nx+v.lateral*nz+v.spin*arm)
  const wx=nx*v.u[0]-nz*v.u[1],wz=nx*v.u[1]+nz*v.u[0]
  const damage=c.span&&breakThrough(g,v,tune,c,close,wx,wz)
  if(damage){
    dent(v,c.x,c.z,damage)
    return
  }
  v.p[0]+=wx*(c.depth+.001)
  v.p[1]+=wz*(c.depth+.001)
  const result=exchange(g,v,tune,c,close,v.v*nz-v.lateral*nx)
  if(!result)return
  const {closing,sliding,impulse,friction}=result
  trip(g,v,tune,c,closing,impulse)
  v.v+=impulse*nx-friction*nz
  v.lateral+=impulse*nz+friction*nx
  v.spin=clamp(v.spin+impulse*arm/tune.inertia,-2.86,2.86)
  impact(g,v,c,closing,Math.abs(sliding),clamp(impulse/closing,.39,1))
}

// The steering integrator limits travel to under half a metre per step.
// Resolve contacts in order of penetration, then recheck the corners.
export function moveCar(g,v,u,p,tune){
  const space=g.space,oldP=v.p,oldU=v.u
  const bounds=commissioned(v)?footprint(v):null
  const hull=bounds?{halfLength:bounds.w*.5-.066,halfWidth:bounds.d*.5-.066,roof:bounds.h}:tune
  const radius=bounds?Math.hypot(hull.halfLength,hull.halfWidth)+.43:tune.halfLength?2.81:2.61
  v.p=p;v.u=u
  for(let pass=0;pass<4;pass++){
    let best
    const y=v.y+(v.tumble?0:clamp(v.ride||0,-.17,1.9))
    space.each(v.p,radius,s=>{
      if(s.entity===v.id||v.tow&&s.entity===v.tow||s.y>y+(v.tumble?.height||hull.roof)||s.y+s.h<y+.142)return
      // The driven body solves this pair first. The secondary step still
      // resolves walls and other parked bodies, including chain collisions.
      if(v.rolling&&g.driving&&s.entity===g.driving)return
      if(!v.tumble&&coveredBridgeSupport(space,s,oldP,v.y,v.p))return
      const deck=s.entity&&space.decks.get(s.entity)
      const c=deck?carPair(v,deck,hull):bodyContact(v.p,u,s,hull.halfLength||2.164,v.tumble?.width||hull.halfWidth)
      if(c){c.height=s.fence||s.y+s.h-y;if(s.span||s.loose||s.lamp||s.tree)c.span=s}
      if(c&&(!best||c.depth>best.depth))best=c
    })
    if(!best)break
    resolve(g,v,best,tune)
    if(dist2(v.p,oldP)>.88**2){
      v.p=oldP;v.u=oldU;v.spin=0;v.v=v.lateral=0
      return false
    }
  }
  let missing,wet=false
  const edge=bounds?bounds.w*.5-.37:1.86
  for(const along of [-edge,0,edge]){
    const q=along?add(v.p,u,along):v.p
    if(!space.get(q))missing=q
    else if(space.water(q,v.y)){wet=true;break}
  }
  if(wet||missing){
    if(!wet&&v.id===g.driving&&(dist2(oldP,v.p)>1e-14||dist2(oldU,u)>1e-14))g.waitingTerrain=missing
    v.p=oldP;v.u=oldU;v.v=0;v.lateral=0;v.spin=0
    return false
  }
  v.y=space.height(v.p,v.y)
  return true
}

export function parkLoose(g,v){
  settleRoll(v)
  v.v=v.lateral=v.spin=0
  delete v.rolling;delete v.bump
  g.rolling.delete(v.id)
  g.navVersion++
}

// The brakes are set, so an unoccupied car dissipates momentum over a
// short slide. No persistent physics work for the many untouched cars.
export function looseStep(g,dt){
  for(const v of g.rolling.values()){
    if(!g.space.get(v.p)){parkLoose(g,v);continue}
    if(v.tumble)rollStep(g,v,carSpec(v),dt)
    const speed=Math.hypot(v.v,v.lateral)
    const drag=(v.wreck?8.74:6.68)*(1-.26*clamp(g.wet||0)-.27*clamp(g.packSnow||0))
    const fraction=speed>.015?Math.max(0,1-drag*dt/speed):0
    const fwd=v.v*fraction,lat=v.lateral*fraction
    v.spin=Math.sign(v.spin)*Math.max(0,Math.abs(v.spin)*Math.exp(-1.19*dt)-dt*.613)
    const a=v.spin*dt,yaw=v.yaw+a,u=facing(yaw)
    const p=add(add(v.p,v.u,fwd*dt),normal(v.u),lat*dt)
    v.v=fwd*Math.cos(a)+lat*Math.sin(a)
    v.lateral=lat*Math.cos(a)-fwd*Math.sin(a)
    if(moveCar(g,v,u,p,carSpec(v)))v.yaw=yaw
    delete v.ride;delete v.bank;delete v.pitch
    g.space.reposition(v)
    if(g.mission?.cache===v.id){
      const marker=g.marker&&dist2(g.marker,g.mission.cachePos)<.04
      g.mission.cachePos=add(v.p,v.u,-2.02)
      if(marker)g.marker=g.mission.cachePos.slice()
    }
    if((!v.tumble||v.tumble.rest)&&Math.hypot(v.v,v.lateral)<.04&&Math.abs(v.spin)<.018)parkLoose(g,v)
  }
}

export function resetCar(v){
  if(isBike(v)){
    v.pedalling=v.pushing=v.sprinting=false
    v.pushTime=v.watts=v.lean=0
  }
  settleRoll(v)
  if(v.manual)v.manual=1
  delete v.throwAge;delete v.throwDir;delete v.nextGear
  v.v=v.lateral=v.spin=v.steer=v.slip=v.skid=v.load=v.gear=v.rpm=0
  v.pitchRate=v.rollRate=v.accel=v.corner=v.heaveSpeed=v.heave=v.wheelAngle=v.pedal=v.shift=v.thump=0
  if(v.signal!==2)v.signal=0
  v.sweep=0
  v.brake=v.handbrake=v.airborne=false
  v.burnout=v.burnAxles=0
  v.u=facing(v.yaw)
  delete v.frontLoad;delete v.sideLoad;delete v.supported;delete v.lastGround
  delete v.springY;delete v.ride;delete v.pitch;delete v.bank;delete v.flex
}
