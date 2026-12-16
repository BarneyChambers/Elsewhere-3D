import {Worker} from 'node:worker_threads'
import {Game} from '../src/game.js'
import {MAX_INFECTED} from '../src/horde.js'
import {animalLimit} from '../src/wildlife.js'
import {SIZE,dist2,tile} from '../src/geo.js'
import {unpackObstacles} from '../src/sector-packet.js'
import {SectorStream,loadRing} from '../src/sector-stream.js'
import {canTravel,finishTrip} from '../src/transit.js'

// Atlas generation is CPU-bound. A second worker keeps a long sector query
// from stalling an already active player in this room.
class Terrain{
  constructor({seed,nonce,mode}){
    this.id=0
    this.pending=new Map()
    const worker=this.worker=new Worker(new URL('./terrain-worker.mjs',import.meta.url),{
      workerData:{seed,nonce,mode},resourceLimits:{maxOldGenerationSizeMb:512}})
    worker.on('message',({id,data,error})=>{
      const request=this.pending.get(id)
      if(!request)return
      this.pending.delete(id)
      if(error)return request.reject(Error(error))
      if(data?.solids?.boxes)data.solids=unpackObstacles(data.solids)
      request.resolve(data)
    })
    worker.on('error',error=>this.close(error))
    worker.on('exit',()=>this.close(Error('Terrain generator stopped.')))
  }
  ask(op,args){
    if(this.error)return Promise.reject(this.error)
    return new Promise((resolve,reject)=>{
      const id=++this.id
      this.pending.set(id,{resolve,reject})
      this.worker.postMessage({id,op,...args})
    })
  }
  close(error=Error('World closed.')){
    if(this.error)return
    this.error=error
    for(const task of this.pending.values())task.reject(error)
    this.pending.clear()
    this.worker.terminate()
  }
}

const view={addTile(){},removeTile(){}}
const neutral={w:false,a:false,s:false,d:false,jump:false,run:false,slow:false,looking:false,hit:false}
const available=g=>g?.ready&&!g.dead&&!g.driving&&!g.passenger&&!g.flight&&!g.pilot&&!g.swimming&&!g.trainTrip
const otherRole=role=>role==='host'?'guest':'host'
const coordinate=n=>Number.isFinite(n)&&Math.abs(n)<=2**39
function ring(p){
  const [i,j]=p.map(tile),list=[]
  for(let x=i-1;x<=i+1;x++)for(let z=j-1;z<=j+1;z++)list.push([x,z])
  return list.sort(([a,b],[x,z])=>dist2([a*SIZE,b*SIZE],p)-dist2([x*SIZE,z*SIZE],p))
}

// Within overlapping terrain, an actor has one body and is stepped exactly
// once. Leave the same reference visible to both players for interactions.
// Outside the overlap, each populated area keeps its own bounded population.
function overlap(a,b,left,right,limit,radius){
  const seen=new Map()
  for(const actor of left)seen.set(actor.id,actor)
  const common=new Set()
  function assign(actor){
    common.add(actor.id)
    const farther=dist2(a.p,actor.p)<=dist2(b.p,actor.p)?b:a
    farther.otherSimulation.add(actor)
  }
  for(let i=0;i<right.length;i++){
    const actor=right[i],other=seen.get(actor.id)
    if(other){
      right[i]=other
      assign(other)
    }else if(left.length<limit&&dist2(a.p,actor.p)<radius**2&&a.space.get(actor.p)){
      left.push(actor)
      assign(actor)
    }
  }
  for(const actor of left){
    if(right.length>=limit)break
    if(!common.has(actor.id)&&dist2(b.p,actor.p)<radius**2&&b.space.get(actor.p)){
      right.push(actor)
      assign(actor)
    }
  }
}

