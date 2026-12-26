import {carBounds,carSpec} from './range.js'
import {isBike} from './cycles/catalogue.js'
import {coachPlan,commissioned,upperProfile} from './coach/plan.js'
import {impactNoise} from './impact-noise.js'
import {classics} from './classics.js'
import {Vector3 as V,Euler} from 'three'
import {add,clamp,dist2,hash,lerp,normal,turn} from './geo.js'
import {linked,camper} from './caravan.js'
import {attachRagdoll,Ragdoll} from './ragdoll.js'
import {propertyWalk} from './ragdoll-surfaces.js'
import {streetStep} from '../Elsewhere/src/street-life.js'

// Longitudinal sections through the drivable meshes, in metres.
// Local +X points toward the bonnet, +Z toward the passenger side.
const sections=[
  [[-2.23,1.03],[-1.77,1.1],[-.97,1.415],[.33,1.415],[1.04,1.008],[1.78,.887],[2.23,.735]],
  [[-2.23,.916],[-1.61,1.493],[.323,1.498],[1.06,.99],[1.86,.898],[2.23,.767]],
  [[-2.23,1.394],[-2.02,1.92],[.496,1.964],[1.314,1.312],[1.968,1.121],[2.23,.881]],
  [[-2.23,1.14],[.11,1.14],[.241,1.871],[1.29,1.873],[2.23,1.09]],
  ...classics.map(({profile})=>Array.from({length:profile.length/2},(_,i)=>profile.slice(i*2,i*2+2))),
  [[-camper.x,1.881],[-1.41,2.197],[-.506,2.31],[1.317,2.249],[camper.x,1.742]]
]
const halfLength=2.23
const widths=[.869,.889,.799,.868,...classics.map(v=>v.tune.halfWidth)]
const radius=.291
const startSpeed=2.64

function onLevel(space,z,y){
  return !z.support&&!z.vault?.support&&
    (!!z.metro||!!space.room(z.p,y)?.stairs||z.floorY!==undefined&&
      (!!space.publicFloor(z.p,y)||propertyWalk(space,z.p,y)))
}

// A hand against a stationary door does little harm. A swept collision
// uses only the velocity into the panel, so glancing contact stays cheap.
// Heavy, high-clearance vehicles stand up better than a low, light coupé.
export function infectedWear(v,closing=0){
  const car=carSpec(v)
  const resistance=clamp(1320/car.kg,.66,1.25)*clamp(1.48/car.roof,.84,1.12)
  if(closing<startSpeed)return .18*resistance
  return (.2+.0059*closing*closing)*resistance
}

// Transfer only the closing component. The part of a body accelerated
// by a bumper is small next to a truck but noticeable in a light car.
// A glancing blow leaves the tangent velocity intact. A trailer transfers
// the reaction along the coupling and a bike has no lateral degree of freedom.
export function actorImpact(g,v,car,hit){
  const spec=carSpec(v),damage=infectedWear(v,hit.speed)
  if(v.id===g.driving)g.damageCar(damage)
  else if(!v.wreck)v.hp=Math.max(0,v.hp-damage*(spec.damageScale??1))
  const {nx,nz}=hit
  const fraction=48/(spec.kg+48)
  if(car.id!==v.id||isBike(v)){
    const retain=1-fraction*clamp(hit.speed/Math.max(.1,car.speed))**2
    v.v*=retain
    if(v.lateral)v.lateral*=retain
  }else{
    const closing=v.v*nx+(v.lateral||0)*nz
    const impulse=fraction*clamp(closing,0,hit.speed)
    v.v-=impulse*nx
    v.lateral=(v.lateral||0)-impulse*nz
  }
  if(v.id===g.driving){
    const [x,z]=v.u,lateral=v.lateral||0
    g.speed=Math.hypot(v.v,lateral)
    g.velocity=[x*v.v-z*lateral,z*v.v+x*lateral]
  }
}
const axisY=new V(0,1,0)

