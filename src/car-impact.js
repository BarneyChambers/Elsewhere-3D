import {isBike} from './cycles/catalogue.js'
import {impactNoise} from './impact-noise.js'
import {slideBike,slideDrag,blockedBike} from './cycles/contact.js'
import {advanceFall} from './cycles/parking.js'
import {trip,rollStep,settleRoll} from './rollover.js'
import {clipWheel,wheelAt} from './tyre-condition.js'
import {runningGear} from './vehicle-surface.js'
import {carSpec} from './range.js'
import {coachPlan,commissioned,footprint} from './coach/plan.js'
import {carPair,exchange,looseBike,shuntBike,carryBike} from './car-pair.js'
import {looseStrike} from './road-plume.js'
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
      const p=add(add(v.p,v.u,c.x),normal(v.u),c.z)
      g.sound('scrape',p,clamp(sliding/26,.21,.89),v.y)
      impactNoise(g,p,v.y,Math.min(31,9+sliding),{vehicle:v.id})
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
  const puncture=clipWheel(v,runningGear(v),c.x,c.z,loss)
  const other=g.vehicles[c.entity]
  if(other&&other.id!==v.id&&!(other.rolling&&isBike(other))){
    const local=sub(p,other.p)
    const x=dot(local,other.u),z=dot(local,normal(other.u))
    if(!isBike(other))clipWheel(other,runningGear(other),x,z,loss*.73)
    dent(other,x,z,Math.sqrt(loss/84)*.681)
    other.hp=Math.max(0,other.hp-loss*.73*(carSpec(other).damageScale??1))
  }
  const out=[c.nx*v.u[0]+c.nz*side[0],c.nx*v.u[1]+c.nz*side[1]]
  g.sound('crash',p,.28+.72*intensity,v.y)
  g.horde.hear(p,51+73*intensity,1.86,false,v.y,null,v.id)
  if(!driver){
    looseStrike(g,v,c,p,out,speed,intensity)
    if(!v.wreck)v.hp=Math.max(0,v.hp-loss*(carSpec(v).damageScale??1))
    v.bump={id:v.id,time:g.time,speed}
    return
  }
  g.carImpact={id:v.id,time:g.time,speed,p,y:v.y+.59,out,x:c.x,z:c.z,intensity}
  if(loss>9.8)indicate(v,2,g.time,true)
  g.damageCar(loss)
  if(v.hp<=0)g.message('Vehicle disabled · use a repair kit',4.1)
  else if(puncture>=0)g.message(wheelAt(v,puncture).name+' puncture · stop and open the boot',4.1)
  else if(speed>11)g.message('Crash · '+Math.ceil(v.hp)+'% condition',2)
  // The dynamic part of the suspension absorbs the hit even on level roads.
  v.heaveSpeed-=intensity*.63
  v.pitchRate+=c.nx*intensity*1.11
  v.rollRate-=c.nz*intensity*1.56
}

// Also used at the recorded instant of contact on the private strip.
export function resolveContact(g,v,c,tune){
  const {nx,nz,arm}=c
  const close=-(v.v*nx+v.lateral*nz+v.spin*arm)
  const wx=nx*v.u[0]-nz*v.u[1],wz=nx*v.u[1]+nz*v.u[0]
  const damage=c.span&&breakThrough(g,v,tune,c,close,wx,wz)
  if(damage){
    dent(v,c.x,c.z,damage)
    return
  }
  const result=exchange(g,v,tune,c,close,v.v*nz-v.lateral*nx)
  // The struck bike takes the separation. Projecting the whole car
  // backwards every substep would pin it even with a tiny impulse.
  if(!result?.folds){
    v.p[0]+=wx*(c.depth+.001)
    v.p[1]+=wz*(c.depth+.001)
  }
  if(!result)return
  const {closing,sliding,impulse,friction,bike}=result
  if(!bike)trip(g,v,tune,c,closing,impulse)
  v.v+=impulse*nx-friction*nz
  v.lateral+=impulse*nz+friction*nx
  v.spin=clamp(v.spin+impulse*arm/tune.inertia,-2.86,2.86)
  // A light bicycle can take a hard hit without blowing a tyre on a truck.
  if(bike)impact(g,v,c,impulse,0,1)
  else impact(g,v,c,closing,Math.abs(sliding),clamp(impulse/closing,.39,1))
}

