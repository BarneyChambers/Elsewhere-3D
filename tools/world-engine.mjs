import {Worker} from 'node:worker_threads'
import {Game} from '../src/game.js'
import {worldRequestError} from '../src/files.js'
import {applyMountInput} from '../src/mount-wire.js'
import {validDNA,validPublicHuman} from '../src/dna-format.mjs'
import {validSeat} from '../src/shared-state.js'
import {partition} from './population-grid.mjs'
import {SIZE,dist2,tile} from '../src/geo.js'
import {unpackObstacles} from '../src/sector-packet.js'
import {validWorldReply,validWorldResult} from '../src/worker-contract.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {viewWorldKey} from '../Elsewhere/app/view-link.js'
import {SectorStream,loadRing} from '../src/sector-stream.js'
import {canTravel,finishTrip} from '../src/transit.js'
import {TerrainCache} from './terrain-cache.mjs'

// Atlas generation is CPU-bound. A second worker keeps a long sector query
// from stalling an already active player in this room.
class Terrain{
  constructor({seed,nonce,mode,generator,planKey}){
    this.seed=seed
    this.planKey=viewWorldKey(seed,generator)
    if(planKey!==undefined&&planKey!==this.planKey)throw Error('Terrain world mismatch.')
    this.id=0
    this.pending=new Map()
    this.tiles=new TerrainCache((op,args)=>this.request(op,args))
    const worker=this.worker=new Worker(new URL('./terrain-worker.mjs',import.meta.url),{
      workerData:{seed,nonce,mode,planKey:this.planKey},resourceLimits:{maxOldGenerationSizeMb:512}})
    worker.on('message',reply=>{
      if(!validWorldReply(reply))return this.close(Error('Invalid reply from the terrain worker.'))
      const {id,data,error}=reply
      const request=this.pending.get(id)
      if(!request)return
      this.pending.delete(id)
      if(error)return request.reject(worldRequestError(reply,request.op==='board'?'board':undefined))
      try{
        const boarding=request.op==='board'?data?.trip?.boarding:undefined
        if(reply.generator!==GENERATOR_ID||reply.seed!==request.seed||reply.planKey!==request.planKey||
           boarding!==undefined&&boarding?.planKey!==request.planKey||
           !validWorldResult(request,data,true))
          throw Error('The terrain worker returned unexpected data.')
        if(data?.solids?.boxes)data.solids=unpackObstacles(data.solids)
        // Forward the verified envelope, never identity from a shop action.
        request.resolve(request.op==='start'?{...data,generator:reply.generator,planKey:reply.planKey}:data)
      }catch(error){request.reject(error)}
    })
    worker.on('error',error=>this.close(error))
    worker.on('exit',()=>this.close(Error('Terrain generator stopped.')))
  }
  matches(args){
    return (args?.seed===undefined||args.seed===this.seed)&&
      (args?.generator===undefined||args.generator===GENERATOR_ID)&&
      (args?.planKey===undefined||args.planKey===this.planKey)
  }
  ask(op,args,signal){
    // The cache also answers hot and pending requests without a worker call.
    if(!this.matches(args))return Promise.reject(Error('Terrain world mismatch.'))
    // Only these movement lookups have a single owner. Shared starts and
    // sectors must remain available to other seats after one move expires.
    if(signal&&(op==='board'||op==='start'&&args?.point))return this.request(op,args,signal)
    return this.tiles.ask(op,args)
  }
  request(op,args,signal){
    if(!this.matches(args))return Promise.reject(Error('Terrain world mismatch.'))
    if(this.error)return Promise.reject(this.error)
    return new Promise((resolve,reject)=>{
      signal?.throwIfAborted()
      const id=++this.id
      signal?.addEventListener('abort',()=>{
        if(this.pending.delete(id))reject(signal.reason)
      },{once:true})
      const world={seed:this.seed,planKey:this.planKey,generator:GENERATOR_ID}
      this.pending.set(id,{resolve,reject,op,i:args?.i,j:args?.j,...world,
        ...op==='districts'&&{stops:structuredClone(args.stops),foot:args.foot?.slice()??null}})
      try{this.worker.postMessage({...args,id,op,...world})}
      catch(error){this.pending.delete(id);reject(error)}
    })
  }
  close(error=Error('World closed.')){
    if(this.error)return
    this.error=error
    this.tiles.close(error)
    for(const task of this.pending.values())task.reject(error)
    this.pending.clear()
    this.worker.terminate()
  }
}

