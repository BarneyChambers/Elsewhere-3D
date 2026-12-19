import {carSpec,series} from './range.js'
import {coachPlan,commissioned,upperProfile} from './coach/plan.js'
import {bodyPoint} from './body-style.js'
import {classics} from './classics.js'
import {Vector3 as V,Euler} from 'three'
import {add,clamp,dist2,hash,normal,turn} from './geo.js'
import {linked,camper} from './caravan.js'
import {Ragdoll} from './ragdoll.js'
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
const outlines=new Map()
function profileFor(model,k){
  if(!model?.shape)return sections[k]
  let line=outlines.get(model)
  if(!line){
    line=sections[k].map(a=>bodyPoint(model.shape,...a))
    outlines.set(model,line)
  }
  return line
}
const widths=[.869,.889,.799,.868,...classics.map(v=>v.tune.halfWidth)]
const radius=.291
const startSpeed=2.64

// A hand against a stationary door does little harm. A swept collision
// uses only the velocity into the panel, so glancing contact stays cheap.
// Heavy, high-clearance vehicles stand up better than a low, light coupé.
export function infectedWear(v,closing=0){
  const car=carSpec(v)
  const resistance=clamp(1320/car.kg,.66,1.25)*clamp(1.48/car.roof,.84,1.12)
  if(closing<startSpeed)return .18*resistance
  return (.2+.0059*closing*closing)*resistance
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
    const model=v.caravan?null:series(v)
    const plan=!v.caravan&&commissioned(v)?coachPlan(v):null
    if(plan&&!plan.sections){
      const curve=upperProfile(plan)
      plan.sections=Array.from({length:curve.length/2},(_,i)=>curve.slice(i*2,i*2+2))
    }
    this.profile=plan?plan.sections:profileFor(model,this.model)
    this.length=plan?plan.L*.5:v.caravan?camper.x:model.shape?model.tune.halfLength+.066:halfLength
    this.lateral=v.lateral||0;this.speed=Math.hypot(this.v,this.lateral)
    this.width=plan?plan.payload.width:v.caravan?camper.z:model.shape?model.tune.halfWidth:widths[this.model]
    // The bike origin runs through the two main wheels. Sweep about the
    // middle of its occupied span so the chair only extends to the right.
    const offsetZ=plan?.sidecar?plan.offset:0
    if(offsetZ)this.width-=offsetZ
    this.p=offsetZ?add(v.p,normal(v.u),offsetZ):v.p.slice()
    this.y=v.y+(v.tumble?0:v.ride||0);this.yaw=v.yaw
    this.capsized=!!v.tumble;this.projected=v.tumble?.width||this.width
    this.u=v.u
    const continuous=previous?.id===v.id&&dist2(this.p,previous.p)<(1+this.speed*dt)**2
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
    this.delta=new V()
  }
  sweep(z,floor){
    const p=z.p
    const a=p[0]-this.p[0],b=p[1]-this.p[1]
    const c=p[0]-this.from[0],d=p[1]-this.from[1]
    const x=a*this.u[0]+b*this.u[1],y=b*this.u[0]-a*this.u[1]
    const x0=c*this.axis[0]+d*this.axis[1],y0=d*this.axis[0]-c*this.axis[1]
    if(Math.abs(floor-this.y-x*this.front.y-(this.capsized?0:y*this.side.y))>.616)return
    const w=this.projected+radius,reach=this.length+radius
    const sx=slab(x0,x,reach),sy=slab(y0,y,w)
    if(!sx||!sy)return
    const t=Math.max(sx[0],sy[0])
    if(t>Math.min(sx[1],sy[1]))return
    const u=x0+t*(x-x0),v=y0+t*(y-y0)
    const front=reach-Math.abs(u)<w-Math.abs(v)
    const sign=Math.sign(front?u:v)||1
    const side=Math.abs(v)>.034?Math.sign(v):(hash(z.id)&1?1:-1)
    const closing=front?(this.v-this.spin*v)*sign:(this.lateral+this.spin*u)*sign
    const squeeze=front?reach-x*sign:w-y*sign
    const lateral=clamp(Math.abs(v)/w)
    const speed=Math.max(0,closing)*(front?1-.273*clamp((lateral-.59)/.41):1)
    return {front,sign,side,speed,t,squeeze,lateral}
  }
  roofAt(along){
    const profile=this.profile
    let i=1
    while(i<profile.length-1&&along>profile[i][0])i++
    const a=profile[i-1],b=profile[i]
    return a[1]+(b[1]-a[1])*clamp((along-a[0])/(b[0]-a[0]))
  }
  // Vertical clearance for lightweight debris carried up over the bonnet.
  // Taper the correction just outside the footprint for a clean release.
  clearance(x,y,z,r){
    const d=this.delta.set(x,y,z).sub(this.origin)
    const along=d.dot(this.front),side=d.dot(this.side),lift=d.dot(this.up)
    const edge=Math.min(this.length+r-Math.abs(along),this.width+r-Math.abs(side))
    if(edge<=-.26||this.up.y<.5)return 0
    return Math.max(0,this.roofAt(along)+r-lift)*clamp(1+edge/.26)/this.up.y
  }
  // Project a sphere onto the closest face of the body, side or sloped
  // roof. Interpolate the car's translation for each physics substep.
  project(p,r,fraction,resolve=true){
    const d=this.delta.copy(p).sub(this.origin).addScaledVector(this.travel,1-fraction)
    const x=d.dot(this.front),z=d.dot(this.side),y=d.dot(this.up)
    const dx=this.length+r-Math.abs(x),dz=this.width+r-Math.abs(z)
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
  scatter(g,z,wave,speed,side){
    const floor=z.floorY??g.space.height(z.p)
    if(z.ragdoll)return false
    const deck=z.support||z.vault?.support
    const indoor=!deck&&(!!z.metro||!!g.space.room(z.p,floor)?.stairs)
    const body=new Ragdoll(z,floor,this.palette?.capture(z),null,{wave,speed,side})
    body.indoor=indoor
    if(deck)body.carId=deck
    delete z.flight
    Object.defineProperty(z,'ragdoll',{value:body,writable:true,configurable:true})
    z.speed=z.stagger=z.stuck=0;z.wait=.79;z.reaction=null
    if(!indoor)delete z.floorY
    return true
  }
  begin(g,dt){
    const v=g.vehicles[g.driving]
    this.car=v?new VehicleHull(v,this.car,dt):null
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
        this.loose.push(new VehicleHull(other,previous?.find(h=>h.id===other.id),dt))
      }
    }else this.loose=null
    this.stride=Math.max(1,Math.ceil((this.active||0)/24))
    this.active=0
  }
  update(horde,z,dt){
    const g=horde.g
    let car=this.car
    if(this.trailer&&dist2(this.trailer.p,z.p)<dist2(car.p,z.p))car=this.trailer
    if(this.loose){
      // A displaced wreck can reach an actor before the driver does.
      let best=car?dist2(car.p,z.p):Infinity
      for(const hull of this.loose){
        const d=dist2(hull.p,z.p)
        if(d<best){best=d;car=hull}
      }
    }
    let body=z.ragdoll
    let nearby=car&&dist2(car.p,z.p)<(4.68+car.speed*dt)**2
    const fleeing=this.getaway
    const close=fleeing&&dist2(fleeing.p,z.p)<(4.68+fleeing.speed*Math.max(streetStep,dt))**2
    if(close&&(!nearby||body&&dist2(fleeing.p,z.p)<dist2(car.p,z.p))){
      car=fleeing
      nearby=true
    }
    if(!body&&nearby){
      const floor=z.floorY??g.space.height(z.p)
      let hit=car.sweep(z,floor)
      // A nearby stationary player car can be closer to an actor's feet
      // than the moving bumper which actually struck them.
      if(close&&car!==fleeing){
        const other=fleeing.sweep(z,floor)
        if(other&&(!hit||hit.speed<startSpeed&&other.speed>=startSpeed)){
          hit=other
          car=fleeing
        }
      }
      if(hit&&hit.speed>=startSpeed&&g.space.cast(car.p,car.y+.769,z.p,floor+.873,.041,car.id)>.994){
        const source=this.palette?.capture(z)
        body=new Ragdoll(z,floor,source,car,hit)
        // A snapshot stores the position, health and fall state. Transient
        // physics buffers and renderer references never enter a save file.
        Object.defineProperty(z,'ragdoll',{value:body,writable:true,configurable:true})
        horde.hurt(z,(hit.speed-1.2)*14,1,car===fleeing?{raider:true,p:car.p}:null,true)
        z.speed=z.stagger=0;z.wait=.75;z.stuck=0;z.reaction=null
        delete z.flight;delete z.floorY
        if(car===fleeing){
          // The lane traveller owns the speed across steps and saves.
          // Slow the real chase without damaging an unrelated player car.
          const c=g.traffic.sim.travellers.find(a=>a.id===car.id)
          if(c)c.speed*=.967
          g.traffic.cars.get(car.id).v*=.967
        }else{
          const v=car===this.trailer?g.vehicles[g.driving]:g.vehicles[car.id]||g.wreckage[car.id]
          const damage=infectedWear(v,hit.speed)
          if(v.id===g.driving)g.damageCar(damage)
          else if(!v.wreck)v.hp=Math.max(0,v.hp-damage)
          v.v*=.967
          if(v.lateral)v.lateral*=.967
          if(v.id===g.driving)g.speed=Math.hypot(v.v,v.lateral||0)
        }
        if(g.time>=(this.soundAt||0)){
          g.sound('runover',z.p,clamp(.31+hit.speed*.041,.37,.96))
          this.soundAt=g.time+.126
        }
        dt*=Math.max(.12,1-hit.t)
      }else if(z.hp>0&&hit&&hit.squeeze>0){
        const n=hit.front?car.front:car.side
        const dx=hit.sign*(hit.squeeze+.001)
        z.p=g.space.move(z.p,[n.x*dx,n.z*dx],floor,radius,1.6,car.id)
      }
    }
    if(!body)return false
    if(body.sleeping){
      if(!nearby||!body.wake(car))return true
    }
    this.active++
    // Prioritise bodies against the moving vehicle. Stagger distant work
    // when an unusually dense wave is airborne at the same time.
    body.elapsed+=dt
    if(!nearby&&this.stride>1&&(horde.tick+body.seed)%this.stride)return true
    let support=nearby?car:null
    const parked=g.vehicles[body.carId]||g.wreckage?.[body.carId]||g.caravans?.[body.carId]||g.space.decks.get(body.carId)?.v
    if(!support&&parked&&dist2(parked.p,z.p)<4.68**2)support=new VehicleHull(parked,null,dt)
    body.step(g,z,support,Math.min(body.elapsed,.097),this.stride>1&&!nearby)
    body.elapsed=0
    if(body.recovered){
      delete z.ragdoll
      z.wait=.57;z.sight=0;z.alert=12
    }else if(z.dropped){
      const loot=g.drops.find(d=>d.id==='drop/'+z.id)
      if(loot){loot.p=z.p.slice();loot.y=body.origin.y+.12}
    }
    return true
  }
}