// On a descent the low end of the bumper can meet a frame whose entire
// box lies below the car's centre. Project both clearances to the contact
// patch, preserving suspension travel. Never bridge a ledge or two decks.
function gradeOverlap(space,v,y,roof,s,c){
  const b=c.other,point=add(add(v.p,v.u,c.x),normal(v.u),c.z)
  if(!space.get(point))return false
  const a=space.height(point,v.y),h=space.height(point,b.y)
  if(Math.abs(a-h)>.45)return false
  const front=a-space.height(v.p,v.y),bike=h-space.height(b.p,b.y)
  if(Math.abs(front)>.5*Math.hypot(c.x,c.z)+.03||Math.abs(bike)>.5*Math.sqrt(dist2(point,b.p))+.03)return false
  return s.y+bike<=y+front+roof&&s.y+s.h+bike>=y+front+.142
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
      if(s.entity===v.id||v.tow&&s.entity===v.tow)return
      const roof=v.tumble?.height||hull.roof
      const apart=s.y>y+roof||s.y+s.h<y+.142
      if(apart&&(!s.entity||v.tumble))return
      // The driven body solves this pair first. The secondary step still
      // resolves walls and other parked bodies, including chain collisions.
      if(v.rolling&&g.driving&&s.entity===g.driving)return
      if(!v.tumble&&coveredBridgeSupport(space,s,oldP,v.y,v.p))return
      const deck=s.entity&&space.decks.get(s.entity)
      if(apart&&!deck?.plan?.cycle)return
      if(deck?.v.rolling&&!deck.plan?.sidecar&&deck.v.pushedBy===v.id)return
      // A stationary frame can still be reserved by someone holding its
      // bars. Resolve the crossing before deciding whether to let go.
      const parked=deck?.plan?.cycle&&!deck.v.rolling&&!v.tumble&&!deck.v.v
      const c=deck?carPair(v,deck,hull,parked&&oldP,oldU):bodyContact(v.p,u,s,hull.halfLength||2.164,v.tumble?.width||hull.halfWidth)
      if(apart&&(!c||!gradeOverlap(space,v,y,roof,s,c)))return
      // Crossing a fallen frame is one contact. Once it stops sliding
      // under the chassis, do not hit it anew on every solver iteration.
      if(c&&deck?.plan?.cycle&&!deck.plan.sidecar&&looseBike(g,deck.v)){
        if(v.v*c.nx+v.lateral*c.nz+v.spin*c.arm>=-.001)return
        if(c.depth>.36&&carPair({p:oldP,u:oldU,tumble:v.tumble},deck,hull))return
      }
      if(c){c.height=s.fence||s.y+s.h-y;if(s.span||s.loose||s.lamp||s.tree)c.span=s}
      if(c&&(!best||c.depth>best.depth))best=c
    })
    if(!best)break
    resolveContact(g,v,best,tune)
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
  delete v.rolling;delete v.bump;delete v.pushedBy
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
    const frame=isBike(v)&&coachPlan(v)
    const drag=frame?slideDrag(g,v,frame,speed):
      (v.wreck?8.74:6.68)*(1-.26*clamp(g.wet||0)-.27*clamp(g.packSnow||0))
    const fraction=speed>.015?Math.max(0,1-drag*dt/speed):0
    const fwd=v.v*fraction,lat=v.lateral*fraction
    v.spin=Math.sign(v.spin)*Math.max(0,Math.abs(v.spin)*Math.exp(-(frame?2.6:1.19)*dt)-dt*.613)
    const a=v.spin*dt,yaw=v.yaw+a,u=facing(yaw)
    const p=add(add(v.p,v.u,fwd*dt),normal(v.u),lat*dt)
    v.v=fwd*Math.cos(a)+lat*Math.sin(a)
    v.lateral=lat*Math.cos(a)-fwd*Math.sin(a)
    if(frame){
      const prior=v.tip||0
      if(v.fall){
        advanceFall(g,v,frame,dt)
        if(!v.fall)g.fallingBikes.delete(v)
      }
      if(slideBike(g,v,frame,p,u,shuntBike,carryBike,dt))v.yaw=yaw
      else blockedBike(g,v,frame,prior)
    }else{
      if(moveCar(g,v,u,p,carSpec(v)))v.yaw=yaw
      delete v.ride;delete v.bank;delete v.pitch
    }
    g.space.reposition(v)
    if(g.mission?.cache===v.id){
      const marker=g.marker&&dist2(g.marker,g.mission.cachePos)<.04
      g.mission.cachePos=add(v.p,v.u,-2.02)
      if(marker)g.marker=g.mission.cachePos.slice()
    }
    if(!v.fall&&(!v.tumble||v.tumble.rest)&&Math.hypot(v.v,v.lateral)<.04&&Math.abs(v.spin)<.018)parkLoose(g,v)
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
