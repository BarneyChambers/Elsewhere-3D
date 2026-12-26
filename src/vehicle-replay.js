import {driveStep,roadSpeed} from './chassis.js'
import {moveCar} from './car-impact.js'
import {advanceTow,towLoad} from './tow.js'
import {handling} from './tuning.js'
import {add,dist2,facing,normal} from './geo.js'
import {isBike} from './cycles/catalogue.js'
import {cargoWeight} from './items.js'

// Keep only motor controls. Browser input objects (including a gamepad)
// are reused and mutated between samples.
export function motorInput(i){
  const {w,a,s,d,run,jump,slow,looking,pad}=i
  return {w,a,s,d,run,jump,slow,looking,pad:pad&&{
    gas:pad.gas,steer:pad.steer,opposed:pad.opposed,lock:pad.lock,slow:pad.slow}}
}

// Only the driver and the passenger need these physical inputs. Keep
// inventory, other controls and view angles out of the cabin sample.
export function driveState(g,input){
  const id=g.driving,v=g.vehicles[id]
  if(!v)return
  return {load:g.load,cargo:cargoWeight(g,'boot/'+id),tow:v.tow?cargoWeight(g,v.tow):0,
    partner:g.partner?.ride===id,rider:!!g.passengerOf?.(id),input:input&&motorInput(input),
    contact:g.carImpact?.id===id&&g.time-g.carImpact.time<.24?
      {id,time:g.carImpact.time,speed:g.carImpact.speed}:undefined,
    thumpAt:g.thumpAt>g.time?g.thumpAt:0}
}

// Each receiver gets replacement channels. A stationary car can be absent
// for several successive acknowledgements even if local inputs moved it.
export function driveBaseline(g,f,previous){
  const id=g.driving||g.passenger
  if(!id)return
  const updates=f.transport
  if(!updates&&previous?.car.id===id)return previous
  const live=updates?.cars.find(v=>v.id===id)||g.vehicles[id]
  if(!live)return
  const {runs,...car}=live
  const trailer=car.tow&&(updates?.trailers.find(t=>t.id===car.tow)||g.caravans[car.tow])
  const moving=updates?.cars.filter(v=>v.id!==id&&updates.drivers[v.id]&&
    dist2(v.p,car.p)<(24+roadSpeed(v)+roadSpeed(car))**2).map(v=>v.id)
  return structuredClone({car,trailer,moving,motion:updates?.motion,driver:updates?.drivers[id]})
}

// The normal collision solver may wake a parked car, displace a bin or
// break a fence. Share the read-only terrain and grid queries, but give
// each replay private moving walls, rigid bodies and breakable records.
function contactSpace(g,sim,car,trailer){
  const live=g.space,space=Object.create(live)
  const detached=new Set(),copied=new WeakMap()
  space.decks=new Map()
  space.vehicleCells=null
  space.vicinity=new WeakMap()
  space.dynamic=live.dynamic.slice()
  space.sectors=new Map()
  space.level=live.level.bind(live)
  function ownWalls(start){
    if(start==null)return
    for(let i=start;i<start+4;i++)space.dynamic[i]={...live.dynamic[i]}
  }
  function ownBody(id){
    if(space.decks.has(id))return
    const deck=live.decks.get(id)
    if(!deck)return
    const v=car.id===id?car:structuredClone(deck.v)
    if(g.vehicles[id])sim.vehicles[id]=v
    if(v.rolling)sim.rolling.set(id,v)
    space.decks.set(id,{...deck,v,boot:deck.boot&&{...deck.boot}})
    ownWalls(deck.start)
  }
  function breakable(s){
    if(!copied.has(s)){
      let d=space.sectors.get(s.owner)
      if(!d){
        d={key:s.owner,solids:[],cells:[],fixtures:[],lights:[],containers:[]}
        space.sectors.set(s.owner,d)
      }
      // A single loose object can have four walls sharing its contents.
      const group=s.loose?live.sectors.get(s.owner).solids.filter(w=>w.loose===s.loose):[s]
      const walls=structuredClone(group)
      for(let i=0;i<group.length;i++)copied.set(group[i],walls[i])
      d.solids.push(...walls)
    }
    const wall=copied.get(s)
    if(wall.snapped||wall.loose&&!space.sectors.get(s.owner).solids.includes(wall))return
    return wall
  }
  const mask={open:live.open,blocked:live.blocked,panelPhase:live.panelPhase,dynamic:space.dynamic}
  space.each=(p,r,fn,query,ray)=>live.each(p,r,s=>{
    if(s.entity){
      if(detached.has(s.entity)&&s.order==null)return
      ownBody(s.entity)
    }
    if(s.span||s.tree||s.lamp||s.loose){
      s=breakable(s)
      if(!s)return
    }
    return fn(s)
  },query,ray,mask)
  space.detachWreck=v=>{
    detached.add(v.id)
    const deck=space.decks.get(v.id)
    Object.assign(deck,{start:space.dynamic.length,w:4.41,d:1.87,h:[1.46,1.72,1.74,2.04][v.model%4]})
    for(let i=0;i<4;i++)space.dynamic.push({r:.05,entity:v.id,order:space.dynamic.length})
    space.reposition(v)
  }
  ownBody(car.id)
  space.reposition(car)
  if(trailer){
    ownWalls(space.coaches.get(trailer.id)?.start)
    space.reposition(trailer)
  }
  sim.neighbours=[]
  for(const id of sim.moving||[]){
    ownBody(id)
    const v=sim.vehicles[id]
    if(!v||isBike(v)||v.rolling)continue
    v.v??=0;v.spin??=0;v.lateral??=0
    const t=v.tow&&g.caravans[v.tow]
    if(t){
      sim.caravans[t.id]=structuredClone(t)
      ownWalls(space.coaches.get(t.id)?.start)
    }
    sim.neighbours.push(v)
  }
  return space
}