function partition(a,b){
  if(a.passenger||b.passenger){
    // A passenger shares the driver's view of the local population.
    // Never split vehicle contacts between two simulations of one car.
    const [driver,rider]=a.passenger?[b,a]:[a,b]
    rider.enemies=driver.enemies.slice()
    rider.wildlife.animals=driver.wildlife.animals.slice()
    rider.otherSimulation=new Set(rider.structures)
    driver.otherSimulation=null
    return
  }
  a.otherSimulation=new Set()
  b.otherSimulation=new Set()
  for(const obj of a.structures){
    const farther=dist2(a.p,obj.p)<=dist2(b.p,obj.p)?b:a
    farther.otherSimulation.add(obj)
  }
  if(dist2(a.p,b.p)>520**2)return
  overlap(a,b,a.enemies,b.enemies,MAX_INFECTED,180)
  overlap(a,b,a.wildlife.animals,b.wildlife.animals,animalLimit,210)
}

function update(g,controls,dt){
  const {paused,camYaw,pitch,input}=controls
  const state=paused||g.passenger?{...neutral}:{...neutral,...input}
  if(Number.isFinite(camYaw))g.camYaw=camYaw
  if(Number.isFinite(pitch))g.pitch=pitch
  g.focus=!!(state.focus&&!g.driving&&!g.pilot&&!g.seat)
  g.firstPerson=!!(g.focus&&state.firstPerson&&g.equip.gun)
  g.update(dt,state)
  // Edge commands survive until one tick consumes them, never until the
  // next network packet. Driving uses jump as a held parking brake.
  if(input){
    input.tap=input.shove=false
    if(paused||!g.driving)input.jump=false
  }
}