const view={addTile(){},removeTile(){}}
const neutral={w:false,a:false,s:false,d:false,jump:false,run:false,slow:false,looking:false,hit:false}
const available=g=>g?.ready&&!g.dead&&!g.driving&&!g.passenger&&!g.flight&&!g.pilot&&!g.helm&&!g.swimming&&!g.trainTrip
const otherRole=role=>role==='host'?'guest':'host'
const coordinate=n=>Number.isFinite(n)&&Math.abs(n)<=2**39
function ring(p){
  const [i,j]=p.map(tile),list=[]
  for(let x=i-1;x<=i+1;x++)for(let z=j-1;z<=j+1;z++)list.push([x,z])
  return list.sort(([a,b],[x,z])=>dist2([a*SIZE,b*SIZE],p)-dist2([x*SIZE,z*SIZE],p))
}

function update(g,controls,dt){
  const {paused,camYaw,pitch,input}=controls
  const state=paused||g.passenger||g.helmSeat>0?{...neutral,jump:!!g.helm}:{...neutral,...input}
  if(controls.mount||paused&&g.gunner)applyMountInput(g,controls,state,performance.now())
  if(Number.isFinite(camYaw))g.camYaw=camYaw
  if(Number.isFinite(pitch))g.pitch=pitch
  g.focus=!!(state.focus&&!g.driving&&!g.pilot&&!g.helm&&!g.seat)
  g.firstPerson=!!(g.focus&&state.firstPerson&&g.equip.gun)
  g.update(dt,state)
  // Edge commands survive until one tick consumes them, never until the
  // next network packet. Driving uses jump as a held parking brake.
  if(input){
    input.tap=input.shove=false
    if(input.mountCycle||input.mountLoad)input.mountCycle=input.mountLoad=false
    if(paused||!g.driving&&!g.helm)input.jump=false
  }
}

// The room can outlive its last seat. Keep world deadlines in simulation
// seconds, including door movement and the shared guards' transient poses.
// A newly loaded seat may carry an older observation of an active enemy.
function joinClock(g,room){
  const savedTime=g.time
  if(room){
    g.time=g.saveClock=room.time
    g.clock=room.clock
    g.climateControl=room.climateControl
    if(room.weatherFlow)g.weatherFlow=room.weatherFlow.slice()
    g.localWeather=null
  }
  if(g.mode!=='survival'||!g.enemies.length)return
  const shift=g.time-savedTime
  let bodies=false
  g.enemies=g.enemies.filter(z=>{
    if(z.hp>0&&Object.hasOwn(g.killed,z.id))return false
    if(z.hp<=0)bodies=true
    // A restarted room can have a lower time origin than a returning
    // personal checkpoint. Never move an old death into the future.
    // Positive elapsed room time, on the other hand, ages it normally.
    if(shift<0){
      for(const k of ['deadTime','searchUntil','slowUntil','tryAt'])if(z[k]!=null)z[k]+=shift
      if(z.reaction)z.reaction.at+=shift
    }
    return true
  })
  return bodies
}

