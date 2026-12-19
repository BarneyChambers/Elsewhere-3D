import {StreetNetwork} from '../Elsewhere/src/traffic-network.js'
import {StreetLife,streetRadius,streetStep} from '../Elsewhere/src/street-life.js'
import {validStreetSnapshot} from '../Elsewhere/src/street-archive.js'
import {add,centerBox,clamp,facing,heading,lerp,mix,normal,roll,tileAt,turn} from './geo.js'
import {bodyContact} from './body-contact.js'
import {camper} from './caravan.js'
import {assignSeries,carBounds} from './range.js'
import {indicate} from './vehicle-electrics.js'
import {validAttire,spawnAttire} from './wardrobe/encounters.js'

// Every traveller is owned by exactly one of the ambient simulation and
// the player's persistent vehicle collection. Never store references to a
// lane, its neighbours or the physics world on a recoverable vehicle.
export function validRoadLife(s){
  return validStreetSnapshot(s.roadLife)&&s.roadLife.agents.every(a=>
    /^street\/[1-9]\d*$/.test(a.id)&&!Object.hasOwn(s.vehicles,a.id)&&
    (a.attire===undefined||a.walk&&validAttire(a.attire)))
}

function traveller(c,seed){
  const id=c.id
  if(c.walk)return {id,seed:c.seed,walk:true}
  const model=[0,0,1,1,2,3,4,5,6,7,8,9][c.seed%12]
  const v={id,model,type:'car',traffic:true,hp:100,fuel:20+roll(c.seed,7)*55}
  assignSeries(v,seed)
  return v
}

function blockers(g){
  const list=[]
  // Decks already describe the loaded, physical fleet. A wreck moved
  // by the player has changed owners but still has only one footprint.
  for(const {v,w,d,wreck,offset} of g.space.decks.values()){
    // Traffic can drive beyond its spawn radius between retirements.
    // Test distance from each approaching car in the shared solver.
    if(v.traffic)continue
    const curb=!v.incident&&!v.rolling&&v.id!==g.driving&&(wreck||v.generated||v.parked)
    // Match the collision deck. A fallen bike or a sidecar can extend
    // into the lane even when its tyre line stays clear of traffic.
    const p=offset?add(v.p,normal(v.u),offset):v.p
    const width=v.tumble?v.tumble.width*2:d
    list.push({p,u:v.u,y:v.y,speed:v.v||0,curb,incident:v.incident,length:w,width})
  }
  for(const t of Object.values(g.caravans))if(g.space.get(t.p)){
    const curb=!!t.puller&&t.puller!==g.driving&&!t.rolling
    list.push({p:t.p,u:t.u,y:t.y,curb,length:camper.x*2,width:camper.z*2})
  }
  if(!g.driving&&!g.pilot&&!g.helm)list.push({walk:true,p:g.p,y:g.y})
  const a=g.partner
  if(a&&!a.ride&&a.p)list.push({walk:true,p:a.p,y:a.y})
  return list
}

function clear(space,p,e,kind,u=e.u){
  if(!space.get(p))return false
  const y=space.height(p,e.ya)
  if(!e.deck&&space.water(p,y))return false
  if(kind==='walk')return !space.solid(p,y,.32)
  for(const x of [-1.47,0,1.47]){
    const q=x?add(p,u,x):p
    if(!space.get(q)||space.solid(q,y,1.05,1.55)||space.room(q,y))return false
  }
  return true
}

function laneClear(space,p,u,ref){
  const y=space.height(p,ref),radius=2.58
  // The 2.54 m half-diagonal fits at any heading. Space pads wall
  // extents for both axes. Keep the full scan for a degenerate turn.
  const bounds=u[0]*u[0]+u[1]*u[1]>.999999?centerBox(p,radius):undefined
  return !space.each(p,radius,s=>{
    if(s.entity&&space.decks.has(s.entity)||s.y>y+1.42||s.y+s.h<y+.04)return false
    return bodyContact(p,u,s,2.34,.985)
  },bounds)
}

