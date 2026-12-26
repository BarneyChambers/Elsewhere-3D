import {StreetNetwork} from '../Elsewhere/src/traffic-network.js'
import {StreetLife,streetRadius,streetStep} from '../Elsewhere/src/street-life.js'
import {validStreetSnapshot} from '../Elsewhere/src/street-archive.js'
import {add,centerBox,clamp,dist2,facing,hash,heading,lerp,mix,normal,roll,tileAt,turn} from './geo.js'
import {bodyContact} from './body-contact.js'
import {coveredBridgeSupport} from './levels.js'
import {camper} from './caravan.js'
import {assignSeries,carBounds} from './range.js'
import {indicate} from './vehicle-electrics.js'
import {validAttire,spawnAttire} from './wardrobe/encounters.js'
import {suspension,vehicleFit} from './vehicle-surface.js'
import {driverExit,recoverGetaway} from './getaway.js'
import {getawayTrail,onStreet,panic,startGetaway} from './getaway-route.js'
import {getawayDistrict} from './road-population.js'

// Every traveller is owned by exactly one of the ambient simulation and
// the player's persistent vehicle collection. Never store references to a
// lane, its neighbours or the physics world on a recoverable vehicle.
function validEscape(a){
  const e=a.getaway
  const range=(n,min,max)=>Number.isFinite(n)&&n>=min&&n<=max
  return !!(e&&!a.walk&&!a.incident&&!a.stop&&!a.fault&&Number.isInteger(e.hp)&&range(e.hp,1,100)&&
    range(e.age,0,120)&&range(e.goal,30,180)&&range(e.pause,-1,6))
}

export function validRoadLife(s){
  const r=s.roadLife
  if(!validStreetSnapshot(r))return false
  if(r.getawayDue!==undefined&&(!Number.isFinite(r.getawayDue)||r.getawayDue<0||r.getawayDue>1500))return false
  return r.agents.every(a=>
    /^street\/[1-9]\d*$/.test(a.id)&&!Object.hasOwn(s.vehicles,a.id)&&
    (a.attire===undefined||a.walk&&validAttire(a.attire))&&
    (a.getaway===undefined||r.agents.length===1&&validEscape(a)))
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
  const walker=a=>{
    if(!a.dead&&!a.driving&&!a.pilot&&!a.helm)list.push({walk:true,p:a.p,y:a.y})
  }
  walker(g)
  if(g.metroParty?.size>1)for(const peer of g.metroParty.values())if(peer!==g)walker(peer)
  if(g.coopWorld?.host&&g.coopWorld.peer)walker(g.coopWorld.peer)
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
    if(!space.get(q)||space.solid(q,y,1.05,1.55,undefined,p)||space.room(q,y))return false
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
    if(coveredBridgeSupport(space,s,p,y))return false
    return bodyContact(p,u,s,2.34,.985)
  },bounds)
}

// The largest car draw range is 169 metres. A client can also be near
// the car while the seat that owns the street simulation is farther away.
function outOfView(g,v){
  const near=actor=>actor?.p&&!actor.dead&&dist2(v.p,actor.p)<=180**2
  if(near(g)||near(g.coopWorld?.peer))return false
  if(g.metroParty?.size>1)for(const peer of g.metroParty.values())if(near(peer))return false
  return true
}

