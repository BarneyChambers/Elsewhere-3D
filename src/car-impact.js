import {cars} from './car-models.js'
import {carPair,exchange} from './car-pair.js'
import {indicate} from './vehicle-electrics.js'
import {add,sub,dot,normal,clamp,dist2,facing} from './geo.js'

// Capsule walls against an oriented footprint. Test the car axes and the
// segment normal. The support point gives an off-centre strike its torque.
export function bodyContact(p,u,s,halfLength=2.164,halfWidth=.89){
  const dx=s.a[0]-p[0],dz=s.a[1]-p[1],ex=s.b[0]-p[0],ez=s.b[1]-p[1]
  const a=dx*u[0]+dz*u[1],b=dz*u[0]-dx*u[1]
  const c=ex*u[0]+ez*u[1],d=ez*u[0]-ex*u[1]
  const r=s.r||0,l=halfLength+r,w=halfWidth+r
  const x0=Math.min(a,c),x1=Math.max(a,c),z0=Math.min(b,d),z1=Math.max(b,d)
  if(x0>=l||x1<=-l||z0>=w||z1<=-w)return
  let nx=-1,nz=0,depth=l-x0
  if(l+x1<depth){nx=1;depth=l+x1}
  if(w-z0<depth){nx=0;nz=-1;depth=w-z0}
  if(w+z1<depth){nx=0;nz=1;depth=w+z1}
  const len=Math.hypot(d-b,c-a)
  if(len>.00001){
    const x=(b-d)/len,z=(c-a)/len,h=a*x+b*z
    const penetration=halfLength*Math.abs(x)+halfWidth*Math.abs(z)+r-Math.abs(h)
    if(penetration<=0)return
    if(penetration<depth){nx=h<0?x:-x;nz=h<0?z:-z;depth=penetration}
  }
  const ax=-halfLength*clamp(nx*5,-1,1),az=-halfWidth*clamp(nz*6,-1,1)
  const first=nz*a-nx*b,last=nz*c-nx*d
  const arm=clamp(nz*ax-nx*az,Math.min(first,last),Math.max(first,last))
  const h=halfLength*Math.abs(nx)+halfWidth*Math.abs(nz)
  const x=-h*nx+nz*arm,z=-h*nz-nx*arm
  return {nx,nz,depth,arm,x,z,entity:s.entity}
}

export function dent(v,x,z,strength){
  const damage=v.dents??=[0,0,0,0]
  const side=Math.abs(x)/2.16>Math.abs(z)/.89?(x>0?0:2):(z>0?1:3)
  damage[side]=clamp(damage[side]+strength)
  v.modified=true
}

// Cosmetic damage and an audio cue follow the contact impulse, not the
// speedometer. Scraping along a kerb should never cost a full-speed crash.
function impact(g,v,c,speed,sliding,attenuation){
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
  const other=g.vehicles[c.entity]
  if(other&&other.id!==v.id){
    const local=sub(p,other.p)
    dent(other,dot(local,other.u),dot(local,normal(other.u)),Math.sqrt(loss/84)*.681)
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
  v.p[0]+=wx*(c.depth+.001)
  v.p[1]+=wz*(c.depth+.001)
  const result=exchange(g,v,tune,c,close,v.v*nz-v.lateral*nx)
  if(!result)return
  const {closing,sliding,impulse,friction}=result
  v.v+=impulse*nx-friction*nz
  v.lateral+=impulse*nz+friction*nx
  v.spin=clamp(v.spin+impulse*arm/tune.inertia,-2.86,2.86)
  impact(g,v,c,closing,Math.abs(sliding),clamp(impulse/closing,.39,1))
}

// The steering integrator limits travel to under half a metre per step.
// Resolve contacts in order of penetration, then recheck the corners.
export function moveCar(g,v,u,p,tune){
  const space=g.space,oldP=v.p,oldU=v.u
  v.p=p;v.u=u
  for(let pass=0;pass<4;pass++){
    let best
    const y=v.y+clamp(v.ride||0,-.17,1.9)
    space.each(v.p,2.61,s=>{
      if(s.entity===v.id||s.y>y+tune.roof||s.y+s.h<y+.142)return
      // The driven body solves this pair first. The secondary step still
      // resolves walls and other parked bodies, including chain collisions.
      if(v.rolling&&g.driving&&s.entity===g.driving)return
      const deck=s.entity&&space.decks.get(s.entity)
      const c=deck?carPair(v,deck,tune):bodyContact(v.p,u,s,2.164,tune.halfWidth)
      if(c&&(!best||c.depth>best.depth))best=c
    })
    if(!best)break
    resolve(g,v,best,tune)
    if(dist2(v.p,oldP)>.88**2){
      v.p=oldP;v.u=oldU;v.spin=0;v.v=v.lateral=0
      return false
    }
  }
  for(const along of [-1.86,0,1.86]){
    const q=along?add(v.p,u,along):v.p
    if(!space.get(q)||space.water(q)){
      v.p=oldP;v.u=oldU;v.v=0;v.lateral=0;v.spin=0
      return false
    }
  }
  v.y=space.height(v.p)
  return true
}

export function parkLoose(g,v){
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
    const speed=Math.hypot(v.v,v.lateral)
    const drag=(v.wreck?8.74:6.68)*(1-.26*clamp(g.wet||0)-.27*clamp(g.packSnow||0))
    const fraction=speed>.015?Math.max(0,1-drag*dt/speed):0
    const fwd=v.v*fraction,lat=v.lateral*fraction
    v.spin=Math.sign(v.spin)*Math.max(0,Math.abs(v.spin)*Math.exp(-1.19*dt)-dt*.613)
    const a=v.spin*dt,yaw=v.yaw+a,u=facing(yaw)
    const p=add(add(v.p,v.u,fwd*dt),normal(v.u),lat*dt)
    v.v=fwd*Math.cos(a)+lat*Math.sin(a)
    v.lateral=lat*Math.cos(a)-fwd*Math.sin(a)
    if(moveCar(g,v,u,p,cars[v.model%4]))v.yaw=yaw
    delete v.ride;delete v.bank;delete v.pitch
    g.space.reposition(v)
    if(g.mission?.cache===v.id){
      const marker=g.marker&&dist2(g.marker,g.mission.cachePos)<.04
      g.mission.cachePos=add(v.p,v.u,-2.02)
      if(marker)g.marker=g.mission.cachePos.slice()
    }
    if(Math.hypot(v.v,v.lateral)<.04&&Math.abs(v.spin)<.018)parkLoose(g,v)
  }
}

export function resetCar(v){
  v.v=v.lateral=v.spin=v.steer=v.slip=v.skid=v.load=v.gear=v.rpm=0
  v.pitchRate=v.rollRate=v.accel=v.corner=v.heaveSpeed=v.heave=v.wheelAngle=v.pedal=v.shift=v.thump=0
  if(v.signal!==2)v.signal=0
  v.sweep=0
  v.brake=v.handbrake=v.airborne=false
  v.u=facing(v.yaw)
  delete v.frontLoad;delete v.sideLoad;delete v.supported;delete v.lastGround
  delete v.springY;delete v.ride;delete v.pitch;delete v.bank;delete v.flex
}