export class RoadLife{
  constructor(g,saved){
    this.seed=g.seedInt
    this.active=g.mode!=='horde'&&!g.benchmark
    this.cars=new Map()
    this.people=new Map()
    this.reset(saved?.roadLife)
  }
  reset(saved){
    this.cars.clear()
    this.people.clear()
    this.net=new StreetNetwork()
    const serial=this.sim?.serial||0
    this.sim=new StreetLife(this.net,this.seed,saved,c=>{
      const {w,d}=carBounds(traveller(c,this.seed))
      return {length:w,width:d}
    })
    this.sim.serial=Math.max(serial,this.sim.serial)
    this.resuming=new Map(this.sim.pending.filter(a=>a.walk&&a.attire).map(a=>[a.id,a.attire]))
    this.frames=new WeakMap()
    this.acc=0
  }
  attach(d){
    if(this.active&&d.streets)this.net.attach(d.key,d.streets)
  }
  detach(key){
    if(!this.active)return
    this.net.detach(key)
    for(const c of this.sim.travellers.slice()){
      if(this.net.edges.get(c.edge.id)===c.edge&&tileAt(c.p)!==key)continue
      this.sim.remove(c)
      ;(c.walk?this.people:this.cars).delete(c.id)
    }
  }
  // Interpolate the rendered body and its occupant together. The
  // collision deck and the save always use the completed simulation step.
  advanceReplica(dt){
    this.acc=Math.min(streetStep,this.acc+dt*streetStep*10)
  }
  pose(v){
    const f=this.frames.get(v)
    if(!f)return v
    const t=clamp(this.acc/streetStep)
    if(f.t!==t){
      f.t=t
      const out=f.out
      out.p=lerp(f.p,v.p,t)
      out.yaw=f.yaw+turn(f.yaw,v.yaw)*t
      out.u=facing(out.yaw)
      out.y=mix(f.y,v.y,t)
      out.travel=mix(f.travel,v.travel,t)
      out.ride=undefined
    }
    return f.out
  }
  snapshot(){
    const snapshot=this.sim.snapshot()
    // Extend only the game's save. The atlas restores the exact same path
    // and IDs, and never needs to know how the renderer dresses a walker.
    for(const a of snapshot.agents)if(a.walk){
      const person=this.people.get(a.id)
      if(person?.attire)a.attire=person.attire
    }
    return snapshot
  }
  update(g,dt){
    if(!this.active||!this.net.patches.size)return
    this.acc+=dt
    if(dt&&this.acc<streetStep-1e-9)return
    const ctx={mode:g.mode,focus:g.p,minute:g.clock,radius:streetRadius,
      clearLane:(p,u,y)=>laneClear(g.space,p,u,y),
      walkable:(p,y)=>g.space.get(p)&&!g.space.solid(p,g.space.height(p,y),.28),
      obstacles:blockers(g),canPlace:(p,e,kind,u)=>clear(g.space,p,e,kind,u)}
    if(!dt)this.sim.step(0,{...ctx,time:g.time,auto:!this.sim.pending.length})
    while(this.acc>=streetStep-1e-9){
      this.acc-=streetStep
      ctx.time=g.time-this.acc
      this.sim.step(streetStep,ctx)
    }
    const dark=g.dark||g.rain>.46
    let changed=false
    const seen=new Set()
    for(const c of this.sim.travellers){
      const pool=c.walk?this.people:this.cars
      if(!g.space.get(c.p))continue
      seen.add(c.id)
      let v=pool.get(c.id)
      if(!v){
        v=traveller(c,this.seed)
        if(c.walk){
          v.attire=this.resuming.get(c.id)??spawnAttire(g,g.space.get(c.p),c.id,c.p)
          this.resuming.delete(c.id)
        }
        pool.set(v.id,v)
        if(!c.walk)changed=true
      }else{
        let f=this.frames.get(v)
        if(!f){f={out:Object.create(v)};this.frames.set(v,f)}
        f.p=v.p;f.y=v.y;f.yaw=v.yaw;f.travel=v.travel;f.t=-1
      }
      const yaw=heading(c.u),steer=turn(v.yaw??yaw,yaw)
      v.p=c.p;v.yaw=yaw;v.u=c.u;v.v=c.speed
      // Reversing adds to the odometer and subtracts from wheel rotation.
      v.travel=c.metres-2*(c.reversed||0)
      if(c.waiting==='reversing'){
        v.v=-1.96
        v.gear=-1
      }else v.gear=1
      if(c.walk){
        const prev=this.frames.get(v)
        if(prev)v.yaw=prev.yaw+clamp(steer,-.33,.33)
        v.y=g.space.ground(c.p,c.y??v.y)
        continue
      }
      v.y=g.space.height(c.p,c.y??v.y)
      v.ride=undefined
      v.headlights=dark&&!c.parked
      v.brake=!!c.braking&&!c.parked
      const travel=v.v<0?v.v*streetStep:Math.max(.09,streetStep*v.v)
      v.wheelAngle=clamp(steer*2.55/travel,-.51,.51)
      if((v.signal||0)!==(c.indicator||0))indicate(v,c.indicator||0,g.time)
      if(v.signal)v.signalUntil=g.time+1
      v.parked=!!c.parked
      if(!changed)g.space.reposition(v)
    }
    for(const id of this.cars.keys())if(!seen.has(id)){this.cars.delete(id);changed=true}
    for(const id of this.people.keys())if(!seen.has(id))this.people.delete(id)
    for(const c of this.sim.travellers.slice())if(c.incident){
      this.recover(g,this.cars.get(c.id),c.incident)
    }
    if(changed)g.reindex(false)
  }
  recover(g,v,kind){
    if(!v?.traffic)return
    const c=this.sim.travellers.find(a=>a.id===v.id)
    if(c)this.sim.remove(c)
    this.cars.delete(v.id)
    delete v.traffic
    // A moving car invalidates its suspension every tick. A persistent
    // car must omit that cache until it has a measured ride height.
    if(v.ride===undefined)delete v.ride
    v.modified=true
    v.incident=kind
    if(kind==='breakdown')v.hp=0
    if(kind==='abandoned')v.fuel=0
    v.brake=v.headlights=false
    v.signal=0
    indicate(v,2,g.time)
    g.vehicles[v.id]=v
  }
}