export class RoadLife{
  constructor(g,saved,{preview=false}={}){
    this.seed=g.seedInt
    this.runSeed=hash('getaway/'+g.nonce,g.seedInt)
    // Only explicit atlas traffic previews use the old commuter simulation.
    this.preview=preview
    this.active=!g.benchmark&&(preview?g.mode!=='horde':g.mode==='survival')
    this.cars=new Map()
    this.people=new Map()
    this.reset(saved?.roadLife)
    for(const id of Object.keys(g.vehicles))if(/^street\/[1-9]\d{0,9}$/.test(id))
      this.sim.serial=Math.max(this.sim.serial,Number(id.slice(7)))
  }
  reset(saved){
    if(this.escape)this.retireGetaway(this.escape.id)
    this.cars.clear()
    this.people.clear()
    this.net=new StreetNetwork()
    const serial=this.sim?.serial||0
    this.sim=new StreetLife(this.net,this.seed,saved,c=>{
      const {w,d}=carBounds(traveller(c,this.seed))
      return {length:w,width:d}
    })
    this.sim.serial=Math.max(serial,this.sim.serial)
    // Stagger the first sighting across the run. Only 40 / 1420 of
    // starts are even eligible during the first two minutes of street time.
    this.due=saved?.getawayDue??this.due??80+1420*roll(this.runSeed)
    this.retry=this.searchRound=this.restoreWait=this.exitWait=0
    this.showcase=false
    this.location={}
    this.escape=null
    if(!this.preview){
      // Pre-overhaul saves retain recovered cars and reserved IDs, never
      // the old background walkers or commuter fleet.
      this.sim.pending=this.sim.pending.filter(validEscape)
      const a=this.sim.pending[0]
      if(a){
        this.escape={...a.getaway,id:a.id,pool:this.cars}
        this.pursuitWait=.75
      }
    }
    this.resuming=new Map(this.sim.pending.filter(a=>a.walk&&a.attire).map(a=>[a.id,a.attire]))
    this.frames=new WeakMap()
    this.acc=0
  }
  attach(d){
    if(!this.active||!d.streets)return
    this.net.attach(d.key,d.streets)
    // Only the fleeing driver's private graph runs red lights. Leave the
    // shared map, signal renderer and atlas traffic previews untouched.
    if(!this.preview)for(const e of this.net.patches.get(d.key).edges)e.signal=null
  }
  detach(key){
    if(!this.active)return
    this.net.detach(key)
    for(const c of this.sim.travellers.slice()){
      if(this.net.edges.get(c.edge.id)===c.edge&&tileAt(c.p)!==key)continue
      if(this.retireGetaway(c.id))continue
      this.sim.remove(c)
      ;(c.walk?this.people:this.cars).delete(c.id)
    }
  }
  // A guest can temporarily display a leader's different street car under
  // the same plate. Retire only the local event, even if its sector unloads
  // while the on-screen fleet belongs to the relay.
  retireGetaway(id){
    const e=this.escape
    if(!e||e.id!==id)return false
    const c=this.sim.travellers.find(a=>a.id===id)
    if(c)this.sim.remove(c)
    if(this.sim.pending.length)this.sim.pending=this.sim.pending.filter(a=>a.id!==id)
    e.pool.delete(id)
    this.escape=null
    return true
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
      if(v.getaway){
        out.ride=mix(f.ride??v.ride??0,v.ride??0,t)
        out.pitch=mix(f.pitch??v.pitch??0,v.pitch??0,t)
        out.bank=mix(f.bank??v.bank??0,v.bank??0,t)
        out.steer=mix(f.steer??v.steer??0,v.steer??0,t)
      }else out.ride=undefined
    }
    return f.out
  }
  snapshot(){
    const snapshot=this.sim.snapshot()
    if(!this.preview){
      snapshot.getawayDue=this.due
      const e=this.escape
      if(e&&!this.sim.pending.length)for(const a of snapshot.agents)if(a.id===e.id){
        const hp=e.pool.get(e.id)?.driverHP??e.hp
        a.getaway={hp,age:e.age,goal:e.goal,pause:e.pause}
      }
      return snapshot
    }
    // Extend only the game's save. The atlas restores the exact same path
    // and IDs, and never needs to know how the renderer dresses a walker.
    for(const a of snapshot.agents)if(a.walk){
      const person=this.people.get(a.id)
      if(person?.attire)a.attire=person.attire
    }
    return snapshot
  }
  requestGetaway(g,{showcase=false}={}){
    if(!this.active||this.preview||this.escape||g.serverReplica||g.trafficReplica||g.rules?.population===0)return false
    this.showcase=showcase
    this.searchRound=this.retry=this.due=0
    this.update(g,0,true)
    return true
  }
  trail(v){
    const c=this.sim.travellers.find(a=>a.id===v.id)
    return c&&this.cars.get(v.id)===v?getawayTrail(c):[]
  }
  schedule(g,dt,requested){
    if(!onStreet(g,this.net,this.location))return false
    this.due=Math.max(0,this.due-dt)
    if(this.due>0||(this.retry-=dt)>0)return false
    if(!requested&&!this.showcase&&!getawayDistrict(g)){
      this.retry=2
      return false
    }
    const search={showcase:this.showcase,round:this.searchRound,denied:0}
    this.escape=startGetaway(g,this.sim,this.runSeed,(p,e)=>clear(g.space,p,e,'car'),search)
    this.showcase=false
    if(!this.escape){
      if(search.denied)this.searchRound++
      this.retry=search.denied?10:2
      return false
    }
    this.searchRound=0
    this.escape.pool=this.cars
    this.acc=this.exitWait=0
    this.pursuitWait=.75
    this.due=900+600*roll(this.runSeed,this.sim.attempt)
    return true
  }
  update(g,dt,requested=false){
    if(!this.active||!this.net.patches.size||g.serverReplica||g.trafficReplica)return
    if(this.escape&&this.sim.pending.length&&!this.net.edges.has(this.sim.pending[0].edge)){
      // A save at a streaming fringe can reference a sector that is no
      // longer in the load ring. Don't stall all future encounters there.
      this.restoreWait+=dt
      if(this.restoreWait>8)this.retireGetaway(this.escape.id)
      return
    }
    const fresh=!this.preview&&!this.escape
    if(fresh&&!this.schedule(g,dt,requested))return
    // Dispatch the first pursuit at the checked position, even on a
    // long frame. Move only once the car and its pursuers both exist.
    if(!fresh)this.acc+=dt
    if(!fresh&&dt&&this.acc<streetStep-1e-9)return
    const ctx={mode:g.mode,focus:g.p,minute:g.clock,radius:streetRadius,
      auto:this.preview,
      clearLane:(p,u,y)=>(this.preview||g.space.get(p)&&!g.space.water(p,g.space.height(p,y)))&&laneClear(g.space,p,u,y),
      walkable:(p,y)=>g.space.get(p)&&!g.space.solid(p,g.space.height(p,y),.28),
      obstacles:blockers(g),canPlace:(p,e,kind,u)=>clear(g.space,p,e,kind,u)}
    if(fresh||!dt||this.sim.pending.length){
      const pending=this.sim.pending[0]
      this.sim.step(0,{...ctx,time:g.time,auto:this.preview&&!pending})
      if(this.escape&&pending&&!this.sim.pending.length){
        // Atlas commuters normally resume within the posted speed limit.
        const c=this.sim.travellers[0]
        if(c){c.speed=pending.speed;c.risk=1}
      }
    }
    while(this.acc>=streetStep-1e-9){
      this.acc-=streetStep
      ctx.time=g.time-this.acc
      const c=this.escape&&this.sim.travellers[0]
      if(c){
        this.exitWait-=streetStep
        this.pursuitWait-=streetStep
        panic(g,c,this.escape,this.cars.get(c.id),streetStep)
      }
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
        if(v.getaway){f.ride=v.ride;f.bank=v.bank;f.pitch=v.pitch;f.steer=v.steer}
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
      if(this.escape?.id===v.id){
        v.getaway=true
        v.driverHP??=this.escape.hp
        suspension(g.space,v,vehicleFit[v.model])
      }
      v.headlights=dark&&!c.parked
      // An audible, visible opening at the driver door. Keep one blink
      // phase for the whole stop, even across lane and lighting changes.
      const stalled=v.getaway&&this.escape.pause>0
      v.brake=stalled||!!c.braking&&!c.parked
      const travel=v.v<0?v.v*streetStep:Math.max(.09,streetStep*v.v)
      v.wheelAngle=clamp(steer*2.55/travel,-.51,.51)
      if(v.getaway)v.steer=v.wheelAngle/.51
      const signal=stalled?2:c.indicator||0
      if((v.signal||0)!==signal)indicate(v,signal,g.time)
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
    if(this.escape&&!this.sim.pending.length){
      const c=this.sim.travellers[0],v=this.cars.get(this.escape.id)
      if(!c||!v){
        this.retireGetaway(this.escape.id)
        return
      }
      const stranded=c.stopped>8&&Math.abs(v.v)<.35
      if((stranded||this.escape.age>60||dist2(v.p,g.p)>streetRadius**2)&&outOfView(g,v)){
        this.retireGetaway(v.id)
        g.reindex(false)
        return
      }
      // A chase timeout alone never throws the driver out at speed. If
      // blocked, keep the live occupant until a clear landing opens up.
      if(stranded&&this.exitWait<=0){
        if(recoverGetaway(g,v,'flee'))return
        this.exitWait=.5
      }
      if(fresh||this.pursuitWait<=1e-9){
        this.pursuitWait=.75
        g.getawayPursuit?.(v,fresh)
      }
    }
  }
  recover(g,v,kind){
    if(!v?.traffic||this.cars.get(v.id)!==v||Object.hasOwn(g.vehicles,v.id))return false
    const eject=v.getaway&&kind==='collision',hp=v.driverHP
    const pose=eject&&driverExit(g,v)
    if(eject&&!pose)return false
    if(!this.retireGetaway(v.id)){
      const c=this.sim.travellers.find(a=>a.id===v.id)
      if(c)this.sim.remove(c)
    }
    this.cars.delete(v.id)
    delete v.getaway
    delete v.driverHP
    delete v.traffic
    // A moving car invalidates its suspension every tick. A persistent
    // car must omit that cache until it has a measured ride height.
    if(v.ride===undefined)delete v.ride
    v.modified=true
    if(['breakdown','abandoned','collision'].includes(kind))v.incident=kind
    if(kind==='breakdown')v.hp=0
    if(kind==='abandoned')v.fuel=0
    v.brake=v.headlights=false
    v.signal=0
    indicate(v,2,g.time)
    g.vehicles[v.id]=v
    if(eject)g.getawayDriverOut?.(v,pose,'flee',hp)
    return true
  }
}