// Sweep the moving box in the frame of a standing actor. Looking only at
// distance to the driver's seat misses the bumper and hits passing actors.
function slab(a,b,r){
  if(a>r&&b>r||a< -r&&b< -r)return null
  if(Math.abs(a-b)<1e-8)return [0,1]
  const left=(-r-a)/(b-a),right=(r-a)/(b-a)
  return [Math.max(0,Math.min(left,right)),Math.min(1,Math.max(left,right))]
}
export class VehicleHull{
  constructor(v,previous,dt){
    this.id=v.id;this.v=v.v||0;this.model=v.caravan?widths.length:v.model||0
    // The production line can fit everything from a microcar to a wagon
    // in the same parking slot. Use its actual panels for walker contact.
    const built=!v.caravan&&commissioned(v)
    const plan=built||!v.caravan&&Number.isInteger(v.variant)?coachPlan(v,!!v.wreck):null
    if(plan&&!plan.sections){
      const curve=upperProfile(plan)
      plan.sections=Array.from({length:curve.length/2},(_,i)=>curve.slice(i*2,i*2+2))
    }
    this.profile=plan?plan.sections:sections[this.model]
    // Keep the original space reservation for deck and proximity queries.
    // A narrower production body only makes contact at its visible bumper.
    this.length=built?plan.L*.5:v.caravan?camper.x:plan?carBounds(v).w*.5:halfLength
    this.bumper=plan?plan.L*.5:this.length
    this.lateral=v.lateral||0;this.speed=Math.hypot(this.v,this.lateral)
    this.width=built?plan.payload.width:plan?plan.w:v.caravan?camper.z:widths[this.model]
    // The bike origin runs through the two main wheels. Sweep about the
    // middle of its occupied span so the chair only extends to the right.
    const offsetZ=plan?.sidecar?plan.offset:0
    if(offsetZ)this.width-=offsetZ
    this.p=offsetZ?add(v.p,normal(v.u),offsetZ):v.p.slice()
    this.y=v.y+(v.tumble?0:v.ride||0);this.yaw=v.yaw
    this.capsized=!!v.tumble;this.projected=v.tumble?.width||this.width
    this.u=v.u
    const continuous=dt>0&&previous?.id===v.id&&dist2(this.p,previous.p)<(1+this.speed*dt)**2
    this.from=continuous?previous.p:add(add(this.p,this.u,-this.v*dt),[-this.u[1],this.u[0]],-this.lateral*dt)
    this.axis=continuous?previous.u:this.u
    this.spin=continuous?turn(previous.yaw,v.yaw)/dt:0
    const e=new Euler(v.bank||0,-Math.atan2(v.u[1],v.u[0]),v.pitch||0,'YZX')
    this.front=new V(1,0,0).applyEuler(e)
    this.up=axisY.clone().applyEuler(e)
    this.side=new V(0,0,1).applyEuler(e)
    const offset=v.tumble?.offset||0
    this.origin=new V(this.p[0]-v.u[1]*offset,v.y+(v.ride||0),this.p[1]+v.u[0]*offset)
    this.travel=new V(this.p[0]-this.from[0],continuous?this.y-previous.y:0,this.p[1]-this.from[1])
    // Include a reached-out limb next to the furthest swept corner.
    this.reach2=(Math.max(4.68,Math.hypot(this.length,this.projected)+1.98)+this.travel.length())**2
    this.delta=new V()
  }
  sweep(z,floor){
    if(!this.approach)return this.segment(z,floor)
    const first=this.approach.segment(z,floor)
    if(first)first.t*=this.cut
    if(this.cut===1||first?.speed>=startSpeed)return first
    const second=this.segment(z,floor)
    if(second)second.t=this.cut+(1-this.cut)*second.t
    return second||first
  }
  segment(z,floor){
    const p=z.p
    const a=p[0]-this.p[0],b=p[1]-this.p[1]
    const c=p[0]-this.from[0],d=p[1]-this.from[1]
    const x=a*this.u[0]+b*this.u[1],y=b*this.u[0]-a*this.u[1]
    const x0=c*this.axis[0]+d*this.axis[1],y0=d*this.axis[0]-c*this.axis[1]
    const w=this.projected+radius,reach=this.bumper+radius
    const sx=slab(x0,x,reach),sy=slab(y0,y,w)
    if(!sx||!sy)return
    let t=Math.max(sx[0],sy[0])
    const exit=Math.min(sx[1],sy[1])
    if(t>exit)return
    const dx=x-x0,dy=y-y0
    let u=x0+t*dx,v=y0+t*dy,nx=0,nz=0
    if(Math.abs(u)>this.bumper&&Math.abs(v)>this.projected){
      // A standing actor has a round footprint. At a bumper corner solve
      // for the first point on that arc rather than the expanded square.
      // The normal rotates continuously from a hard hit to a near miss.
      const cx=Math.sign(u)*this.bumper,cz=Math.sign(v)*this.projected
      const qx=u-cx,qz=v-cz,gap=qx*qx+qz*qz-radius*radius
      if(gap>0){
        const toward=-(qx*dx+qz*dy)
        const root=toward*toward-gap*(dx*dx+dy*dy)
        if(toward<=0||root<0)return
        t+=gap/(toward+Math.sqrt(root))
        if(t>exit)return
        u=x0+t*dx;v=y0+t*dy
      }
      const r=Math.hypot(u-cx,v-cz)
      nx=(u-cx)/r;nz=(v-cz)/r
    }else if(reach-Math.abs(u)<w-Math.abs(v))nx=Math.sign(u)||1
    else nz=Math.sign(v)||1
    const base=this.y-this.travel.y*(1-t)+u*this.front.y+(this.capsized?0:v*this.side.y)
    if(Math.abs(floor-base)>.616)return
    const front=Math.abs(nx)>Math.abs(nz),sign=Math.sign(front?nx:nz)
    const side=Math.abs(v)>.034?Math.sign(v):(hash(z.id)&1?1:-1)
    const closing=(this.v-this.spin*v)*nx+(this.lateral+this.spin*u)*nz
    const lateral=clamp(Math.abs(v)/w)
    const speed=Math.max(0,closing)*(1-.273*nx*nx*clamp((lateral-.59)/.41))
    const squeeze=this.bumper*Math.abs(nx)+this.projected*Math.abs(nz)+radius-x*nx-y*nz
    return {front,sign,side,speed,t,squeeze,lateral,nx,nz}
  }
  clear(space,p,floor,t){
    if(this.approach){
      if(t<=this.cut)return this.approach.clear(space,p,floor,t/this.cut)
      t=(t-this.cut)/(1-this.cut)
    }
    return space.cast(lerp(this.from,this.p,t),this.y-this.travel.y*(1-t)+.769,p,floor+.873,.041,this.id)>.994
  }
  positionAt(t){
    if(this.approach){
      if(t<=this.cut)return lerp(this.approach.from,this.approach.p,t/this.cut)
      t=(t-this.cut)/(1-this.cut)
    }
    return lerp(this.from,this.p,t)
  }
  distance2(p){
    const dx=p[0]-this.p[0],dz=p[1]-this.p[1]
    const x=Math.max(0,Math.abs(dx*this.u[0]+dz*this.u[1])-this.bumper)
    const z=Math.max(0,Math.abs(dz*this.u[0]-dx*this.u[1])-this.projected)
    return x*x+z*z
  }
  roofAt(along,radius=0){
    const profile=this.profile
    let i=1
    while(i<profile.length-1&&along>profile[i][0])i++
    const a=profile[i-1],b=profile[i]
    const height=a[1]+(b[1]-a[1])*clamp((along-a[0])/(b[0]-a[0]))
    if(!radius)return height
    // A rolling joint needs the same normal clearance as project().
    const slope=(b[1]-a[1])/(b[0]-a[0])
    return height+radius*Math.sqrt(1+slope*slope)
  }
  // Vertical clearance for lightweight debris carried up over the bonnet.
  // Taper the correction just outside the footprint for a clean release.
  clearance(x,y,z,r,fraction=1){
    if(this.approach&&fraction<1){
      if(fraction<=this.cut)return this.approach.clearance(x,y,z,r,fraction/this.cut)
      fraction=(fraction-this.cut)/(1-this.cut)
    }
    const d=this.delta.set(x,y,z).sub(this.origin)
    if(fraction<1)d.addScaledVector(this.travel,1-fraction)
    const along=d.dot(this.front),side=d.dot(this.side),lift=d.dot(this.up)
    const edge=Math.min(this.bumper+r-Math.abs(along),this.width+r-Math.abs(side))
    if(edge<=-.26||this.up.y<.5)return 0
    return Math.max(0,this.roofAt(along)+r-lift)*clamp(1+edge/.26)/this.up.y
  }
  // Project a sphere onto the closest face of the body, side or sloped
  // roof. Interpolate the car's translation for each physics substep.
  project(p,r,fraction,resolve=true){
    if(this.approach&&fraction<1){
      if(fraction<=this.cut)return this.approach.project(p,r,fraction/this.cut,resolve)
      fraction=(fraction-this.cut)/(1-this.cut)
    }
    const d=this.delta.copy(p).sub(this.origin).addScaledVector(this.travel,1-fraction)
    const x=d.dot(this.front),z=d.dot(this.side),y=d.dot(this.up)
    const dx=this.bumper+r-Math.abs(x),dz=this.width+r-Math.abs(z)
    if(dx<=0||dz<=0||y<-.14)return false
    const profile=this.profile
    let i=1
    while(i<profile.length-1&&x>profile[i][0])i++
    const a=profile[i-1],b=profile[i]
    const slope=(b[1]-a[1])/(b[0]-a[0])
    const dy=a[1]+slope*(x-a[0])+r*Math.sqrt(1+slope*slope)-y
    if(dy<=0)return false
    if(!resolve)return true
    if(dy*dy<Math.min(dx*dx,dz*dz)*(1+slope*slope)){
      const h=dy/(1+slope*slope)
      p.addScaledVector(this.up,h).addScaledVector(this.front,-slope*h)
    }else if(dx<dz)p.addScaledVector(this.front,Math.sign(x||1)*dx)
    else p.addScaledVector(this.side,Math.sign(z||1)*dz)
    return true
  }
}