export class WorldEngine{
  constructor(settings,{bind,terrain}={}){
    this.settings=settings
    this.bind=bind
    this.terrain=terrain||new Terrain(settings)
    this.games=new Map()
    this.streams=new Map()
    this.loading=new Map()
    this.streetSerial=0
    this.roadSimulations=new WeakSet()
  }
  // All street simulations allocate from a single room sequence. Even
  // distant cars may later become permanent vehicles after a collision.
  registerTraffic(g){
    const sim=g.traffic.sim
    if(this.roadSimulations.has(sim))return
    this.streetSerial=Math.max(this.streetSerial,sim.serial)
    this.roadSimulations.add(sim)
    Object.defineProperty(sim,'serial',{enumerable:true,configurable:true,
      get:()=>this.streetSerial,set:n=>{this.streetSerial=Math.max(this.streetSerial,n)}})
    const ids=new Set()
    for(const peer of this.games.values())if(peer!==g&&!peer.trafficReplica){
      for(const c of peer.traffic.sim.travellers)ids.add(c.id)
      for(const c of peer.traffic.sim.pending)ids.add(c.id)
    }
    sim.pending=sim.pending.filter(c=>!ids.has(c.id)&&!Object.hasOwn(g.vehicles,c.id))
  }
  // Keep local sector graphs independent. The follower indexes the exact
  // same moving vehicle objects in its own collision grid, so a collision
  // by either driver transfers that car out of traffic exactly once.
  mirrorTraffic(g,owner){
    const roads=g.traffic,source=owner.traffic
    if(g.streetOwner!==owner){
      g.trafficReplica=true
      g.streetOwner=owner
      roads.snapshot=()=>source.sim.snapshot()
      roads.recover=(_,v,kind)=>{
        source.recover(owner,v,kind)
        roads.cars.delete(v.id)
      }
    }
    const changed=roads.cars.size!==source.cars.size||
      [...source.cars].some(([id,v])=>roads.cars.get(id)!==v||g.space.decks.has(id)!==!!g.space.get(v.p))
    if(changed){
      roads.cars=new Map(source.cars)
      g.reindex(false)
    }else for(const v of roads.cars.values())if(g.space.get(v.p))g.space.reposition(v)
    roads.people=new Map(source.people)
  }
  independentTraffic(g,inherit){
    if(!g.streetOwner)return
    const old=g.streetOwner,roads=g.traffic,saved=inherit?roads.snapshot():null
    if(inherit)old.trafficReplica=true
    delete roads.snapshot
    delete roads.recover
    g.streetOwner=null
    g.trafficReplica=false
    roads.reset(saved)
    this.registerTraffic(g)
    for(const d of g.space.sectors.values())roads.attach(d)
    g.reindex(false)
    roads.update(g,0)
    if(inherit&&[...this.games.values()].includes(old))this.mirrorTraffic(old,g)
  }
  trafficPair(active){
    const able=active.filter(({g})=>!g.dead&&!g.flight)
    if(able.length===2){
      let [{g:a},{g:b}]=able
      if(a.streetOwner===b)[a,b]=[b,a]
      if(dist2(a.p,b.p)<(b.streetOwner?145:115)**2){
        this.independentTraffic(a,true)
        this.mirrorTraffic(b,a)
        return [a,b]
      }
    }
    for(const {g} of able)this.independentTraffic(g,!able.some(({g:other})=>other===g.streetOwner))
  }
  async add(role,profile,saved){
    if(!['host','guest'].includes(role)||this.closed||this.games.has(role)||this.loading.has(role))
      throw Error('Seat unavailable.')
    const ticket={}
    this.loading.set(role,ticket)
    try{
      const start=await this.terrain.ask('start',{point:saved?.p})
      const {mode,nonce}=this.settings
      const g=new Game(start,{mode,nonce,saved,outfit:profile.outfit,testKit:true})
      // Resolve all async terrain work before binding the new player. A
      // cancelled load must never mutate live world references.
      const tiles=[]
      await loadRing(this.terrain,g.seed,ring(g.p),0,d=>tiles.push(d),1)
      if(this.loading.get(role)!==ticket)throw Error('Seat load cancelled.')
      this.bind?.(role,g)
      const other=this.games.values().next().value
      this.registerTraffic(g)
      g.trafficReplica=!!other&&dist2(g.p,other.p)<115**2
      if(other){
        g.clock=other.clock
        g.time=other.time
        g.saveClock=g.time
        g.climateControl=other.climateControl
      }
      for(const d of tiles)g.integrate(d)
      g.readyAtSpawn(!!saved)
      if(!saved&&role==='guest'){
        const p=g.space.safeSpot([g.p[0]+Math.cos(g.yaw)*1.85,g.p[1]+Math.sin(g.yaw)*1.85],.46,true,3,null,g.y)
        if(p){
          g.p=p;g.y=g.space.height(p,g.y)
          g.updateContext()
        }
      }
      g.wildlife.stream(g)
      this.games.set(role,g)
      this.startStream(g)
      if(g.trafficReplica)this.mirrorTraffic(g,other)
      if(other)this.share(other,g)
      return g
    }finally{
      if(this.loading.get(role)===ticket)this.loading.delete(role)
    }
  }
  startStream(g){
    const stream=new SectorStream(this.terrain,g)
    stream.radius=1
    this.streams.set(g,stream)
  }
  share(a,b){
    partition(a,b)
    a.otherSimulation=b.otherSimulation=null
  }
  // Fast travel belongs to Exploration. Survival can only use an actual
  // nearby station's timetable, or regroup next to a connected peer.
  async travel(role,point){
    if(this.settings.mode!=='explore'||!Array.isArray(point)||point.length!==2||
       !coordinate(point[0])||!coordinate(point[1]))return null
    return this.move(role,()=>this.terrain.ask('start',{point}))
  }
  async board(role,ticket){
    const g=this.games.get(role)
    if(!available(g)||!ticket||![ticket.source,ticket.id,ticket.line].every(s=>typeof s==='string'&&s.length<=256))return null
    const fixture=g.space.nearby(g.p,'fixtures',3.75,g.room).find(f=>f.id===ticket.source&&f.type==='transit')
    if(!fixture||dist2(g.p,fixture.p)>3.75**2||Math.abs(g.y+1.29-fixture.y)>2.5)return null
    return this.move(role,()=>this.terrain.ask('board',{
      fixture:{id:fixture.id,p:fixture.p},ticket:{id:ticket.id,line:ticket.line}
    }))
  }
  async regroup(role){
    const other=this.games.get(otherRole(role))
    if(!available(other)||!available(this.games.get(role)))return null
    const p=other.space.safeSpot([other.p[0]+1.8,other.p[1]],.46,true,4,null,other.y)
    if(!p||dist2(other.p,p)<.8**2)return null
    return this.move(role,()=>({p,town:other.town,centre:other.centre.slice()}),
      ()=>this.games.get(otherRole(role))===other&&available(other)&&dist2(other.p,p)<=6**2)
  }
  async move(role,start,check=()=>true){
    const g=this.games.get(role)
    if(!g?.ready||g.dead||g.driving||g.passenger||g.pilot||g.trainTrip||this.loading.has(role))return null
    const ticket={}
    this.loading.set(role,ticket)
    try{
      const tiles=[]
      let destination
      try{
        destination=await start()
        if(!destination||destination.trip&&canTravel(g,destination.trip))return null
        await loadRing(this.terrain,g.seed,ring(destination.p),0,d=>tiles.push(d),1)
      }catch(error){
        // A generation failure before arrival has no world side effects.
        // A dead generator, however, cannot safely serve the next sector.
        if(this.terrain.error)throw error
        return null
      }
      if(this.loading.get(role)!==ticket||!check()||g.dead||g.driving||g.passenger||g.pilot)return null
      if(destination.trip&&(canTravel(g,destination.trip)||!finishTrip(g,destination.trip)))return null
      const peer=this.games.get(otherRole(role))
      if(peer?.streetOwner===g){
        this.independentTraffic(peer,true)
      }
      if(g.streetOwner)this.independentTraffic(g,false)
      g.relocate(destination,{shared:true})
      this.registerTraffic(g)
      g.trafficReplica=!!peer&&dist2(g.p,peer.p)<115**2
      for(const d of tiles)g.integrate(d)
      g.readyAtSpawn(false,true)
      g.wildlife.stream(g)
      this.startStream(g)
      const other=this.games.get(otherRole(role))
      if(g.trafficReplica)this.mirrorTraffic(g,other)
      if(other)this.share(other,g)
      return {p:g.p.slice(),town:g.town,centre:g.centre.slice()}
    }finally{
      if(this.loading.get(role)===ticket)this.loading.delete(role)
    }
  }
  step(dt,inputs){
    if(!(dt>0&&dt<=.25)||this.closed)return
    const active=[]
    for(const [role,g] of this.games){
      const controls=inputs.get(role)
      if(controls&&g.ready&&!this.loading.has(role))active.push({g,controls})
    }
    if(!active.length)return
    const traffic=this.trafficPair(active)
    // Keep substeps within Game's native physics tolerance even when the
    // outer server tick is slower. Player count never multiplies world time.
    const steps=Math.ceil(dt*35)
    for(let n=0;n<steps;n++){
      const living=active.filter(({g})=>!g.dead)
      if(living.length===2)partition(living[0].g,living[1].g)
      else for(const {g} of active)g.otherSimulation=null
      const clock=Math.max(...active.map(({g})=>g.clock))
      for(const {g,controls} of active){
        if(g.clock!==clock)g.clock=clock
        update(g,controls,dt/steps)
        if(traffic&&traffic[0]===g)this.mirrorTraffic(traffic[1],g)
      }
      const latest=Math.max(...active.map(({g})=>g.clock))
      const now=Math.max(...active.map(({g})=>g.time))
      for(const g of this.games.values()){
        if(g.clock!==latest)g.clock=latest
        // Food and health wait until the player has actually entered.
        // Shared actor animation and door timers use one room timebase.
        g.time=now
        g.otherSimulation=null
      }
    }
    for(const {g} of active)this.streams.get(g).advance(view,0)
  }
  remove(role){
    this.loading.delete(role)
    const g=this.games.get(role)
    if(!g)return
    this.streams.delete(g)
    this.games.delete(role)
    for(const other of this.games.values()){
      other.otherSimulation=null
      if(other.streetOwner===g)this.independentTraffic(other,true)
    }
  }
  close(){
    this.closed=true
    this.loading.clear()
    this.streams.clear()
    this.games.clear()
    this.terrain.close?.()
  }
}