export class WorldEngine{
  constructor(settings,{bind,terrain,marketFiles}={}){
    this.marketFiles=marketFiles
    this.settings=settings
    this.bind=bind
    this.terrain=terrain||new Terrain(settings)
    this.games=new Map()
    this.streams=new Map()
    this.loading=new Map()
    this.streetSerial=0
    this.roadSimulations=new WeakSet()
    this.raidOwners=new Map()
  }
  // Pick once for the entire simulation step. Moving past the midpoint
  // between two players must not tick the same warning or weapon twice.
  raidOwner(group){
    const key=group.id??group
    if(this.raidOwners.has(key))return this.raidOwners.get(key)
    const p=group.phase==='flee'?group.members[0].p:group.p
    let best=Infinity,owner
    for(const g of this.games.values()){
      if(!g.raidActive||g.dead||g.flight||g.passenger||g.trainTrip)continue
      const d=dist2(g.p,p)
      if(d>=best||!g.space.get(p)||group.id?.startsWith('raid/')&&!g.raids.sites.has(group.id))continue
      best=d;owner=g
    }
    this.raidOwners.set(key,owner)
    return owner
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
      roads.snapshot=()=>source.snapshot()
      roads.recover=(_,v,kind)=>{
        if(!v?.traffic||roads.cars.get(v.id)!==v||source.cars.get(v.id)!==v)return false
        const result=source.recover(owner,v,kind)
        if(source.cars.has(v.id))return false
        roads.cars.delete(v.id)
        return result
      }
    }
    let changed=roads.cars.size!==source.cars.size
    if(!changed)for(const [id,v] of source.cars){
      if(roads.cars.get(id)!==v||g.space.decks.has(id)!==!!g.space.get(v.p)){changed=true;break}
    }
    if(changed){
      roads.cars=new Map(source.cars)
      // This is the local street mirror. A shared vehicle mutation already
      // invalidates the whole group through SharedState.
      if(g.indexStreet)g.indexStreet(false)
      else g.reindex(false)
    }else for(const v of roads.cars.values())if(g.space.get(v.p))g.space.reposition(v)
    if(roads.people.size!==source.people.size)roads.people=new Map(source.people)
    else for(const [id,a] of source.people)if(roads.people.get(id)!==a){
      roads.people=new Map(source.people);break
    }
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
  trafficGroups(active){
    const leaders=[],groups=new Map()
    for(const {g} of active){
      if(g.dead||g.flight)continue
      const leader=leaders.find(l=>dist2(g.p,l.p)<(g.streetOwner===l?145:115)**2)
      if(leader){
        if(g.streetOwner!==leader)this.mirrorTraffic(g,leader)
        groups.get(leader).push(g)
      }else{
        this.independentTraffic(g,!!g.streetOwner&&!active.some(v=>v.g===g.streetOwner))
        leaders.push(g)
        groups.set(g,[])
      }
    }
    return groups
  }
  async add(role,profile,saved){
    if(profile.human!==undefined&&!validPublicHuman(profile.human)||
      saved?.human!==undefined&&saved.human!==profile.human)throw Error('Invalid seat appearance.')
    if(!validSeat(role)||this.closed||this.games.has(role)||this.loading.has(role))
      throw Error('Seat unavailable.')
    const ticket={}
    this.loading.set(role,ticket)
    try{
      const start=await this.terrain.ask('start',{point:saved?.p})
      const {mode,nonce}=this.settings
      const g=new Game(start,{mode,nonce,saved,outfit:profile.outfit,human:profile.human,marketFiles:this.marketFiles})
      if(validDNA(profile.dna))g.dna=profile.dna
      // Resolve all async terrain work before binding the new player. A
      // cancelled load must never mutate live world references.
      const tiles=[]
      await loadRing(this.terrain,g.seed,ring(g.p),0,d=>tiles.push(d),1)
      if(this.loading.get(role)!==ticket)throw Error('Seat load cancelled.')
      g.seatId=role
      g.raidActive=false
      g.raiderOwner=group=>this.raidOwner(group)===g
      this.bind?.(role,g)
      const other=this.games.values().next().value
      this.registerTraffic(g)
      g.trafficReplica=!!other&&dist2(g.p,other.p)<115**2
      const bodies=joinClock(g,other||this.idleClock)
      g.integrateRing(tiles)
      if(bodies)g.horde.prune()
      g.readyAtSpawn(!!saved)
      if(!saved&&role!=='host'){
        const index=this.games.size,theta=g.yaw+Math.max(0,index-1)*2.39996
        const r=1.85*Math.sqrt(Math.max(1,index))
        const p=g.space.safeSpot([g.p[0]+Math.cos(theta)*r,g.p[1]+Math.sin(theta)*r],.46,true,3,null,g.y)
        if(p){
          g.p=p;g.y=g.space.height(p,g.y)
          g.updateContext()
        }
      }
      g.wildlife.stream(g)
      this.games.set(role,g)
      this.idleClock=null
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
    partition([a,b])
    a.otherSimulation=b.otherSimulation=null
  }
  // Fast travel belongs to Exploration. Survival can only use an actual
  // nearby station's timetable, or regroup next to a connected peer.
  async travel(role,point){
    if(this.settings.mode!=='explore'||!Array.isArray(point)||point.length!==2||
       !coordinate(point[0])||!coordinate(point[1]))return null
    return this.move(role,signal=>this.terrain.ask('start',{point},signal))
  }
  async board(role,ticket){
    const g=this.games.get(role)
    if(!available(g)||!ticket||![ticket.source,ticket.id,ticket.line].every(s=>typeof s==='string'&&s.length<=256))return null
    const fixture=g.space.nearby(g.p,'fixtures',3.75,g.room).find(f=>f.id===ticket.source&&f.type==='transit')
    if(!fixture||dist2(g.p,fixture.p)>3.75**2||Math.abs(g.y+1.29-fixture.y)>2.5)return null
    return this.move(role,signal=>this.terrain.ask('board',{
      fixture:{id:fixture.id,p:fixture.p},ticket:{id:ticket.id,line:ticket.line}
    },signal))
  }
  async regroup(role){
    const other=this.games.get(otherRole(role))||[...this.games.values()].find(g=>g!==this.games.get(role)&&available(g))
    if(!available(other)||!available(this.games.get(role)))return null
    const p=other.space.safeSpot([other.p[0]+1.8,other.p[1]],.46,true,4,null,other.y)
    if(!p||dist2(other.p,p)<.8**2)return null
    return this.move(role,()=>({p,town:other.town,centre:other.centre.slice()}),
      ()=>this.games.get(other.seatId)===other&&available(other)&&dist2(other.p,p)<=6**2)
  }
  async move(role,start,check=()=>true){
    const g=this.games.get(role)
    if(!g?.ready||g.dead||g.driving||g.passenger||g.pilot||g.helm||g.trainTrip||this.loading.has(role))return null
    // One budget for lookup and the entire landing ring. Leave time for
    // delivery before the client's 30s destination timeout. A delayed timer
    // must never authorize a late charge, even on a busy simulation thread.
    const budget=25000,deadline=performance.now()+budget
    const ticket=new AbortController(),{signal}=ticket
    const timer=setTimeout(()=>ticket.abort(),budget)
    this.loading.set(role,ticket)
    try{
      const tiles=[]
      let destination
      try{
        const expired=new Promise(resolve=>signal.addEventListener('abort',()=>resolve(null),{once:true}))
        destination=await Promise.race([start(signal),expired])
        if(!destination||performance.now()>=deadline||destination.trip&&canTravel(g,destination.trip))return null
        await loadRing(this.terrain,g.seed,ring(destination.p),0,d=>tiles.push(d),1,undefined,undefined,signal)
      }catch(error){
        // A generation failure before arrival has no world side effects.
        // A dead generator, however, cannot safely serve the next sector.
        if(this.terrain.error)throw error
        return null
      }
      if(this.loading.get(role)!==ticket||!check()||g.dead||g.driving||g.passenger||g.pilot||g.helm)return null
      if(signal.aborted||performance.now()>=deadline)return null
      if(destination.trip&&(canTravel(g,destination.trip)||!finishTrip(g,destination.trip,destination)))return null
      const peer=this.games.get(otherRole(role))
      if(peer?.streetOwner===g){
        this.independentTraffic(peer,true)
      }
      if(g.streetOwner)this.independentTraffic(g,false)
      g.relocate(destination,{shared:true})
      this.registerTraffic(g)
      g.trafficReplica=!!peer&&dist2(g.p,peer.p)<115**2
      g.integrateRing(tiles)
      g.readyAtSpawn(false,true)
      g.wildlife.stream(g)
      this.startStream(g)
      const other=this.games.get(otherRole(role))
      if(g.trafficReplica)this.mirrorTraffic(g,other)
      if(other)this.share(other,g)
      return {p:g.p.slice(),town:g.town,centre:g.centre.slice()}
    }finally{
      clearTimeout(timer)
      if(this.loading.get(role)===ticket)this.loading.delete(role)
    }
  }
  step(dt,inputs){
    if(!(dt>0&&dt<=.25)||this.closed)return
    this.raidOwners.clear()
    const active=[]
    for(const [role,g] of this.games){
      const controls=inputs.get(role)
      g.raidActive=!!controls&&g.ready&&!this.loading.has(role)
      if(g.raidActive)active.push({g,controls})
    }
    if(!active.length)return
    const traffic=this.trafficGroups(active)
    const living=active.map(v=>v.g).filter(g=>!g.dead)
    if(living.length>1)partition(living)
    else for(const g of living){
      g.otherSimulation=null;g.simulatedCount=undefined
    }
    // Keep substeps within Game's native physics tolerance even when the
    // outer server tick is slower. Player count never multiplies world time.
    const steps=Math.ceil(dt*35)
    for(let n=0;n<steps;n++){
      const clock=Math.max(...active.map(({g})=>g.clock))
      for(const {g,controls} of active){
        if(g.clock!==clock)g.clock=clock
        update(g,controls,dt/steps)
        const followers=traffic.get(g)
        if(followers)for(const rider of followers)this.mirrorTraffic(rider,g)
      }
      const latest=Math.max(...active.map(({g})=>g.clock))
      const now=Math.max(...active.map(({g})=>g.time))
      for(const g of this.games.values()){
        if(g.clock!==latest)g.clock=latest
        // Food and health wait until the player has actually entered.
        // Shared actor animation and door timers use one room timebase.
        g.time=now
        if(n===steps-1)g.otherSimulation=null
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
    if(!this.games.size){
      const {time,clock,climateControl,weatherFlow}=g
      this.idleClock={time,clock,climateControl,weatherFlow:weatherFlow?.slice()}
    }
    this.raidOwners.clear()
    g.raidActive=false
    // The patrol can outlive the last seat. Keep its search point, but
    // release this player and address any stand-down to a remaining witness.
    for(const group of g.raids.groups.values()){
      group.seen?.delete(g)
      if(group.challenged===g)group.challenged=null
      if(group.lastTarget===g)group.lastTarget=group.seen?.values().next().value??null
    }
    for(const other of this.games.values()){
      other.otherSimulation=null
      if(other.streetOwner===g){
        this.independentTraffic(other,true)
        for(const follower of this.games.values())if(follower.streetOwner===g)this.mirrorTraffic(follower,other)
      }
    }
  }
  close(){
    this.closed=true
    this.idleClock=null
    this.loading.clear()
    this.streams.clear()
    this.games.clear()
    this.raidOwners.clear()
    this.terrain.close?.()
  }
}