export class VehicleContacts{
  hulls=[]
  resume(g){
    // Prime the next sweep from the saved hull, before braking or turning
    // can change its velocity. Keep the staggered budget on a dense reload.
    let active=0,loot
    for(const z of g.enemies)if(z.ragdoll){
      const b=z.ragdoll
      if(!b.sleeping)active++
      if(!z.dropped)continue
      loot??=new Map(g.drops.map(d=>[d.id,d]))
      b.loot=loot.get('drop/'+z.id)||null
      if(b.loot&&!b.loot.support)b.loot.y=b.origin.y+.12
    }
    if(!active)return
    this.begin(g,1/60)
    this.active=active
  }
  scatter(g,z,wave,speed,side){
    const floor=z.floorY??g.space.height(z.p)
    if(z.ragdoll)return false
    const deck=z.support||z.vault?.support
    const indoor=onLevel(g.space,z,floor)
    const body=new Ragdoll(z,floor,this.palette?.capture(z),null,{wave,speed,side})
    body.indoor=indoor
    if(deck)body.carId=deck
    delete z.flight
    attachRagdoll(z,body)
    z.speed=z.stagger=z.stuck=0;z.wait=.79;z.reaction=null
    if(!indoor)delete z.floorY
    return true
  }
  begin(g,dt){
    const v=g.vehicles[g.driving]
    const rebound=this.rebound
    this.rebound=null
    if(rebound&&v&&!v.tumble&&rebound.time===g.time&&rebound.from.id===v.id){
      const {at,from,cut}=rebound
      const approach=new VehicleHull({...v,...at},from,dt*cut)
      this.car=new VehicleHull(v,approach,dt*(1-cut))
      this.car.approach=approach
      this.car.cut=cut
      this.car.reach2=(Math.sqrt(approach.reach2)+this.car.travel.length())**2
    }else this.car=v?new VehicleHull(v,this.car,dt):null
    const trailer=linked(g,v)
    this.trailer=trailer?new VehicleHull(trailer,this.trailer,dt):null
    // Street poses advance at 20 Hz even when the survivor renders faster.
    // Give the fleeing driver a separate sweep on the authoritative seat.
    // It never becomes one of the player's driven or rolling vehicles here.
    const roads=g.traffic
    const chase=!g.trafficReplica&&!g.serverReplica&&roads?.escape&&roads.cars.get(roads.escape.id)
    this.getaway=chase?.traffic&&chase.getaway&&chase.driverHP>0?
      new VehicleHull(chase,this.getaway,Math.max(streetStep,dt)):null
    if(g.rolling?.size){
      const previous=this.loose
      this.loose=[]
      for(const other of g.rolling.values()){
        // A loose frame cannot deliver a second car-sized run-over hit.
        if(isBike(other))continue
        this.loose.push(new VehicleHull(other,previous?.find(h=>h.id===other.id),dt))
      }
    }else this.loose=null
    const hulls=this.hulls
    hulls.length=0
    if(this.car)hulls.push(this.car)
    if(this.trailer)hulls.push(this.trailer)
    if(this.loose)hulls.push(...this.loose)
    if(this.getaway)hulls.push(this.getaway)
    this.stride=Math.max(1,Math.ceil((this.active||0)/24))
    this.active=0
  }
  update(horde,z,dt){
    const g=horde.g,fleeing=this.getaway
    let body=z.ragdoll,impact=0
    if(!body&&z.hp<=0)return false
    // A moving wreck or a long bonnet may reach the actor before the
    // nearest vehicle centre. Choose one unobstructed strike in time order.
    let car,hit,floor,best=Infinity
    for(const hull of this.hulls){
      if(dist2(hull.p,z.p)>hull.reach2)continue
      if(body){
        const d=hull.distance2(z.p)
        if(d<best){best=d;car=hull}
        continue
      }
      floor??=z.floorY??g.space.height(z.p)
      const candidate=hull.sweep(z,floor)
      if(!candidate||candidate.speed<startSpeed&&candidate.squeeze<=0)continue
      if(hit){
        const strike=candidate.speed>=startSpeed,prior=hit.speed>=startSpeed
        if(strike===prior?candidate.t>=hit.t:prior)continue
      }
      if(!hull.clear(g.space,z.p,floor,candidate.t))continue
      hit=candidate;car=hull
    }
    const nearby=!!car
    if(hit){
      if(hit.speed>=startSpeed){
        const source=this.palette?.capture(z)
        body=new Ragdoll(z,floor,source,car,hit)
        body.indoor=onLevel(g.space,z,floor)
        attachRagdoll(z,body)
        horde.hurt(z,(hit.speed-1.2)*14,1,car===fleeing?{raider:true,p:car.p}:null,true)
        z.speed=z.stagger=0;z.wait=.75;z.stuck=0;z.reaction=null
        delete z.flight
        if(!body.indoor)delete z.floorY
        if(car===fleeing){
          // The lane traveller owns the speed across steps and saves.
          // Slow the real chase without damaging an unrelated player car.
          const c=g.traffic.sim.travellers.find(a=>a.id===car.id)
          if(c)c.speed*=.967
          g.traffic.cars.get(car.id).v*=.967
        }else{
          const v=car===this.trailer?g.vehicles[g.driving]:g.vehicles[car.id]||g.wreckage[car.id]
          actorImpact(g,v,car,hit)
        }
        if(g.time>=(this.soundAt||0)){
          g.sound('runover',z.p,clamp(.31+hit.speed*.041,.37,.96),floor)
          impactNoise(g,z.p,floor,Math.min(34,11+hit.speed),{vehicle:car.id,world:car===fleeing})
          this.soundAt=g.time+.126
        }
        impact=hit.t
        dt*=Math.max(.12,1-impact)
      }else if(car.distance2(z.p)<radius*radius){
        const [x,z0]=car.u,dx=hit.squeeze+.001
        z.p=g.space.move(z.p,[(x*hit.nx-z0*hit.nz)*dx,(z0*hit.nx+x*hit.nz)*dx],floor,radius,1.6,car.id)
      }
    }
    if(!body)return false
    if(body.sleeping){
      // A re-streamed sector can reset a cache to road level under a prop.
      if(body.loot&&!body.loot.support&&(body.raised||body.indoor))body.loot.y=body.origin.y+.12
      if(body.raised&&(horde.tick+body.seed)%8===0&&g.space.get(z.p)&&
        g.space.topAt(z.p,body.origin.y+.03,body.radii[0])<body.origin.y-.03)body.release()
      else if(!nearby||!body.wake(car))return true
    }
    this.active++
    // Prioritise bodies against the moving vehicle. Stagger distant work
    // when an unusually dense wave is airborne at the same time.
    body.elapsed+=dt
    const reduced=this.stride>1&&!nearby
    if(reduced){
      const d=dist2(g.p,z.p)
      const interval=d<9**2?.034:d<18**2?.051:.1001
      const stride=Math.min(this.stride,Math.max(1,Math.floor(interval/dt)))
      if((horde.tick+body.seed)%stride&&body.elapsed+dt<=interval)return true
    }
    let support=nearby?car:null
    const parked=g.vehicles[body.carId]||g.wreckage?.[body.carId]||g.caravans?.[body.carId]||g.space.decks.get(body.carId)?.v
    if(!support&&parked&&dist2(parked.p,z.p)<10**2){
      const hull=new VehicleHull(parked,null,dt)
      if(dist2(hull.p,z.p)<hull.reach2)support=hull
    }
    body.step(g,z,support,Math.min(body.elapsed,.133),reduced,impact)
    body.elapsed=0
    if(body.recovered){
      delete z.ragdoll
      z.wait=.57;z.sight=0;z.alert=12
    }else if(z.dropped){
      if(body.loot===undefined)body.loot=g.drops.find(d=>d.id==='drop/'+z.id)||null
      if(body.loot&&!body.loot.support){
        body.loot.p[0]=z.p[0];body.loot.p[1]=z.p[1]
        body.loot.y=body.origin.y+.12
      }
    }
    return true
  }
}