// Other drivers' future inputs are unknown. Integrate their last known
// velocity and turn rate against local obstacles. The controlled chassis
// resolves the pair once and both private bodies inherit the impulse.
function coast(g,dt){
  for(const v of g.neighbours){
    if(!v.v&&!v.lateral&&!v.spin)continue
    const yaw=v.yaw+(v.spin||0)*dt
    const next=add(add(v.p,v.u,v.v*dt),normal(v.u),(v.lateral||0)*dt)
    const old=v.tow&&{p:v.p,u:v.u,y:v.y,yaw:v.yaw}
    v.rolling=true
    if(moveCar(g,v,facing(yaw),next,handling(v))){
      v.yaw=yaw
      if(v.tow&&g.caravans[v.tow])advanceTow(g,v,towLoad(g,g.caravans[v.tow]),old,dt)
    }
    delete v.rolling
    g.space.reposition(v)
  }
}

const quiet=()=>{}
export function replayDrive(g,base,time,commands){
  const {car,trailer,motion}=structuredClone(base)
  const loads=new Map()
  if(motion){
    loads.set('boot/'+car.id,motion.cargo)
    if(trailer)loads.set(trailer.id,motion.tow)
  }
  const sim=Object.create(g,Object.getOwnPropertyDescriptors({
    time,driving:car.id,passenger:null,p:car.p.slice(),serverReplica:true,vehicles:{[car.id]:car},moving:base.moving,
    caravans:trailer?{[trailer.id]:trailer}:{},stats:{driven:0},driveLoads:loads,load:motion?.load??g.load,
    passengerOf:id=>id===car.id&&motion?.rider,partner:motion?.partner?{ride:car.id}:null,
    rolling:new Map(),fallingBikes:new Set(),wreckage:{},drops:[],mission:null,breaks:new Map(),leaks:new Set(),
    tipping:new Set(),tossing:new Set(),carImpact:motion?.contact,thumpAt:motion?.thumpAt||0,navVersion:0,
    sound:quiet,train:quiet,message:quiet,reindex:quiet,horde:{hear:quiet}
  }))
  sim.space=contactSpace(g,sim,car,trailer)
  for(const {input,dt} of commands){
    sim.time+=dt
    coast(sim,dt)
    driveStep(sim,input,dt)
  }
  return {car,trailer,sim,layout:g.space.dynamic}
}

// Apply motion only. Durability, fuel, inventory, rewards and cosmetic
// damage remain the last accepted server values, even after a new impact.
const motion=('p u y yaw v lateral spin accel corner frontLoad sideLoad supported springY lastGround heaveSpeed heave airborne '+
  'pitch pitchRate bank rollRate ride flex thump tumble steer wheelAngle pedal slip skid load gear rpm shift '+
  'brake handbrake burnout burnAxles travel rearTurn wheelPhases grip rough surface roadLabel angleRate bend lean '+
  'crank pushing pushTime watts pedalling sprinting').split(' ')
export function applyDrive(g,base,result,restore=true){
  const apply=(target,baseline,predicted)=>{
    const state=restore?structuredClone(baseline):target
    if(predicted)for(const key of motion){
      if(Object.hasOwn(predicted,key))state[key]=predicted[key]
      else delete state[key]
    }
    if(restore){
      for(const key of Object.keys(target))if(key!=='runs'&&!Object.hasOwn(state,key))delete target[key]
      Object.assign(target,state)
    }
    g.space.reposition(target)
  }
  const v=g.vehicles[base.car.id]
  apply(v,base.car,result?.car)
  if(base.trailer&&g.caravans[base.trailer.id])apply(g.caravans[base.trailer.id],base.trailer,result?.trailer)
  g.p=v.p.slice();g.y=v.y;g.yaw=v.yaw
  if(result){g.speed=result.sim.speed;g.velocity=result.sim.velocity}
}

// Continue the projected scene between acknowledgements. Only new input
// moves the local camera and plays feedback. A rollback stays silent.
export function advanceDrive(g,base,result,input,dt){
  const {sim,car,trailer}=result
  if(result.layout!==g.space.dynamic){
    sim.space=contactSpace(g,sim,car,trailer)
    result.layout=g.space.dynamic
  }
  const previous=sim.carImpact
  sim.camYaw=g.camYaw;sim.pitch=g.pitch;sim.time=g.time
  sim.sound=sim.message=quiet
  coast(sim,dt)
  sim.sound=(...args)=>g.sound(...args)
  sim.message=(...args)=>g.message(...args)
  sim.waitingTerrain=null
  driveStep(sim,input,dt)
  applyDrive(g,base,result,false)
  g.camYaw=sim.camYaw;g.pitch=sim.pitch;g.volume=sim.volume
  g.waitingTerrain=sim.waitingTerrain
  if(sim.carImpact!==previous)g.carImpact=sim.carImpact
}
