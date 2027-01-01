import {advanceStride,contact as reachContact} from './infected-motion.js'
import {Soundscape,emittedReport,hearClue,heardPoint,heardStride,seenSource,followsMotor,activeSound,dueToListen,soundBearing,listeningTime,hearsCall} from './infected-hearing.js'
import {companion as activeCompanion,inView,subjectInSight,remember,feelImpact,notice,orient,searchNearby} from './infected-perception.js'
import {litSubject,recognises,observedMotion} from './infected-attention.js'
import {canSwing,swingTurn,turnStride,swipeRate,plantAt,recoverAt,closingStride,runningReach,swingStride} from './infected-commitment.js'
import {canSweep,searchStreet,clueRoute,wanderStreet,lostAtDoor} from './infected-search.js'
import {signalPursuit,warnLunge} from './pursuit-cues.js'
import {steerPursuit,pursuitStep,throughDoor,roundBarrier,alongBank,slideRail} from './infected-steering.js'
import {clearDetour,hordeDetour} from './horde-detour.js'
import {infectedInView,applyInjury,rememberImpact,contactProfile} from './infected-hit.js'
import {crawling,disarmed,impaired,mobility,heightOf} from './injury.js'
import {animalsInView} from './cattle.js'
import {humansInView,hitHuman,throughCabin} from './raider-hit.js'
import {incoming} from './raider-cover.js'
import {nearbyRaider,spotRaider,vehicleImpacts} from './raid-contact.js'
import {guns} from './field-kit.js'
import {fieldRay,handling,muzzleHeight,shotPower,startShot} from './fire-control.js'
import {shotImpact} from './impact-noise.js'
import {processShots,sendShot} from './shot-network.js'
import {gunSight} from './weapon-design.js'
import {frontRow} from './siege.js'
import {openingColumn} from './military-horde.js'
import {callHorde,formation} from './horde-series.js'
import {MAX_INFECTED,waveLimit,missingPursuers,remainingWave} from './horde-rules.js'
import {populateAt,lastVisible,spawnExposed,roamingGround,rememberInjury,withInjury} from './population.js'
import {coveringLight} from './camp-light.js'
import {metroVolume} from './underworld-space.js'
import {UndergroundFlow,stationRouteBudget} from './underworld-navigation.js'
import {infectedGear} from './infected-gear.js'
import {infectedSnapshot} from './infected-save.js'
import {resumeKnockdown} from './ragdoll-save.js'
import {rollInfectedBody} from './infected-identity.js'
import {outfits,profession} from './professions.js'
import {restoredAttire,spawnAttire,unpackAttire} from './wardrobe/encounters.js'
import {dutyRole} from './wardrobe/distributions.js'
import {gearFabric,recoveredGarments} from './wardrobe/population.js'
import {costumeFor} from './wardrobe/costume-loot.js'
import {spendField} from './field-state.js'
import {PURSUIT_SPEED,pursuitSpeed} from './pace.js'
import {nightWatch,NIGHT_AGGRESSION,NIGHT_POPULATION,pursuitLimit,nightSprintDistance} from './night-watch.js'
import {bystander,dayCapacity,nightArrivals,nightPrefix,nightRoster,nightVisitor,retiring,streetWatched,surfaceSites} from './night-population.js'
import {roadSites,roadView} from './road-population.js'
import {behindBlock,cityBlock,cityPopulation,cityHouseholds,cityArrivals,streetResident} from './city-population.js'
import {recoilDistance} from './combat.js'
import {swipeReaches} from './swipe-contact.js'
import {VehicleContacts,infectedWear} from './vehicle-contact.js'
import {Climbers,clearClimb,roofAtClue} from './pursuit-climb.js'
import {deckFloor,deckMove} from './mantle.js'
import {wound} from './partner.js'
import {seekWindow,approachWindow,enterWindow,interruptEntry} from './window-entry.js'
import {breakCrossed,leanOnWall,windowSense} from './windows.js'
import {streetGoal,visitBuilding,floorDestination} from './floor-path.js'
import {dist,dist2,add,dir,sub,unit,normal,turn,heading,facing,dot,lerp,nearest,random,hash,roll,TAU,clamp,mix,segDist2,decay,tileAt,SIZE,HALF as SECTOR_HALF} from './geo.js'

// A single reverse flood supplies short paths for the entire horde. Static
// walls are rasterised only when crossing a 12 m boundary or changing a door.
// The last metre uses exact capsule sweeps against the original geometry.
export {MAX_INFECTED}
const N=213, HALF=(N-1)/2, AREA=N*N, INF=65535
const offsets=[1,-1,N,-N,N+1,N-1,-N+1,-N-1]
const rejoinOffsets=[0,...[4,8,12,16,22].flatMap(d=>offsets.map(i=>i*d))]

// Exact distance to the segment is the final rule for both grids. Cull
// against the destination before sampling the terrain under the start.
function stamp(a,n,border,ox,oz,s,space,vehicle=false){
  const ax=s.a[0]-ox,bx=s.b[0]-ox,az=s.a[1]-oz,bz=s.b[1]-oz
  const r=.545+s.r
  const x0=Math.max(border,Math.ceil(Math.min(ax,bx)-r)),x1=Math.min(n-1-border,Math.floor(Math.max(ax,bx)+r))
  const z0=Math.max(border,Math.ceil(Math.min(az,bz)-r)),z1=Math.min(n-1-border,Math.floor(Math.max(az,bz)+r))
  if(x1<x0||z1<z0)return
  const ground=space.height(s.a)
  if(vehicle?!(s.y<ground+2.04):s.y>ground+1.86)return
  const dx=bx-ax,dz=bz-az,len=dx*dx+dz*dz||1
  for(let z=z0;z<=z1;z++)for(let x=x0;x<=x1;x++){
    const t=clamp(((x-ax)*dx+(z-az)*dz)/len)
    if((x-ax-t*dx)**2+(z-az-t*dz)**2<r*r)a[x+z*n]=1
  }
}

// Route across climbable fences only. On sloping terrain an entire
// garden hedge can sit too high for even the first step of a vault.
// Actual climbs still check both sides, the landing and clearance.
function blocksRoute(s,space){
  if(s.metro)return false
  if(s.fence){
    const ground=space.height(lerp(s.a,s.b,.5)),top=s.y+s.h-ground
    return s.y-ground>.18||top>2.31||top<.47
  }
  if(s.h<.57)return false
  return s.door||s.entity||s.shape||!(s.h<=1.215&&s.r<=.26)
}

// Copies prepared from one immutable terrain packet can share the stable
// wall mask. A different list or length after salvage or a landing must
// rebuild it. Each seat always reads its own live breakage and doors.
const sheets=new WeakMap()
export function shareWallSheet(source,copy){
  let sheet=sheets.get(source)
  if(!sheet)sheets.set(source,sheet={length:source.length})
  sheets.set(copy,sheet)
}

// The flood grid and sector origins are integer metres. Rasterise stable,
// wholly local blockers once. Edge geometry samples neighbouring sectors,
// so it must follow live sector residency, as must doors and breakables.
function localWalls(space,d){
  const shared=sheets.get(d.solids)
  if(shared?.length===d.solids.length&&shared.walls)
    return {walls:shared.walls,live:shared.indices.map(i=>d.solids[i]),length:shared.length,cells:d.cells}
  const walls=new Uint8Array(SIZE*SIZE),live=[]
  const x=d.origin[0]-SECTOR_HALF,z=d.origin[1]-SECTOR_HALF
  for(const s of d.solids){
    if(!s.fence&&!blocksRoute(s,space))continue
    const r=.545+s.r
    const edge=Math.min(s.a[0],s.b[0])-r<x||Math.min(s.a[1],s.b[1])-r<z||
      Math.max(s.a[0],s.b[0])+r>=x+SIZE||Math.max(s.a[1],s.b[1])+r>=z+SIZE
    // A fence spanning two sectors can change its effective height
    // when the neighbouring ground arrives. Sample it on the live pass.
    if(s.fence&&!edge&&!blocksRoute(s,space))continue
    if(edge||s.door||s.tree||s.lamp||s.loose||s.span||s.snapped){
      live.push(s)
      continue
    }
    stamp(walls,SIZE,0,x,z,s,space)
  }
  if(shared?.length===d.solids.length){
    const dynamic=new Set(live)
    shared.indices=[]
    for(let i=0;i<d.solids.length;i++)if(dynamic.has(d.solids[i]))shared.indices.push(i)
    shared.walls=walls
  }
  return {walls,live,length:d.solids.length,cells:d.cells}
}

export class Flow{
  constructor(){
    this.bases=new WeakMap()
    this.wall=new Uint8Array(AREA)
    this.water=new Uint8Array(AREA)
    this.cost=new Uint16Array(AREA)
    this.queue=new Int32Array(AREA)
    this.ox=Infinity;this.oz=Infinity
    this.updated=0;this.version=-1;this.target=-1
    this.nextDetour=0
  }
  index(p){
    const x=Math.round(p[0])-this.ox,z=Math.round(p[1])-this.oz
    return x<1||x>=N-1||z<1||z>=N-1?-1:x+N*z
  }
  position(i){return [this.ox+i%N,this.oz+Math.floor(i/N)]}
  waypoint(i){return this.thresholds?.get(i)?.p||this.position(i)}
  // The nearest whole metre can still clip a jamb. Keep the centre of
  // the actual passage at each crossing for the final capsule sweep.
  passage(door){
    const {p,out}=door,points=this.thresholds??=new Map()
    const open=k=>{
      this.wall[k]=0
      const along=dot(sub(this.position(k),p),out)
      points.set(k,{door,p:add(p,out,along)})
    }
    let previous=-1
    for(let i=-5;i<=5;i++){
      const k=this.index(add(p,out,i*.22))
      if(k<0||k===previous)continue
      // A four-connected flood cannot follow a diagonal step. Include
      // whichever intermediate cell is closer to the centreline.
      const jump=Math.abs(k-previous)
      if(previous>=0&&(jump===N+1||jump===N-1)){
        const x=k%N-previous%N,one=previous+x,two=k-x
        const side=normal(out)
        open(Math.abs(dot(sub(this.position(one),p),side))<Math.abs(dot(sub(this.position(two),p),side))?one:two)
      }
      open(k)
      previous=k
    }
  }
  raster(g){
    const {space,p}=g
    this.ox=Math.floor(p[0]/12)*12-HALF+6
    this.oz=Math.floor(p[1]/12)*12-HALF+6
    const a=this.wall
    a.fill(0);this.water.fill(0);this.hasWater=false
    for(let i=0;i<N;i++)a[i]=a[(N-1)*N+i]=a[i*N]=a[i*N+N-1]=1
    const pending=[]
    for(const d of space.sectors.values()){
      if(Math.abs(d.origin[0]-p[0])>223||Math.abs(d.origin[1]-p[1])>223)continue
      const b=d.wallBounds
      const overlap=!b||b[0]<this.ox+N&&b[1]<this.oz+N&&b[2]>this.ox&&b[3]>this.oz
      if(!overlap&&!d.shore)continue
      let base
      // Standing on a vehicle omits its hull. Replay exact segments for
      // that case and sparse sectors where a 16 KiB sheet buys little.
      if(overlap&&!g.support&&d.solids.length>=SIZE){
        base=this.bases.get(d.solids)
        if(!base||base.cells!==d.cells||base.length!==d.solids.length){
          base=localWalls(space,d)
          this.bases.set(d.solids,base)
        }
      }
      if(overlap)pending.push(base?.live||d.solids)
      if(d.shore||base){
        const x=d.origin[0]-SECTOR_HALF-this.ox,z=d.origin[1]-SECTOR_HALF-this.oz
        const span=Math.min(x+SIZE,N-1)-Math.max(x,1)
        if(span>0)for(let j=Math.max(z,1);j<Math.min(z+SIZE,N-1);j++){
          const from=(j-z)*SIZE+Math.max(0,1-x),start=j*N+Math.max(1,x)
          if(base)a.set(base.walls.subarray(from,from+span),start)
          if(d.shore){
            this.water.set(d.shore.subarray(from,from+span),start)
            this.hasWater=true
          }
        }
      }
    }
    // Paint after the row copies. Edge segments may cross into any sheet.
    for(const list of pending)for(const s of list){
      if(!blocksRoute(s,space)||s.snapped||s.entity&&s.entity===g.support)continue
      if(s.door&&space.open.has(s.door)&&!space.blocked.has(s.door))continue
      stamp(a,N,1,this.ox,this.oz,s,space)
    }
    this.thresholds?.clear()
    for(const d of space.nearby(p,'doors',146)){
      if(!d.metro&&space.open.has(d.id)&&!space.blocked.has(d.id))this.passage(d)
    }
    // The streamed fleet extends far beyond this flood grid. Reject a
    // non-overlapping face before paying for a terrain or river sample.
    for(const s of space.dynamic)if(s.entity!==g.driving&&s.entity!==g.support&&s.h>.51)
      stamp(a,N,1,this.ox,this.oz,s,space,true)
    if(this.hasWater)for(let i=0;i<AREA;i++)a[i]|=this.water[i]
    this.version=g.navVersion;this.support=g.support;this.target=-1
    this.trails=[];this.nextTrail=0
  }
  crossesWater(p,q){
    if(!this.hasWater)return false
    const dx=q[0]-p[0],dz=q[1]-p[1],steps=Math.ceil(Math.max(Math.abs(dx),Math.abs(dz)))
    for(let i=0;i<=steps&&steps>0;i++){
      const x=Math.round(p[0]+i*dx/steps)-this.ox,z=Math.round(p[1]+i*dz/steps)-this.oz
      if(x>=0&&x<N&&z>=0&&z<N&&this.water[x+z*N])return true
    }
    return false
  }
  prepare(g){
    if(Math.abs(g.p[0]-this.ox-HALF)>11||Math.abs(g.p[1]-this.oz-HALF)>11||g.navVersion!==this.version||this.support!==g.support)this.raster(g)
  }
  update(g,force=false,goalPoint){
    this.prepare(g)
    const target=this.index(goalPoint||streetGoal(g))
    // Rate-limit a moving target only while its wall grid is current.
    if(target<0||(!force&&this.target>=0&&(g.time<this.updated||target===this.target)))return
    this.updated=g.time+.17;this.target=target;this.rejoin=undefined
    this.reachable=this.flood(target,this.cost)
  }
  // A chase that left the simulation ring can resume on the new street.
  // Use the centre of the 12 m district, never the survivor's hiding spot.
  // Share one dry, connected landmark for all returning members.
  rejoinPoint(space){
    if(this.rejoin!==undefined)return this.rejoin
    for(const offset of rejoinOffsets){
      const i=HALF*(N+1)+offset
      if(this.cost[i]===INF||this.wall[i])continue
      const p=this.position(i)
      if(!space.get(p)||space.water(p)||space.room(p)||space.solid(p,space.height(p),.35))continue
      this.rejoin=p
      return p
    }
    this.rejoin=null
  }
  flood(target,d){
    const a=this.wall,queue=this.queue
    let goal=target
    if(this.water[target]){
      // Pursuers stop on shore while the survivor is swimming.
      let nearest=Infinity
      for(let i=N;i<AREA-N;i++){
        if(a[i])continue
        const dx=i%N-target%N,dz=Math.floor(i/N)-Math.floor(target/N)
        const score=dx*dx+dz*dz
        if(score<nearest){goal=i;nearest=score}
      }
    }
    d.fill(INF);d[goal]=0;queue[0]=goal
    let head=0,tail=1
    while(head<tail){
      const k=queue[head++],next=d[k]+1
      // The solid border keeps all four reads inside the grid. Fixed offsets
      // spare a loop and lookup for each of up to 44,521 reachable cells.
      if(!a[k+1]&&d[k+1]===INF){d[k+1]=next;queue[tail++]=k+1}
      if(!a[k-1]&&d[k-1]===INF){d[k-1]=next;queue[tail++]=k-1}
      if(!a[k+N]&&d[k+N]===INF){d[k+N]=next;queue[tail++]=k+N}
      if(!a[k-N]&&d[k-N]===INF){d[k-N]=next;queue[tail++]=k-N}
    }
    return tail
  }
  // Static clues may lead away from the player. Keep one flow per world
  // and pass just the selected costs to toward(). The other grid data
  // is shared and raster() invalidates all clues together.
  // Allocate at most four cost sheets and refresh at most one per 100 ms.
  trail(g,p){
    const goal=this.index(p)
    if(goal<0)return
    if(goal===this.target)return this.cost
    let field=this.trails.find(f=>f.target===goal)
    if(!field&&g.time>=this.nextTrail){
      this.nextTrail=g.time+.1
      if(this.trails.length<4){
        field={target:goal,cost:new Uint16Array(AREA),used:g.time}
        this.trails.push(field)
      }else field=this.trails.reduce((a,b)=>a.used<b.used?a:b)
      field.target=goal
      this.flood(goal,field.cost)
    }
    if(field)field.used=g.time
    return field?.cost
  }
  toward(p,g,terrainY,d=this.cost,goal){
    let index=this.index(p)
    if(index<0)return null
    const a=this.wall
    const origin=index
    // A capsule may stand against a wall while rounding to the blocked
    // cell itself. Find a reachable neighbour on the SAME side of that wall.
    // The rounded cell can be wet while both feet are on dry land.
    // A raster check then rejects every first step, including a retreat.
    // Probe just that short escape at the same boundary as movement.
    const bank=this.water[origin]&&g&&!g.space.water(p)
    const clear=(q,probe)=>{
      if(bank){
        for(let i=1;i<=5;i++)if(g.space.water(lerp(p,q,i/5)))return false
      }else if(this.crossesWater(p,q))return false
      return !g||g.space.cast(p,(terrainY??g.space.height(p))+.61,q,g.space.height(q)+.61,
        .276,g.driving,true,false,null,null,probe)>.993
    }
    if(a[index]){
      let score=Infinity
      for(const offset of offsets){
        const n=origin+offset
        if(a[n]||d[n]===INF)continue
        if(goal&&this.thresholds?.size){
          const door=this.thresholds.get(n)?.door
          if(door&&dist2(p,door.p)<1){
            const through=throughDoor(door,p,goal,terrainY)
            if(through)return through
          }
        }
        const q=this.waypoint(n),v=d[n]+Math.sqrt(dist2(p,q))*.78
        if(v<score&&clear(q)){index=n;score=v}
      }
      if(index===origin)return null
    }
    if(goal&&d[index]!==INF&&this.thresholds?.size){
      const direction=throughDoor(this.thresholds.get(index)?.door,p,goal,terrainY)
      if(direction)return direction
    }
    if(index!==origin)return unit(sub(this.waypoint(index),p))
    let direction
    for(let s=0;s<3;s++){
      let best=index
      for(let j=0;j<8;j++){
        const q=index+offsets[j]
        if(d[q]>=d[best])continue
        if(j>=4&&(a[index+(j%2===0?1:-1)]||a[index+(j<6?N:-N)]))continue
        best=q
      }
      if(index===best||direction&&direction!==best-index)break
      direction=best-index
      index=best
    }
    if(index===origin)return null
    const q=this.waypoint(index)
    // Centre on the clear cell before turning a corner. Taking the diagonal
    // directly can leave the capsule on the wrong side of the obstruction.
    const probe=goal?{}:null
    if(clear(q,index===origin+direction?probe:null))return unit(sub(q,p))
    // A three-cell lookahead can clip a jamb despite a clear next
    // stride. Returning to the current centre each time strands the
    // pursuer in a short oscillation, never triggering the bash timer.
    const next=this.waypoint(origin+direction)
    if(index!==origin+direction&&clear(next,probe))return unit(sub(next,p))
    // A low rail may obstruct the waist ray while the flood deliberately
    // crosses it. Continue to the local clearance and climbing probe, or
    // two shoulders can face each other trying to return to the centre.
    if(probe?.wall&&!blocksRoute(probe.wall,g.space))return unit(sub(next,p))
    const door=this.thresholds?.get(origin+direction)?.door
    if(door){
      // Approach sideways on our own side before trying to cross a
      // narrow opening at an angle. Never bypass the capsule check.
      const side=dot(sub(p,door.p),door.out)
      const stage=add(door.p,door.out,Math.sign(side)*.7)
      if(Math.abs(side)>.2&&dist2(stage,p)>.01&&clear(stage))return unit(sub(stage,p))
    }
    const here=this.waypoint(origin)
    return dist2(here,p)>.007?unit(sub(here,p)):unit(sub(next,p))
  }
}

// Keep one layout for the frequent crowd reads, regardless of which actor
// first acquired gear, saw the player or joined a group. JSON omits unused
// fields, so apply the same defaults on resume without re-rolling any state.
function liveActor(z){
  return {gear:undefined,attire:undefined,i:undefined,j:undefined,runX:0,runZ:0,group:undefined,radius:undefined,
    memory:undefined,memoryY:undefined,seenVelocity:undefined,observedAt:undefined,strideClue:undefined,doorClue:undefined,
    paneSight:undefined,runMetres:undefined,
    rally:undefined,rallyY:undefined,search:undefined,searchUntil:undefined,peek:undefined,
    reroute:undefined,decoy:undefined,press:undefined,onFriend:undefined,swingSpeed:undefined,notice:undefined,focus:undefined,...z}
}
export {infectedSnapshot}
export function infectedState(saved){
  const z=liveActor(infectedSnapshot(saved))
  if(saved.knockdown)resumeKnockdown(z,saved.knockdown)
  return z
}
export function infected(id,p,seed,aggressive=false,outfit=profession(id,seed)){
  const r=random(hash(id,seed))
  const {swift,scale,model}=rollInfectedBody(r),gear=infectedGear(id,seed)
  return liveActor({id,p:p.slice(),home:p.slice(),outfit,gear,scale,model,yaw:r(-Math.PI,Math.PI),
    hp:swift?69:98,pursuit:pursuitSpeed(id,seed),speed:0,stagger:0,attack:0,fall:0,wind:0,phase:r()*TAU,pace:swift?r(3.87,4.75):r(2.18,3.53),
    wander:r(0,8),sight:r(0,.18),alert:aggressive?60:0,wait:r(0,.8),see:false,stuck:0,force:aggressive})
}
function areaInfected(g,d,f,q,group){
  const z=infected(f.id,q,g.seedInt,false,profession(f.id,g.seedInt,d,f.p,group?.site))
  z.attire=spawnAttire(g,d,z.id,f.p,z.outfit,group?.site,q,f)
  z.outfit=dutyRole(z.outfit,z.attire)
  if(group)z.group=group.id
  if(f.metro){
    z.metro=f.metro
    z.floorY=f.y
    z.dormant=f.dormant
  }
  if(f.room){
    z.resident={id:f.room,out:f.out}
    z.floorY=g.space.ground(q)
    z.yaw=f.yaw
  }
  z.radius=f.roam??(f.wreck?2.6:group?5.2:streetResident(z)?10:3.6)
  return withInjury(g,z)
}
function dropBelongings(g,z){
  if(z.dropped)return
  z.dropped=true
  const costume=z.attire&&costumeFor(unpackAttire(z.attire).preset)
  const pieces=costume?undefined:recoveredGarments(g,z)
  const drop=g.addDrop(z.p,'infected',z.id,null,z.floorY??g.space.height(z.p),z.support,z.gear,z.outfit,costume,pieces)
  if(drop&&z.ragdoll&&!drop.support){
    z.ragdoll.loot=drop
    drop.y=z.ragdoll.origin.y+.12
  }
  const fabric=drop?.gear&&!costume&&gearFabric(g,z)
  if(fabric)(g.storedFabrics[drop.id]??={})[drop.gear]=fabric
}
// Reuse a small spatial hash. i,j remain the full cell coordinates, so a
// distant pursuer carried over from a fast drive cannot alias a neighbour.
const CELL=1.52, binsPerAxis=128, mask=binsPerAxis-1
const key=(x,z)=>(x&mask)*binsPerAxis+(z&mask)
const origin=[0,0]
const schedules=new WeakMap(),swept=new WeakMap()

// A station guard may have followed another seat out of local interest.
// Build this lookup only on the first otherwise admissible metro spawn
// after a dedicated room has repartitioned its actors.
function metroResidents(party){
  const residents=new Map()
  for(const peer of party.values())if(!peer.dead){
    for(const z of peer.enemies)residents.set(z.id,z)
  }
  return residents
}

function watchesSpawn(player,p,y){
  return dist2(p,player.p)+(y-player.y)**2<4**2||
    player.aim&&spawnExposed(player,p,y)&&player.space.cast(player.p,player.y+1.4,p,y+1.25,.08)>.99
}
function metroExposed(g,p,y){
  if(watchesSpawn(g,p,y))return true
  const visitor=g.coopWorld?.host&&g.coopWorld.peer
  if(visitor&&!visitor.dead&&dist2(visitor.p,p)+(visitor.y-y)**2<4**2)return true
  if(g.metroParty?.size>1)for(const peer of g.metroParty.values()){
    if(peer!==g&&!peer.dead&&watchesSpawn(peer,p,y))return true
  }
  return false
}

// A pose may change every frame. A swing belongs to one survivor, car,
// companion or guest session until it ends. Keep those references out of
// saves, just like the dedicated seat assignment.
const swings=new WeakMap(),others=new WeakMap(),onFoot=Symbol('on foot')
// Let the development tracer identify an observation without exposing a
// live target or adding actor references to a checkpoint.
export function sightSubject(g,z){
  if(z.decoy)return
  const t=others.get(z)
  if(t&&t===g.partner)return 'partner'
  if(t&&t===g.coopWorld?.visitor)return 'visitor'
  if(t?.seatId)return 'peer'
  if(nearbyRaider(g,t))return 'guard'
}
export function exposedSurvivor(g){
  return !g.dead&&g.health>0&&!g.helm&&!g.pilot&&!g.flight&&!g.passenger&&!g.driving
}
export function openReach(g,z,p,ground,target,ignore){
  const low=crawling(z)
  return Math.abs(target.y-ground)<(low?.52:1.04)&&
    g.space.cast(p,ground+heightOf(z),target.p,target.y+(low?.31:1),.065,ignore)>.99
}

// A newly arrived crew member can physically get between the planted
// arm and its original target. Check only at contact. Keep the swing
// committed and never transfer damage to the person blocking its path.
function crewInWay(g,z,ground,target,other){
  return other&&other!==target&&other.health!==0&&Math.abs(ground-other.y)<.86&&
    dist2(z.p,other.p)<dist2(z.p,target.p)&&segDist2(other.p,z.p,target.p)<.24**2&&
    openReach(g,z,z.p,ground,other)
}

function assignTarget(z,seat){
  if(z.targetSeat&&z.targetSeat!==seat){
    if(z.attack>0){z.attack=0;z.wait=Math.max(z.wait,.24)}
    z.sight=0
    z.see=false
    z.paneSight=undefined
    others.delete(z)
  }
  z.targetSeat=seat
}

function appendLocal(g,out){
  const {events,step}=g.horde.sounds
  // Dedicated throws remain in the local history for feedback, but the
  // room owns the audible event even if the originating seat goes away.
  for(const e of events)if(!e.lure||!g.roomLures)out.push(e)
  if(step)out.push(step)
}

function appendLures(g,out){
  const events=g.roomLures?.events
  if(!events?.length)return
  let kept=0
  for(const e of events)if(e.until>g.time){
    events[kept++]=e
    out.push(e)
  }
  events.length=kept
}

function resumedAlarm(g,e){
  e.resumed=true
  // The guard's newer lead and its deadline already came from the
  // checkpoint. Ringing for the infected must not restart that search.
  for(const group of g.raids.groups.values())if(group.trail&&g.time-group.trail.age>=e.at-.01){
    (group.consumed??=new WeakSet()).add(e)
  }
}

// The dedicated worker calls this once per outer tick. Each observer keeps
// every local target for combat, but the physics loop walks only its own
// actors. One world-space hash supplies avoidance across ownership borders.
export function prepareHorde(games,entries){
  const room=games[0].horde.shared||{bins:new Array(binsPerAxis**2).fill(null),
    pool:[],used:[],actors:[],climbs:new Climbers(),windowQueue:new Set(),sounds:[]}
  room.actors.length=room.sounds.length=0
  room.listeners=games
  room.metroResidents=null
  for(const g of games){
    const h=g.horde
    h.shared=room
    h.climbs=room.climbs
    h.windowQueue=room.windowQueue
    h.owned??=[]
    h.owned.length=0
    g.simulatedCount=0
    h.sounds.sample(g)
    appendLocal(g,room.sounds)
  }
  appendLures(games[0],room.sounds)
  for(const {a:z,owner,source} of entries){
    if(!owner){
      if(z.hp<=0&&!z.dropped)dropBelongings(source,z)
      continue
    }
    assignTarget(z,owner.seatId)
    owner.horde.owned.push(z)
    owner.simulatedCount++
    room.actors.push(z)
    if(z.hp<=0)continue
    if(!schedules.has(z))schedules.set(z,{phase:hash(z.id)>>>0,elapsed:0})
  }
  games[0].horde.organize(room,room.actors,origin)
}

// No time is banked for close combat. Running, attacking and falling
// bodies in reach, special transitions and vehicle sweeps stay at physics
// frequency. Distant walking integrates only the actual skipped interval.
function distantStep(g,z,dt){
  const plan=schedules.get(z)
  if(!plan)return dt
  const d=dist2(g.p,z.p)
  if(d<=15**2||z.hp<=0||z.attack||z.stagger||z.ingress||z.vault||z.descent||
    z.ragdoll||z.support||z.flight||z.press||z.reaction){
    plan.elapsed=0
    return dt
  }
  const every=Math.max(1,Math.round((d<35**2?.05:.1)/dt))
  plan.elapsed+=dt
  if((Math.round(g.time/dt)+plan.phase)%every&&plan.elapsed<.1)return 0
  const step=Math.min(plan.elapsed,.1)
  plan.elapsed=0
  return step
}

// Positive along the deck leads into a bore starting at this station.
// Negative leads into one ending here. A passing tunnel on the same line
// still needs a matching endpoint and an open portal on this deck.
function railApproach(floor,forward){
  if(!forward)return
  if(floor.tunnel)return target=>target?.tunnel&&target.id===floor.id
  const {rail}=floor,along=dot(rail.u,forward)
  if(rail.line==null||Math.abs(along)<=.1||!rail.open?.[along>0?1:0])return
  const end=along>0?'from':'to'
  return target=>target?.tunnel&&target.rail?.line===rail.line&&target.rail[end]===rail.station
}

const localMetroRange=108
// A busy interchange or side passage can fill the layer before the next
// group is in range. Leave room for the 72 m extension at roughly six
// guards per ten metres. The extension still uses the normal layer cap.
const railReserve=Math.ceil((populateAt-localMetroRange)*.6)

// A checkpoint can already be at the cap. Only exchange a sleeping guard
// behind a wall or beyond sight on a different floor. Other players may
// still be watching, simulating or sending hits on that same actor.
function sleepingGuards(g,floor){
  const candidates=[]
  for(let i=0;i<g.enemies.length;i++){
    const z=g.enemies[i]
    if(!z.metro||!z.dormant||z.hp<=0||!Number.isFinite(z.floorY)||z.alert>0||z.force||z.see||
      z.attack>0||z.stagger>0||z.ragdoll||z.flight||z.vault||z.support||z.descent||z.ingress||
      z.missing||g.injuredInfected?.[z.id]||g.coopWorld?.shared?.has(z.id))continue
    const range=dist2(g.p,z.p)
    if(range<64**2)continue
    const deck=g.space.metro(z.p,z.floorY)
    if(!deck||deck.id===floor.id)continue
    candidates.push({i,z,range})
  }
  // Try the most distant first. Ray tests are needed only for a full
  // layer and an otherwise valid replacement inside drawing distance.
  return candidates.sort((a,b)=>a.range-b.range)
}

export class Horde{
  constructor(g){
    this.g=g;this.flow=new Flow();this.tick=0
    this.bins=new Array(binsPerAxis**2).fill(null)
    this.used=[];this.pool=[]
    this.contacts=new VehicleContacts()
    this.climbs=new Climbers()
    this.groups=new Map();this.tangle=0
    this.sounds=new Soundscape()
    this.attackWait=0;this.groan=0;this.noise=null;this.cooldown=0;this.count=0
  }
  get noise(){return this.sounds.last}
  set noise(event){
    this.sounds.last=event
    if(!event){this.sounds.events.length=0;this.sounds.step=null;this.sounds.nextStep=0}
  }
  hear(p,r,seconds=1,decoy=false,y=this.g.y,squad,vehicle){
    const sound=this.sounds.emit(this.g,p,r,seconds,decoy,y,vehicle)
    if(squad)sound.squad=squad
    // Wildlife and instrument panels still consume the last explicit cue.
    if(!(this.noise?.decoy&&!decoy&&this.noise.until>this.g.time&&r<26))this.noise=sound
    return sound
  }
  report(p,r,seconds,{source=this.g,y=this.g.y,height,ground,squad,vehicle}={}){
    const event=this.hear(p,r,seconds,false,y,squad,vehicle)
    if(!vehicle&&source!==this.g)event.vehicle=undefined
    if(event.vehicle)event.seat=this.g.seatId
    return emittedReport(event,source,height,ground)
  }
  get hearing(){
    const g=this.g
    if(this.shared&&g.otherSimulation)return this.shared.sounds
    // The last listener has no partition. Mix the room alarms once per
    // simulation step, including before the first post-disconnect AI tick.
    const events=g.roomLures?.events
    if(!events?.length)return null
    const {step,events:local}=this.sounds
    const mix=this.mix??={sounds:[]}
    if(mix.time!==g.time||mix.last!==local.at(-1)||mix.step!==step||mix.lure!==events.at(-1)){
      mix.sounds.length=0
      appendLocal(g,mix.sounds)
      appendLures(g,mix.sounds)
      mix.time=g.time;mix.last=local.at(-1);mix.step=step;mix.lure=events.at(-1)
    }
    return mix.sounds
  }
  bindLures(role,events,rows){
    const g=this.g
    // The first listener can spawn far from this floor. Restore using
    // the original deck, without relying on the listener's loaded tiles.
    if(rows)for(const [seat,x,z,y,metro,left] of rows){
      const until=g.time+left
      const e={seat,p:[x,z],y,metro,until,at:until-8,lure:true,decoy:true,radius:47}
      events.push(e)
      resumedAlarm(g,e)
    }
    const own=events.filter(e=>e.seat===role)
    g.roomLures={role,events,own}
    const latest=own.at(-1)
    if(latest)g.lure={p:latest.p,y:latest.y,until:latest.until}
  }
  lure(p,y,until=this.g.time+8){
    const g=this.g
    const e=this.sounds.emit(g,p,47,until-g.time,true,y)
    e.lure=true
    e.at=until-8
    if(g.roomLures){
      const {role,events,own}=g.roomLures
      e.seat=role
      if(own.length===8){
        const i=events.indexOf(own.shift())
        if(i>=0)events.splice(i,1)
      }
      own.push(e);events.push(e)
    }
    this.noise=e
    g.lure={p:e.p,y:e.y,until}
    return e
  }
  // Restore after loading the floor, so a station alarm never leaks up
  // to street level. A room clock may have advanced or started over.
  resumeLures(saved){
    const g=this.g,offset=Math.min(0,g.time-saved.time)
    for(const {p,y,until} of saved.lures){
      if(until+offset<=g.time||!g.space.get(p))continue
      resumedAlarm(g,this.lure(p,y,until+offset))
    }
  }
  // Killed IDs are permanent. These smaller, temporary footprints also
  // stop never-admitted occupants backfilling the fight when slots free up.
  // Horizontal departure, not time or another storey, ends protection.
  clearPlatform(z){
    const areas=this.g.metroClears
    if(!areas.some(a=>Math.abs(a.y-z.floorY)<1&&dist2(a.p,z.p)<5**2))
      areas.push({p:z.p.slice(),y:z.floorY})
  }
  releaseClears(){
    const {g}=this,areas=g.metroClears
    if(!areas.length)return
    const players=g.metroParty?[...g.metroParty.values()]:[g]
    for(let i=areas.length-1;i>=0;i--){
      const area=areas[i]
      if(!players.some(player=>!player.dead&&dist2(area.p,player.p)<=160**2))areas.splice(i,1)
    }
  }
  // Older files keep active actor health directly, with no district
  // index. Derive the original maximum from the same stable identity.
  importInjuries(){
    const g=this.g
    if(g.mode!=='survival')return
    for(const z of g.enemies){
      if(z.hp<=0||z.hp>=98&&!z.missing||Object.hasOwn(g.injuredInfected,z.id))continue
      const {swift}=rollInfectedBody(random(hash(z.id,g.seedInt)))
      if(z.missing||z.hp<(swift?69:98))rememberInjury(g,z)
    }
  }
  seedArea(sector){
    const g=this.g
    if(g.mode!=='survival'||g.rules?.population===0||g.coopWorld?.following)return
    const floor=g.space.metro?.(g.p,g.y),underground=!!floor
    // Backing away from a fight still approaches the next group. Only
    // look one way at a time. The exposure check uses the actual camera.
    const forward=(floor?.tunnel||floor?.rail?.station)&&
      (g.speed>=.36&&dot(g.velocity,g.velocity)>.09?unit(g.velocity):facing(g.camYaw))
    // A crowded intersection can already fill every slot before descent.
    // Keep the inactive layer for the return trip, outside this layer's budget.
    const limit=dayCapacity(g),prefix=underground?'':nightPrefix(nightWatch(g))
    const road=!underground&&roadView(g,limit),reserveAhead=road?.reserve||0
    const city=!underground&&cityBlock(g),streetLimit=city?cityPopulation*(g.rules?.population??1):0
    let outdoors=0,households=0
    let daylight=limit,visitors=0
    let remaining=MAX_INFECTED
    // Living metro occupants can leave interest before their home sectors
    // unload. A sector's permanent marks must not keep them from returning.
    const residents=underground?new Set():null
    let party,streets
    const count=z=>{
      remaining--
      if(underground)return
      if(city&&z.hp>0&&!z.force&&!z.id.startsWith('chase/')){
        if(z.resident)households++
        else outdoors++
      }
      if(nightVisitor(z))visitors++
      // The pavement population fills gaps after authored encounters.
      // Leave their budget available at the next streamed junction.
      else if(!z.force&&!z.id.startsWith('chase/')&&(!city||!streetResident(z)))daylight--
    }
    for(const z of g.enemies){
      if(!!z.metro===underground)count(z)
      // A legacy co-op transfer may not have recovered its layer yet.
      residents?.add(z.id)
    }
    // Neighbouring seats seed in sequence before the moving grid is
    // rebuilt. Share their newly admitted bodies as well as their IDs,
    // or a second camera can double the budget at dusk and on joining.
    if(!underground&&g.metroParty?.size>1&&(city||daylight+reserveAhead>0||prefix)){
      streets=new Set(g.enemies.map(z=>z.id))
      for(const peer of g.metroParty.values()){
        if(peer===g||peer.dead)continue
        for(const z of peer.enemies){
          if(z.metro||streets.has(z.id))continue
          streets.add(z.id)
          if(dist2(z.p,g.p)<=populateAt**2&&g.space.get(z.p))count(z)
        }
      }
    }
    remaining=Math.max(0,remaining)
    const approach=railApproach(floor,forward),reserve=approach?railReserve:0
    const platform=approach&&floor.rail?.station!=null?floor.rail:null
    // Even a single seat in a dedicated room may have a shot in flight
    // against an earlier pose of this actor.
    const canReplace=floor?.tunnel&&!this.shared&&!g.otherSimulation&&!g.metroParty&&!g.seatId&&!g.coopWorld?.peer
    if(remaining<0||(!remaining&&!canReplace))return
    let sleepers
    const addOne=(d,f,group,entry)=>{
      const spawned=d.spawned
      if(spawned.has(f.id)||streets?.has(f.id)||!remaining&&!entry?.staged)return
      if(!!f.metro!==underground||residents?.has(f.id))return
      if(city&&!f.room&&outdoors>=streetLimit)return
      if(f.room&&(city&&households>=cityHouseholds||g.raids?.holds(f.room)))return
      if(f.metro&&g.rules?.population<1&&roll(hash(f.id,g.seedInt),731)>=g.rules.population){
        spawned.add(f.id)
        return
      }
      const distance=dist2(f.p,g.p)
      if(distance>populateAt**2||!g.space.get(f.p))return
      if(d.deferred?.get(f.id)>g.time)return
      if(f.metro&&g.metroClears.some(a=>Math.abs(a.y-f.y)<=4&&dist2(a.p,f.p)<=48**2))return
      if(Object.hasOwn(g.killed,f.id)||f.wreck&&g.wreckage[f.wreck]||
        !f.metro&&(g.enemies.some(z=>z.id===f.id)||distance<(group?26:16)**2)){
        spawned.add(f.id)
        return
      }
      if(f.metro&&g.metroParty?.size>1){
        // A joining seat seeds before its first partition. Otherwise all
        // seats reuse a single lookup for this outer simulation tick.
        if(!party){
          party=this.shared?.metroResidents??metroResidents(g.metroParty)
          if(this.shared)this.shared.metroResidents=party
        }
        const peer=party.get(f.id)
        if(peer){
          residents.add(f.id)
          if(dist2(peer.p,g.p)<=populateAt**2&&g.space.get(peer.p))remaining--
          return
        }
      }
      const clear=q=>{
        if(f.metro){
          const floor=entry?.deck??g.space.metro(q,f.y)
          if(!floor||Math.abs(floor.y-f.y)>.16||floor.clearance<1.8)return false
          return !g.space.solid(q,floor.y,.315,1.8)&&
            !g.enemies.some(z=>z.hp>0&&z.metro&&Math.abs(z.floorY-f.y)<1.5&&dist2(q,z.p)<.88)
        }
        if(!g.space.get(q)||g.space.water(q))return false
        const room=g.space.room(q)
        if(f.room?room?.id!==f.room:room)return false
        return !g.space.solid(q,room?.y??g.space.height(q),.34,1.8)&&!g.enemies.some(z=>z.hp>0&&!z.metro&&dist2(q,z.p)<.88)
      }
      let q=f.p
      if(!clear(q)){
        if(!group)return
        q=null
        for(let i=1;i<=9;i++){
          const sample=add(f.p,dir(f.angle+i*2.4),i*.92)
          if(dist2(sample,g.p)>26**2&&clear(sample)){q=sample;break}
        }
        if(!q)return
      }
      // A lamp is reversible. Leave the site eligible if its owner packs
      // up or the fire goes out. Check the final offset on its own floor.
      if(coveringLight(g,q,f.metro?f.y:f.room?g.space.ground(q):g.space.height(q)))return
      // Retry a watched spot once the survivor has looked away.
      const visible=f.metro?metroExposed(g,q,f.y):streetWatched(g,q)
      if(visible){
        d.deferred??=new Map()
        d.deferred.set(f.id,g.time+1.15)
        return
      }
      let slot
      if(!remaining){
        // Do this after the population, clearance and exposure checks.
        // Never retire a guard unless the new one can actually enter.
        sleepers??=sleepingGuards(g,floor)
        while(sleepers.length){
          const {i,z,range}=sleepers.pop()
          if(range<=(lastVisible+6)**2&&(spawnExposed(g,z.p,z.floorY)||
            g.space.cast(g.p,g.y+1.4,z.p,z.floorY+1.25,.08)>.99))continue
          slot=i
          break
        }
        if(slot==null)return
      }
      if(f.metro)residents.add(f.id)
      else spawned.add(f.id)
      d.deferred?.delete(f.id)
      const resident=areaInfected(g,d,f,q,group)
      if(slot!=null)g.enemies[slot]=resident
      else{
        g.enemies.push(resident)
        remaining--
      }
      if(f.metro)party?.set(f.id,resident)
      else if(city){
        if(f.room)households++
        else outdoors++
      }
      return true
    }
    // A newly streamed sector cannot measure the whole settlement alone.
    // At night rank the same nearby addresses regardless of delivery order.
    const sectors=sector&&(!prefix||g.space.get(sector.origin)!==sector)?[sector]:g.space.sectors.values()
    if(!underground){
      const sites=surfaceSites(g,sectors,limit,this.groups)
      // Let road encounters borrow from the night headroom. Keep both
      // relay waves available, even when sunset catches a car at speed.
      let extra=Math.min(reserveAhead,daylight+reserveAhead,daylight+limit*(NIGHT_POPULATION-1)-visitors)
      if(city)extra=Math.min(extra,streetLimit-outdoors)
      if(extra>0){
        const strip=Array.isArray(sectors)?sectors:g.space.sectors.values()
        for(const {d,f,group} of roadSites(g,strip,sites,road)){
          if(addOne(d,f,group)){daylight--;extra--}
          if(extra<=0||!remaining)break
        }
      }
      for(const {d,f,group} of sites){
        if(daylight<=0||!remaining)break
        if(addOne(d,f,group))daylight--
      }
      if(city){
        // The same infected stay on the streets through dusk and dawn.
        // Night still changes their hearing, pursuit and attack timing.
        if(outdoors<streetLimit&&remaining){
          for(const {d,f} of cityArrivals(g)){
            if(!g.space.get(f.p)||!roamingGround(g.space,f.p,g.space.height(f.p)))continue
            addOne(d,f)
            if(outdoors>=streetLimit||!remaining)break
          }
        }
        return
      }
      if(!prefix||!remaining||visitors>=limit*(NIGHT_POPULATION-1))return
      const roster=nightRoster(g,sites,limit)
      const vacancies=Math.min(roster.total,limit*(NIGHT_POPULATION-1)+Math.min(0,daylight))-visitors
      if(vacancies<=0)return
      let arrived=0
      for(const {d,id,p,q} of nightArrivals(g,roster,prefix,streets)){
        const z=areaInfected(g,d,{id,p},q)
        z.radius=18
        g.enemies.push(z)
        remaining--;arrived++
        if(!remaining||arrived>=vacancies)break
      }
      return
    }
    // A single platform can span several sectors. Give the nearest guards
    // on this level priority over a whole interchange stacked beneath it.
    const queue=[]
    for(const d of sectors){
      d.spawned??=new Set()
      for(const f of d.spawns){
        if(!f.metro||d.spawned.has(f.id)||residents.has(f.id))continue
        const range=dist2(f.p,g.p)
        // The next stretch must fill before it enters the watched
        // cone. Give the same line priority at a fresh start too.
        const far=range>localMetroRange**2
        if(range>populateAt**2)continue
        const ahead=approach&&dot(sub(f.p,g.p),forward)>0
        if(!ahead&&far)continue
        const deck=approach?g.space.metro(f.p,f.y):undefined
        const staged=!!(ahead&&approach(deck))
        if(far&&!staged)continue
        // Crossing lines are separated by rock. Leave those slots
        // eligible for when a player actually reaches that line.
        if(floor.tunnel&&deck?.tunnel&&deck.id!==floor.id&&deck.rail?.line!==floor.rail?.line)continue
        const dy=Math.abs(f.y-g.y)
        // Let the island itself use half the reserve while its next
        // sector is in transit. Another deck cannot use those places.
        const local=platform&&deck?.rail?.station===platform.station&&deck.rail.line===platform.line
        const hold=staged?0:local?Math.ceil(reserve/2):reserve
        if(!staged&&remaining<=hold)continue
        queue.push({d,f,deck,staged,hold,rank:range+dy*dy*4+(dy>4?32**2:0)})
      }
    }
    if(queue.length>remaining-reserve)
      queue.sort((a,b)=>a.hold-b.hold||a.rank-b.rank||a.f.id.localeCompare(b.f.id))
    for(const entry of queue){
      if(!entry.staged&&remaining<=entry.hold)break
      if(!remaining&&(!canReplace||sleepers?.length===0))break
      addOne(entry.d,entry.f,null,entry)
    }
  }
  reports(){
    const groups=[]
    for(const [id,site] of this.groups){
      const living=this.g.enemies.filter(z=>z.group===id&&z.hp>0)
      if(living.length<4)continue
      const p=living.reduce((sum,z)=>add(sum,z.p,1/living.length),[0,0])
      groups.push({p,name:site.name,size:living.length})
    }
    return groups
  }
  get needsWave(){
    const {round,enemies}=this.g
    // If the last pursuer fell just before travel, let the next update
    // finish that round instead of replacing the defeated wave.
    return !round.cleared&&!enemies.length&&!this.unplaced&&(!round.size||remainingWave(this.g)>0)
  }
  canDeploy(g){
    const {space,p}=g
    // The pursuit grid can target the nearest shore while swimming. That
    // does not make the water a playable place to start a round.
    return space.get(p)&&!space.water(p)&&!space.metro(p,g.y)&&!space.solid(p,g.y,.32,1.68,g.driving||g.support)
  }
  deployRound(g,shelter){
    if(!this.canDeploy(g))return 0
    const {round}=g
    // A traveller record includes kills since the last crowd tick. With
    // no actors or travellers, preserve the score already credited. Older
    // saves without a series still have to play their advertised wave.
    const needed=remainingWave(g)
    const limit=g.benchmark?MAX_INFECTED:waveLimit(round.profile,round.number)
    return this.wave(needed||limit,true,shelter,needed,g,missingPursuers(g))
  }
  // A partially readable population must keep the actors still present.
  // On a cramped street, pending identities remain in the count and can
  // be deduced again on reload. Travel carries them like any pursuer.
  recoverRound(){
    const g=this.g,retry=!!this.unplaced,ids=this.unplaced??missingPursuers(g)
    if(!ids?.length)return
    this.unplaced=ids
    if(g.flight||!this.canDeploy(g))return
    const total=g.enemies.length+ids.length
    if(this.wave(total,true,undefined,total,g,ids,retry)===total)this.unplaced=null
  }
  travellers(){
    const g=this.g
    const list=g.enemies.map(({id,outfit,hp,missing,attire})=>({id,outfit,hp,missing,attire}))
    if(this.unplaced)for(const id of this.unplaced){
      const {hp,outfit}=infected(id,g.p,g.seedInt,true)
      list.push({id,hp,outfit})
    }
    return list
  }
  // Stage without touching the survivor, the existing wave, its loot or
  // the current mount. Failure leaves the cleared checkpoint playable.
  prepareRound(round){
    const preview=Object.assign(Object.create(this.g),{round,enemies:[]})
    if(this.deployRound(preview))return preview.enemies
  }
  startRound(shelter,prepared){
    const g=this.g,{round}=g
    if(!this.needsWave)return false
    if(prepared){
      g.enemies=prepared
      g.wave++
      this.count=prepared.length
    }else this.count=this.deployRound(g,shelter)
    if(!this.count)return false
    const fresh=!round.size
    round.size||=this.count
    round.origin??=g.wave
    delete round.remaining
    delete round.travellers
    if(fresh&&!g.benchmark)callHorde(g)
    return true
  }
  wave(total=MAX_INFECTED,forced=true,shelter,minimum=0,g=this.g,restored,retry=false){
    const flow=this.flow
    // Seed the spawn flood from the street side of a closed building.
    // The movement flood still targets the survivor and respects the door.
    let street=shelter?.target
    if(!street&&g.room?.door){
      const door=g.space.nearby(g.room.door,'doors',.64).find(d=>d.id===(g.room.stairs?.id||g.room.id))
      if(door)street=add(door.p,door.out,1.85)
    }
    const target=street||streetGoal(g)
    flow.update(g,true,target)
    // A distant access door can fall outside the local field. Its flood
    // was skipped, so the old costs cannot establish a connected route.
    if(flow.index(target)<0)return g.enemies.length
    // A torn roster may leave just one missing ID on a narrow strip of
    // land. After a failed placement, sweep all bearings on each retry
    // instead of testing the same 49 points for the rest of the round.
    const salt=retry?'/'+Math.floor(g.time*10):''
    const initial=g.enemies.length,r=random(hash('wave'+g.wave+salt,g.seedInt))
    const column=!initial&&!shelter&&g.firstVisit&&openingColumn(g)
    const pattern=g.mode==='horde'&&!g.benchmark&&!g.round.size&&g.round.series&&g.round.series.choice!=='standard'
    let attempts=0
    total=Math.min(MAX_INFECTED,total)
    const perActor=49,budget=(restored?restored.length:total)*perActor
    while(g.enemies.length<total&&attempts++<budget){
      // Spawn on the player's connected component, outside immediate reach.
      let p
      if(column)p=column.next(attempts)
      else if(shelter&&attempts<=28)p=frontRow(shelter,attempts-1,r)
      else if(pattern&&attempts<=total*5)p=formation(g,r,attempts)
      else{
        const d=r(20,60)
        const offset=retry?(attempts+r())*TAU/perActor:r()<.66?r(-.81,.81):r(-Math.PI,Math.PI)
        p=add(g.p,facing(g.camYaw+offset),d)
      }
      const i=flow.index(p)
      if(i<0||flow.cost[i]===INF||!g.space.get(p)||g.space.room(p)||g.space.water(p))continue
      const y=g.space.height(p)
      if(g.space.solid(p,y,.43))continue
      if(retry){
        if(streetWatched(g,p,y)||!roamingGround(g.space,p,y))continue
      }else if(spawnExposed(g,p,y))continue
      if(g.enemies.some(z=>dist2(z.p,p)<.91))continue
      if(coveringLight(g,p,y)||column&&!column.visible(p))continue
      const prior=g.round.travellers?.[g.enemies.length]
      const id=prior?.id||restored?.[g.enemies.length-initial]||'wave/'+(g.wave+1)+'/'+g.enemies.length
      const z=infected(id,p,g.seedInt,forced,prior?.outfit||profession(id,g.seedInt,g.space.get(p),p))
      if(column)column.equip(z,g.enemies.length)
      else{
        z.attire=restoredAttire(g,g.space.get(p),prior?.attire?prior:z,p)
        if(!prior)z.outfit=dutyRole(z.outfit,z.attire)
      }
      if(prior){z.hp=prior.hp;z.missing=prior.missing}
      if(retry){
        z.rally=(flow.rejoinPoint(g.space)||p).slice()
        z.rallyY=g.space.height(z.rally)
      }
      g.enemies.push(z)
    }
    if(street)flow.update(g,true)
    // A fresh wave may be small. A travelling survivor must keep every
    // remaining pursuer, even if it takes another street to fit them.
    if(g.enemies.length<minimum)g.enemies.length=initial
    if(g.enemies.length>initial&&!restored)g.wave++
    return g.enemies.length
  }
  returnPursuer(z){
    // Once a chase leaves the simulation ring, re-enter the same actor well
    // outside close view. Preserve injuries, identity and the total remaining.
    const g=this.g,flow=this.flow
    if(flow.target<0||streetWatched(g,z.p,z.floorY))return false
    const r=random(hash(z.id,Math.floor(g.time)))
    const behind=g.aim?.axis?Math.atan2(-g.aim.axis[0],g.aim.axis[2]):g.camYaw+Math.PI
    for(let i=0;i<52;i++){
      // A pier may have only a narrow strip of connected land to one
      // side. After the normal first picks, fan out towards both edges
      // of the blind spot. Still wait if the entire strip is in view.
      const angle=behind+(i<8?r(-1.35,1.35):(i%2?1:-1)*(Math.floor((i-8)/2)+r())*.094)
      const p=add(g.p,facing(angle),r(52,90))
      const k=flow.index(p)
      if(k<0||flow.cost[k]===INF||!g.space.get(p)||g.space.water(p)||g.space.room(p))continue
      const y=g.space.height(p)
      if(streetWatched(g,p,y)||g.space.solid(p,y,.41)||!roamingGround(g.space,p,y)||coveringLight(g,p,y))continue
      if(g.enemies.some(other=>other!==z&&dist2(other.p,p)<1.05))continue
      const rally=flow.rejoinPoint(g.space)||p
      interruptEntry(z);clearClimb(z);clearDetour(z)
      others.delete(z);swings.delete(z);g.coopWorld?.pursued?.delete(z)
      delete z.floorY;delete z.flight;delete z.ragdoll;delete z.reaction;delete z.push
      z.p=p;z.home=p.slice();z.rally=rally.slice();z.rallyY=g.space.height(rally)
      if(!z.memory||!activeSound(z,g.time)||flow.index(z.memory)<0){
        z.memory=z.memoryY=undefined
        z.decoy=false
      }
      z.yaw=heading(sub(z.memory||rally,p))
      z.search=z.searchUntil=z.peek=z.seenVelocity=z.press=z.notice=z.focus=z.onFriend=undefined
      z.observedAt=z.strideClue=z.doorClue=z.paneSight=undefined
      z.sight=z.stuck=z.attack=z.speed=z.stagger=0
      z.see=z.reroute=false
      return true
    }
    return false
  }
  prune(leaving=false){
    const g=this.g
    if(!leaving&&g.mode==='horde'&&g.enemies.length)this.flow.update(g)
    const removed=new Set()
    const prefix=nightPrefix(nightWatch(g))
    g.enemies=g.enemies.filter(z=>{
      const far=dist2(z.p,g.p)>(g.mode==='horde'?lastVisible+6:populateAt+10)**2
      if(z.hp>0){
        if(g.mode!=='horde'){
          const street=streetResident(z)
          if(far||street&&bystander(z)&&behindBlock(g,z)&&!streetWatched(g,z.p,z.floorY)){
            // A U-turn can keep the sector loaded. Only release an
            // authored site after its home is gone too. Pavement sites
            // must pass the camera check again on re-entry. The run
            // keeps the death and injury records in either case.
            if(street||!z.metro&&!z.force&&!nightVisitor(z)&&z.home&&dist2(z.home,g.p)>populateAt**2){
              for(const d of g.space.sectors.values())if(d.spawned?.delete(z.id))break
            }
            return false
          }
          if(retiring(z,prefix)&&dist2(z.p,g.p)>20**2&&!streetWatched(g,z.p,z.floorY))return false
          return true
        }
        if(far&&!leaving)this.returnPursuer(z)
        return true
      }
      if(!leaving&&!far&&g.time-z.deadTime<45)return true
      dropBelongings(g,z)
      removed.add('drop/'+z.id)
      return false
    })
    // Keep scavengable items visible after the fallen model leaves the pool.
    g.drops=g.drops.filter(d=>{
      if(d.kind!=='infected'&&!d.id.startsWith('drop/'))return true
      if(g.cache[d.id]&&!Object.keys(g.cache[d.id]).length){delete g.cache[d.id];return false}
      if(removed.has(d.id)){d.kind='dropped';if(!d.outfit)d.name='Abandoned belongings'}
      return true
    })
  }
  // Round-specific loot is available throughout the following round.
  // A campaign's persistent drops and the player's own piles are separate.
  retireWaves(){
    const g=this.g
    if(g.mode!=='horde')return
    const recent='wave/'+(g.round.origin||g.wave)+'/'
    const retired=id=>id.startsWith('wave/')&&!id.startsWith(recent)
    for(const id in g.killed)if(retired(id))delete g.killed[id]
    g.drops=g.drops.filter(d=>!d.id.startsWith('drop/wave/')||!retired(d.id.slice(5)))
    for(const index of [g.cache,g.storedExpiry,g.storedFabrics]){
      for(const id in index)if(id.startsWith('drop/wave/')&&retired(id.slice(5)))delete index[id]
    }
  }
  windowQueue=new Set()
  organize(index=this,actors=this.g.enemies,p=this.g.p){
    const {climbs,windowQueue,bins,used,pool}=index
    climbs.begin()
    windowQueue.clear()
    for(const k of used){
      const bucket=bins[k]
      bucket.length=0;pool.push(bucket);bins[k]=null
    }
    used.length=0
    for(const z of actors){
      if(z.hp<=0||z.ragdoll)continue
      if(z.ingress)windowQueue.add(z.ingress.id)
      if(z.vault||z.support)climbs.reserve(z)
      const i=Math.floor((z.p[0]-p[0])/CELL),j=Math.floor((z.p[1]-p[1])/CELL),k=key(i,j)
      let bucket=bins[k]
      if(!bucket){used.push(k);bins[k]=bucket=pool.pop()||[]}
      bucket.push(z);z.i=i;z.j=j
      // Every observer gets the same pre-turn velocity, even in a
      // shared room. Project it once per body instead of once per pair.
      if(this.g.mode==='survival'){
        z.runX=z.speed?z.speed*Math.sin(z.yaw):0
        z.runZ=z.speed?-z.speed*Math.cos(z.yaw):0
      }
    }
  }
  separation(z,crowd){
    // Reject distant pairs before reading the neighbor's changing movement
    // state. Bucket order and live positions matter as earlier actors move.
    const px=z.p[0],py=z.p[1],row=z.i,col=z.j
    const bins=this.shared?.bins||this.bins
    const floor=z.floorY,support=z.support
    let x=0,y=0,stiffness=0,count=0
    const reach=crowd?.reach||0,contacts=crowd?.contacts
    for(let i=row-1;i<=row+1;i++)for(let j=col-1;j<=col+1;j++){
      const b=bins[key(i,j)]
      if(!b)continue
      for(let k=0;k<b.length;k++){
        const v=b[k],p=v.p
        const dx=px-p[0],dy=py-p[1],d2=dx*dx+dy*dy
        if(d2>=1.04||d2<.000001||v===z||v.i!==i||v.j!==j||v.vault||v.descent)continue
        if(!!z.metro!==!!v.metro||floor!==undefined&&v.floorY!==undefined&&Math.abs(floor-v.floorY)>1.44)continue
        if((support||v.support)&&support!==v.support)continue
        const d=Math.sqrt(d2),w=((1.02-d)**2*8.2+Math.max(0,.68-d)*16)/d
        x+=dx*w;y+=dy*w
        stiffness+=(1.02-d)*16.4+(d<.68?16:0)
        if(d<reach){
          contacts[count++]=dx/d;contacts[count++]=dy/d
          contacts[count++]=d
        }
      }
    }
    if(crowd){crowd.stiffness=stiffness;crowd.count=count}
    return [x,y]
  }
  // Store identity only for the duration of visual contact. Steering and
  // searches read a detached observation, never the current pose of a
  // companion, guest or another seat between sight checks.
  observe(z,subject,d,ground){
    const g=this.g,own=subject===g,lit=litSubject(subject)
    const prior=others.get(z)
    const fresh=!z.see&&!prior&&z.alert<=0
    const acquired=z.decoy||(own?!z.see:prior!==subject)
    if(own){
      if(prior)others.delete(z)
    }else{
      others.set(z,subject)
      z.sight=Math.min(z.sight,.16)
    }
    z.see=own
    z.reroute=own&&!z.metro&&this.flow.crossesWater(z.p,subject.p)
    const answered=acquired&&!z.force&&this.warn(z)
    if(acquired&&d<=24)signalPursuit(this,z,answered?'packCall':'spotted',ground)
    if(fresh&&!lit&&!z.notice)notice(z,subject.p,'sight')
    else if(z.search&&!lit&&d>2.6&&canSweep(g,z,ground))notice(z,subject.p,'redirect')
    else if(z.notice&&(acquired||lit))z.notice.age=Math.max(z.notice.age,z.notice.duration)
    z.alert=own||subject.seatId?11:nearbyRaider(g,subject)?2.7:5
    const motion=observedMotion(z,subject,g.time,!acquired)
    remember(z,subject.p,subject.y,z.alert)
    seenSource(z,subject,g.time)
    z.observedAt=g.time
    z.seenVelocity=motion
    if(d<12&&g.time>this.groan){
      this.groan=g.time+1.3+roll(hash(z.id),this.tick)*1.7;g.sound('groan',z.p,1,z.floorY,z)
    }
  }
  investigate(z,cue,d,ground){
    const g=this.g,fresh=z.alert<=0
    // A tap on this same body is consistent with the recoil. Keep the
    // incoming direction instead of turning towards our own feet.
    if(z.reaction&&!cue.decoy&&!cue.motion&&cue.radius<=16&&dist2(cue.p,z.p)<.66**2)return
    // Even a quiet clink prompts a fresh look. After the eye check, keep
    // the recent trail unless the noise is close to it or more urgent.
    if(!cue.decoy&&!cue.vehicle&&cue.radius<13&&z.observedAt!=null&&g.time-z.observedAt<.62&&
      z.memory&&dist2(z.memory,cue.p)>3.5**2)return
    if(others.delete(z))g.coopWorld?.pursued?.delete(z)
    if((cue.decoy?!z.decoy:fresh&&!z.force)&&(d<=24||g.coopWorld?.visitor))
      signalPursuit(this,z,'investigate',ground,cue.decoy)
    const point=soundBearing(z,cue)
    if(fresh)notice(z,point,'sound')
    else if(followsMotor(z,cue)&&!z.search){
      // Keep turning with a passing engine. A new sound sample isn't
      // another reason to plant the feet and start the glance over.
      if(z.notice&&z.notice.age<z.notice.duration)z.notice.bearing=heading(sub(point,z.p))
    }else if(canSweep(g,z,ground)&&(z.search||cue.decoy&&!z.decoy||
      (!z.notice||cue.decoy)&&z.memory&&dist2(z.memory,point)>4))notice(z,point,'redirect')
    const trail=heardStride(z,cue)
    const location=cue.motion&&!cue.vehicle?point:cue.p
    remember(z,location,cue.ground??cue.y,listeningTime(z,cue,location),!!cue.decoy)
    z.strideClue=trail
    heardPoint(z,cue)
    if(!z.force)z.sight=Math.min(z.sight,.21)
  }
  sense(z,d,g,ground=z.floorY??g.space.height(z.p),aggression=nightWatch(g)?.night?NIGHT_AGGRESSION:1,heard){
    // A second survivor stepping closer cannot pull the shoulders off
    // a committed strike. The original still has to pass the sight ray.
    const swing=z.attack>recoverAt&&swings.get(z)
    const committed=swing&&(z.onFriend?(swing===g.coopWorld?.pursued?g.coopWorld.visitor:swing):g)
    const sample=subjectInSight(g,z,d,ground,aggression,this.shared?.listeners,others.get(z),committed)
    let subject=sample?.subject,distance=sample?.distance??Infinity,exposure=sample?.exposure
    if(!z.metro&&g.raids?.actors.size&&committed!==g){
      const victim=spotRaider(g,z,ground,distance,openReach,aggression)
      if(victim&&(!committed||committed===victim)){subject=victim;distance=dist(subject.p,z.p);exposure=1}
    }
    // Glass can reveal a silhouette but still blocks movement and contact.
    const glass=(!committed||committed===g)&&!subject&&!g.dead&&!g.flight&&!z.metro&&!crawling(z)&&g.room&&d<=14&&
      !z.decoy&&inView(g,z,g,d,aggression)&&windowSense(g,z,d)&&!g.effects.obscured(z.p,g.p,g.y)
    if(glass){subject=g;distance=d;exposure=.62}
    const prior=z.focus
    // The pane still blocks a strike. A continuous look through it
    // needn't restart recognition every time the person takes a step.
    const atPane=z.paneSight!=null&&subject===g&&g.time>=z.paneSight&&g.time-z.paneSight<.36&&
      z.memory&&Math.abs(z.memoryY-g.y)<1.05&&dist2(z.memory,g.p)<2.7**2
    if(z.paneSight!=null)z.paneSight=undefined
    if(prior&&!subject)prior.interrupted=true
    const known=subject&&(subject===g?z.see||atPane:others.get(z)===subject)
    const identified=subject&&recognises(g,z,subject,distance,exposure,known)
    const shared=this.hearing
    const cue=heard||hearClue(g,z,ground,shared||this.sounds.events,!shared&&this.sounds.step,aggression,!!identified)
    // Only a visible survivor in immediate danger can override a lure.
    // A hidden player closer to the listener than the guest has no say.
    const follows=identified&&(!cue?.decoy||distance<=3.6)
    if(g.coopWorld?.visitor){
      if(follows&&subject===g.coopWorld.visitor)g.coopWorld.pursued.add(z)
      else g.coopWorld.pursued.delete(z)
    }
    if(follows&&!glass){
      this.observe(z,subject,distance,ground)
      return
    }
    if(!identified&&(z.see||others.has(z)))z.doorClue=lostAtDoor(g,z,ground,this.flow)
    others.delete(z)
    z.see=!!identified&&subject===g&&!glass;z.reroute=false
    if(follows){
      remember(z,subject.p,subject.y,3.8)
      z.paneSight=g.time
      return
    }
    if(cue?.decoy)z.focus=undefined
    if(z.focus&&!cue&&(z.alert<=0||z.search)){
      if(subject){
        if(!prior)notice(z,z.focus.p,z.search?'redirect':'sight')
        else if(z.notice)z.notice.bearing=heading(sub(z.focus.p,z.p))
      }else if(z.alert<=0&&prior.amount>=.37&&g.time-prior.at<.44){
        // Enough evidence to check the spot, never to call neighbours.
        remember(z,prior.p,prior.y,3.7)
        z.focus=undefined
      }
    }
    const street=canSweep(g,z,ground)
    if(!street)z.seenVelocity=z.peek=undefined
    if(cue)this.investigate(z,cue,d,ground)
    else{
      if(z.memory&&(z.alert>0||z.force)&&!z.flight&&!z.doorClue&&!activeSound(z,g.time)){
        if(street)searchStreet(g.space,z,ground,g.time,this.shared?.bins||this.bins,key)
        else searchNearby(g,z,ground)
      }
      z.decoy=false
    }
  }
  stationRoute(z,ground,p,y){
    // Share stair floods by the heard location and deck. Never retarget a
    // field in use by another group, even when both are at the same x,z.
    const list=this.stationFields??=[]
    let field=list.find(f=>Math.abs(f.queue[0].y-y)<1.3&&dist2(f.origin,p)<3.6**2)
    if(!field){
      if(list.length===3){
        const oldest=list.reduce((a,b)=>a.used<b.used?a:b)
        if(this.g.time-oldest.used<.45)return
        list.splice(list.indexOf(oldest),1)
      }
      field=new UndergroundFlow()
      list.push(field)
    }
    if(field.tick!==this.tick){
      field.tick=this.tick;field.used=this.g.time
      if(this.floodTick!==this.tick){this.floodTick=this.tick;this.floodBudget=stationRouteBudget}
      const allowance=Math.min(this.floodBudget,Math.floor(stationRouteBudget/list.length))
      field.update(this.g,p,y,allowance)
      this.floodBudget-=allowance
    }
    return field.toward(z.p,ground)
  }
  warn(z){
    // Only a first-hand sighting can trigger a call. Even in an open
    // street, a listener must turn and look for the cause itself.
    const g=this.g
    const reach=z.group?11:7.7,steps=Math.ceil(reach/CELL)
    const caller={p:z.p,y:z.floorY??g.space.height(z.p)}
    const bins=this.shared?.bins||this.bins
    let answered=false
    for(let x=z.i-steps;x<=z.i+steps;x++)for(let y=z.j-steps;y<=z.j+steps;y++){
      const nearby=bins[key(x,y)]
      if(!nearby)continue
      for(const other of nearby){
        if(other===z||!!other.metro!==!!z.metro||other.i!==x||other.j!==y||other.alert>0||other.force||dist2(other.p,z.p)>reach**2)continue
        if(other.hp<=0||!hearsCall(g,other,caller,reach))continue
        notice(other,z.p,'call')
        remember(other,caller.p,caller.y,3.4)
        answered=true
      }
    }
    return answered
  }
  // Local melee supplies its sampled contact. Relayed blows and vehicle
  // impacts keep the boolean flag, without sending actor or pose data.
  hurt(z,power,force=1,helper=null,melee=false,blast=false,shot=null){
    const g=this.g
    if(z.hp<=0||g.seatId&&Object.hasOwn(g.killed,z.id))return
    if(g.serverReplica){
      // Evaluate injury on a scratch actor. Prediction may start the visual
      // fall, but never changes hit points, lost limbs, loot or progression.
      const hit=applyInjury(g,Object.create(z),power,shot,blast)
      rememberImpact(g,z,{power:hit.power,lost:0},shot,shot?.from||g.p,blast,melee)
      if(!melee&&!blast)g.sound('hit',z.p,1,z.floorY)
      return
    }
    if(g.coopWorld?.hit(z,power,!!melee))return
    interruptEntry(z)
    const hit=applyInjury(g,z,power,shot,blast)
    z.hp-=hit.power;z.stagger=.36*force;z.alert=10;z.wait=.57;z.attack=0;z.press=null
    rememberInjury(g,z)
    const split=g.coopWorld?.reportCondition?.(z,helper)
    const from=shot?.from||helper?.p||g.p
    z.push=unit(sub(z.p,from))
    z.reaction=null
    if(z.hp>0&&g.mode==='survival'&&!z.force&&!z.ragdoll&&!blast&&!others.has(z)&&
       (melee?.point||shot?.contact||helper&&!helper.raider&&dist2(from,z.p)<2**2))feelImpact(g,z)
    rememberImpact(g,z,hit,shot,from,blast,melee)
    if(!melee&&!blast)g.sound('hit',z.p,1,z.floorY)
    if(z.hp<=0){
      if(!g.driving&&!blast)g.sound('bodyFall',z.p,1,z.floorY,z)
      z.deadTime=g.time;g.killed[z.id]=g.clock
      if(z.metro&&g.mode==='survival')this.clearPlatform(z)
      // The seat may leave before the fall completes. Keep the world drop
      // and terminal identity in the same authoritative checkpoint.
      if(g.seatId||split)dropBelongings(g,z)
      if(helper?.raider)return
      if(helper){
        g.stats.assists=(g.stats.assists||0)+1
        g.message(helper.name+' downed an infected',1.37)
      }else{
        g.stats.kills++
        if(g.driving)g.train('drive',.5)
        else if(melee)g.train('fight',2)
        if(!blast&&!shot?.mounted)g.message('Infected down',1.37)
      }
      const role=outfits[z.outfit]
      if(role?.rare){
        const text='Rare find  ·  '+role.role+'  ·  '+role.rare.name
        g.message(text,6)
        g.log(text)
      }
    }
  }
  // Resolve a crosshair event against game actors. Both the camera and
  // survivor need a clear view, even at a doorway with the shoulder offset.
  shoot(request){
    const g=this.g,id=g.equip.gun,style=guns[id]
    if(g.shots?.history&&!request)return
    const started=g.shots?.pending&&performance.now()
    const projectile=id==='fw190'||style?.family==='launcher'&&id!=='fw188'
    if(!style||projectile&&g.effects.full||!spendField(g))return
    g.yaw=g.camYaw
    const height=muzzleHeight(id,g.y,g.crouch,g.focus)
    const source=request?.aim||fieldRay(g,height)
    const {aim,fx}=startShot(g,source)
    if(g.shots)fx.serial=request?.serial??++g.shots.serial
    const [ax,ay,az]=aim.axis
    const control=handling[id]
    const scoped=g.firstPerson&&!control.fan&&gunSight(g).magnification>1
    const origin=aim.p
    // Distances along the rendered ray start at the camera. Count range
    // and the outer fan from the survivor's plane, even on a short boom.
    const boom=(g.p[0]-origin[0])*ax+(height-aim.y)*ay+(g.p[1]-origin[1])*az
    const horizon=(control.range||46)+boom
    const rear=-.15*Math.hypot(ax,az)
    let depth=horizon
    const at=d=>[origin[0]+ax*d,origin[1]+az*d]
    const world=g.space
    const history=projectile?null:request?.history,cover=history?.cover
    // A ray can pass well above the walking-height tolerance inside a
    // station. Sample the full clearance before testing the ground above.
    const groundAt=(p,y)=>world.metroSectors?.size?
      metroVolume(world.get(p),p,y)?.y??world.height(p):world.height(p)
    depth*=world.project(origin,aim.y,at(depth),aim.y+ay*depth,.026,true,cover)
    fx.surface=depth<horizon?'wall':'air'
    // Refine the ground crossing so dust doesn't sit half a stride below
    // the surface. Only a confirmed crossing pays for the extra samples.
    for(let d=.48;d<depth+.48;d+=.48){
      let end=Math.min(depth,d)
      if(groundAt(at(end),aim.y+end*ay)<=aim.y+end*ay)continue
      let start=d-.48
      for(let k=0;k<6;k++){
        const m=(start+end)*.5
        if(groundAt(at(m),aim.y+m*ay)>aim.y+m*ay)end=m
        else start=m
      }
      depth=start
      fx.surface=world.water(at(depth),aim.y+depth*ay)?'water':'ground'
      break
    }
    // Extend the candidate search for a magnified sight. Only an actual
    // candidate incurs a longer world ray. Empty lanes retain the short
    // terrain sweep and no shot asks the streamer for more ground.
    const self={p:g.p,y:height}
    const canReach=(from,to,vehicle)=>{
      const span=dist(from.p,to.p)
      if(scoped&&!world.get(to.p))return false
      const fraction=vehicle?world.cast(from.p,from.y,to.p,to.y,.031,vehicle.id,false,true,null,cover):
        world.project(from.p,from.y,to.p,to.y,.031,true,cover)
      if((1-fraction)*span>.025)return false
      for(let m=.5;m<span-.12;m+=.5){
        const q=lerp(from.p,to.p,m/span)
        const y=from.y+(to.y-from.y)*m/span
        if(!world.get(q)||groundAt(q,y)>y+.02)return false
      }
      return true
    }
    const hits=[]
    const open=!control.range&&depth===horizon
    const reach=scoped&&open?lastVisible+boom:depth
    animalsInView(g,aim,self,open?229+boom:depth,canReach,hits)
    humansInView(g,aim,reach,scoped?lastVisible+boom:horizon,hits,history)
    infectedInView(g,aim,control,reach,hits,scoped,history,boom)
    hits.sort((a,b)=>a.score-b.score)
    const clear=hit=>{
      // The chase camera can see an actor between itself and the player.
      // A contact behind the player's hands is never a forward shot.
      const p=hit.contact.p
      if(control.range&&dist2(g.p,p)+(height-hit.contact.y)**2>control.range**2)return false
      if((p[0]-g.p[0])*ax+(p[1]-g.p[1])*az<rear)return false
      if(hit.driver)return throughCabin(hit.vehicle,self,hit.contact)&&canReach(self,hit.contact,hit.vehicle)&&
        canReach(aim,hit.contact,hit.vehicle)
      return hit.animal||canReach(self,hit.contact)&&canReach(aim,hit.contact)
    }
    if(projectile){
      // The moving object still owns impact and splash resolution. Aim it
      // at the first visible body to remove the shoulder-camera parallax.
      const target=hits.find(clear)
      fx.point=target?.contact||{p:at(depth),y:aim.y+ay*depth}
      fx.surface='projectile'
      g.effects.launch(g,fx.point,height,id,target?.z?.id)
      if(fx.serial)g.effects.flying.at(-1).shot=fx.serial
    }else{
      for(const hit of hits){
        if(fx.count>=control.limit)break
        if(!clear(hit))continue
        const {z,animal,contact,part,outer}=hit
        fx.point??=contact
        fx.count++
        breakCrossed(g,self,contact,.031,cover)
        if(hit.person||hit.driver)hitHuman(g,hit,id,fx)
        else if(animal){
          g.wildlife.strike(g,animal,style.power)
          if(animal.down)fx.down++
        }else{
          const body=history?.get(z)||z
          const power=shotPower(id,dist(g.p,body.p),part,outer)
          if(!fx.capsules&&(g.shots?.inspect||request?.inspect)){
            fx.capsules=contactProfile(body,aim,body.floorY??world.height(body.p),this.contacts.palette)
          }
          this.hurt(z,power,style.weight,null,false,false,{id,contact,part,serial:fx.serial})
          if(fx.serial)(fx.targets??=[]).push([z.id,Math.max(0,Math.round(z.hp))])
          if(id==='fw189')g.effects.stun(g,z,2.26)
          if(z.hp<=0||g.serverReplica&&z.predictedReaction?.down)fx.down++
        }
      }
      if(fx.count){fx.hit=true;fx.surface='actor'}
    }
    if(!fx.point){
      const to=at(depth),y=aim.y+ay*depth
      const fraction=world.project(g.p,height,to,y,.031,true,cover)
      fx.point={p:lerp(g.p,to,fraction),y:mix(height,y,fraction)}
      if(fraction<1)fx.surface='wall'
      breakCrossed(g,self,fx.point,.031,cover)
    }
    if(id==='fw188'&&fx.surface==='ground')g.effects.scorch(g,fx.point)
    if(fx.surface!=='projectile')incoming(g,self,fx.point)
    g.shotFX=fx
    if(g.shots?.pending)fx.audioAt=performance.now()
    g.sound(id);this.report(g.p,control.noise,1.18,{height})
    shotImpact(g,fx)
    if(g.shots?.pending)sendShot(g,fx,source,started)
  }
  strike(){this.g.melee.start(this.g)}
  impact(){this.g.melee.impact(this.g)}
  update(dt){
    const g=this.g
    if(this.shared&&!g.otherSimulation){
      this.shared=this.owned=this.observed=undefined
      this.climbs=new Climbers()
      this.windowQueue=new Set()
    }
    if(g.shots?.queue?.length)processShots(g)
    if(!this.shared)this.sounds.sample(g)
    this.tick++
    if(g.attack>0)this.impact()
    const occupiedRoad=!g.serverReplica&&(g.driving||g.rolling?.size)&&g.raids?.actors.size
    if(occupiedRoad){
      this.contacts.begin(g,dt)
      vehicleImpacts(g,this.contacts,dt)
    }
    if(g.coopWorld?.following)return
    const underground=!!g.space.metro?.(g.p,g.y)
    const watch=nightWatch(g),night=!!watch?.night,aggression=night?NIGHT_AGGRESSION:1
    const prefix=nightPrefix(watch)
    if(prefix!==this.night){
      this.night=prefix
      for(const z of g.enemies)if(retiring(z,prefix))z.wander=0
      this.cooldown=0
    }
    if(underground!==this.underground){
      this.underground=underground
      if(!underground)this.stationFields=null
      this.cooldown=0
    }
    this.attackWait=Math.max(0,this.attackWait-dt)
    this.cooldown-=dt
    if(this.cooldown<=0||g.driving&&this.lastCheck&&dist2(this.lastCheck,g.p)>10**2){
      this.cooldown=1.2;this.lastCheck=g.p.slice()
      this.prune()
      if(this.unplaced)this.recoverRound()
      this.releaseClears()
      this.seedArea()
    }
    const vehicle=g.driving||g.rolling?.size||(!g.trafficReplica&&g.traffic?.escape)
    if(!g.enemies.length||g.simulatedCount===0&&g.otherSimulation&&!vehicle){
      this.tangle=this.alerted=this.pressure=0;this.nearest=Infinity
      this.count=this.unplaced?.length||0
      this.closest=null
      if(this.shared)Object.assign(this,this.observed)
      return
    }
    let flowPending=!!this.shared
    if(!underground){
      if(flowPending)this.flow.prepare(g)
      else this.flow.update(g)
    }
    if(!occupiedRoad)this.contacts.begin(g,dt)
    if(!this.shared)this.organize()
    else if(vehicle){
      // An occupied or coasting car can cross another survivor's actors.
      // Only a fresh collision hands the victim to the ragdoll simulator.
      for(const z of g.enemies)if(z.targetSeat!==g.seatId&&!z.ragdoll&&this.contacts.update(this,z,dt))swept.set(z,g.time)
    }
    const companion=activeCompanion(g)
    const shared=this.hearing,sounds=shared||this.sounds.events,step=!shared&&this.sounds.step
    const survivor=g.driving||exposedSurvivor(g)&&onFoot
    const visitor=g.coopWorld?.visitor
    const building=g.room?.stairs||g.room?.pockets?g.space.room(g.p):null
    const currentWaypoint=building?streetGoal(g):null
    const crowd={stiffness:0,contacts:[],count:0,reach:0,gap:0}
    const response=decay(0,1,9,dt)
    let count=this.unplaced?.length||0,near=Infinity,closest,alerted=0,pressureCount=0,contact=0
    const tickDt=dt
    for(const z of this.shared?this.owned:g.enemies){
      if(!this.shared&&g.otherSimulation?.has(z))continue
      if(!this.shared&&g.seatId)assignTarget(z,g.seatId)
      // Keep an unseen floor's occupants intact. A streamed station is
      // often directly under a busy junction with its own surface crowd.
      if(z.hp>0&&!!z.metro!==underground&&!z.ragdoll){
        if(g.mode==='horde')count++
        z.see=false;z.attack=0;z.speed=0
        continue
      }
      const dt=this.shared?distantStep(g,z,tickDt):tickDt
      if(!dt)continue
      if(z.runMetres&&z.speed<4.5)
        z.runMetres=Math.max(0,z.runMetres-dt*(9-2*z.speed))||undefined
      const tumbling=this.shared&&swept.get(z)===g.time||this.contacts.update(this,z,dt)
      if((z.focus||z.notice)&&(tumbling||z.ingress||z.vault||z.support||z.descent||z.hp<=0))z.focus=z.notice=undefined
      if(z.ingress&&enterWindow(g,z,dt)){
        count++;alerted++
        const distance=dist(z.p,g.p)
        if(distance<5)pressureCount++
        if(distance<near){near=distance;closest=z}
        continue
      }
      if(z.vault||z.support||z.descent){
        if(tumbling)clearClimb(z)
        else if(this.climbs.step(g,z,dt)){
          if(z.hp>0){count++;alerted++}
          continue
        }
      }
      if(z.hp<=0){
        if(z.reaction){
          const r=z.reaction
          if(g.time<r.at+r.pause)continue
          const delta=recoilDistance(r,g.time,dt)*.49
          if(delta>0){
            const next=g.space.move(z.p,z.push.map(x=>x*delta),z.floorY??g.space.height(z.p),.291,1.31)
            if(z.metro){
              const floor=g.space.metro(next,z.floorY)
              if(floor){z.p=next;z.floorY=floor.y}
            }else if(!g.space.water(next))z.p=next
          }
          if(g.time>r.at+r.pause+r.length)z.reaction=null
        }
        if(!tumbling)z.fall=clamp(z.fall+dt*.78)
        z.speed=0
        if(z.fall===1)dropBelongings(g,z)
        continue
      }
      count++
      if(tumbling)continue
      let route=clueRoute(g,z)
      const toward=route?route.building:building
      const base=!z.metro&&!z.support&&(toward||z.floorY!==undefined)?visitBuilding(g,z,toward):null
      const elevated=g.support||z.support||g.vault
      const ground=z.floorY??g.space.height(z.p)
      const dz=z.metro||base||building||elevated||g.pilot?g.y-ground:0
      const distance=Math.sqrt(dist2(z.p,g.p)+dz*dz)
      const low=crawling(z),close=disarmed(z)||low
      const contactRange=close?1.056:1.247
      const heightLimit=low?.52:1.04
      if(distance<5)pressureCount++
      if(distance<1.05&&z.see&&z.stagger<=0)contact+=1
      if(distance<near){near=distance;closest=z}
      // A wave starts with one rally point, even outside sight range.
      // Losing the player behind cover must not move that point with them.
      if(z.force&&!z.rally){z.rally=g.p.slice();z.rallyY=g.y}
      // Reaction, hearing, pursuit memory and attack recovery respond to
      // night. Contact, impact damage and the dodge window stay physical.
      const pressureDt=dt*aggression,alertDt=dt/aggression
      z.sight-=pressureDt
      // A rush into reach needs a new eye ray before following the live
      // position. Otherwise steer to the last sample until the next one.
      const last=z.memory||z.rally
      const look=z.sight<=0||z.see&&!z.decoy&&(!last||distance<1.67&&dist2(last,g.p)>.16**2)
      const heard=!look&&(sounds.length||step)&&dueToListen(g,z,sounds,step,aggression,ground)&&
        hearClue(g,z,ground,sounds,step,aggression,false)
      // A fresh report after the target ducked behind cover should reach
      // us, even when the previous eye check still said "visible".
      if(look||heard&&(z.see||others.has(z))){
        z.sight=distance<9?.106:distance<32?.26:.69
        this.sense(z,distance,g,ground,aggression,heard)
        // Once a wave has swept an upper storey, backtrack through its
        // entrance. The survivor could be hiding on either side of it.
        if(z.force&&!z.see&&!z.decoy&&!z.flight&&base?.stairs&&base.door&&z.alert<9&&
           z.memoryY>base.y+.4&&Math.abs(z.floorY-z.memoryY)<.32){
          const exit=g.space.nearby(base.door,'doors',.15).find(d=>d.id===base.id)
          if(exit)remember(z,add(exit.p,exit.out,1.4),base.y,6)
        }
        // Once sight breaks, time the next search decision against
        // the clue. Moving a hidden survivor across the nine-metre
        // eye-check boundary must not speed up or slow down the search.
        if(!z.force&&!z.see&&z.alert>0&&!others.has(z)&&z.sight>.09){
          z.sight=z.memory&&dist2(z.p,z.memory)<9**2?.106:.21
        }
        if(!z.metro){
          // Sight through glass needs the same facing and lighting as
          // sight in the street. A remembered window can still be tried
          // after the survivor leaves, without refreshing the alert.
          route=clueRoute(g,z)
          const room=route?route.room:g.room
          const gap=route?.room?dist(z.p,route.p):distance
          if(!low)windowSense(g,z,gap,room,false)
          if(seekWindow(g,z,gap,room)&&z.force&&!z.decoy)z.alert=Math.max(3.8,z.alert)
        }
      }else if(heard){
        this.investigate(z,heard,distance,ground)
        route=clueRoute(g,z)
      }
      if(z.alert>0&&z.alert<=alertDt&&!z.force&&!z.flight){
        z.search=z.searchUntil=z.peek=z.memory=z.memoryY=z.seenVelocity=z.notice=undefined
        z.observedAt=z.strideClue=z.doorClue=z.paneSight=undefined
        z.see=z.decoy=false
        others.delete(z)
        z.wander=0
      }
      z.alert=Math.max(0,z.alert-alertDt)
      z.wait-=pressureDt;z.wander-=dt
      if(z.reaction){
        const r=z.reaction
        if(g.time<r.at+r.pause)continue
        z.stagger=Math.max(0,r.at+r.pause+r.length-g.time)
        if(!z.stagger)z.reaction=null
      }else z.stagger=Math.max(0,z.stagger-dt)
      const chase=z.alert>0||z.force||!!z.flight
      if(chase)alerted++
      if(z.focus){
        if(g.time-z.focus.at>.85||g.time<z.focus.at)z.focus=undefined
        else if(!chase&&!z.stagger&&!z.attack){
          if(z.notice)orient(z,z.notice.bearing,0,dt)
          z.speed=0
          continue
        }
      }
      // Quiet residents idle by the furniture they used in life. Outside
      // noise or a sighting wakes them, an open door alone does not.
      if((z.resident||z.dormant)&&!chase&&!z.stagger&&!z.attack){
        z.speed=0
        continue
      }
      const pursuit=pursuitLimit(z,night)
      const tracking=chase&&z.see&&!z.decoy
      const pursuing=tracking||chase&&!z.decoy&&others.has(z)
      if(z.notice&&(!chase||z.force||z.flight||z.attack>0||z.stagger>0||z.missing||tracking&&distance<2.6))z.notice=undefined
      const leaving=!chase&&retiring(z,prefix)
      // A distant bystander does not walk. Defer picking a route until
      // the surrounding streets have actually streamed in.
      const street=!z.metro&&z.floorY==null
      if(!chase&&z.wander<=0&&(leaving||!street||distance<74)){
        const r=random(hash(z.id,Math.floor(g.time)))
        z.wander=r(4,9)
        z.memory=leaving?add(z.p,unit(sub(z.p,g.p)),26):
          street?wanderStreet(g.space,z,ground,r):add(z.home,dir(r()*TAU),r(2,z.radius||9))
      }
      if(z.doorClue&&(g.space.open.has(z.doorClue.id)||g.space.blocked.has(z.doorClue.id)))z.doorClue=undefined
      const aim=z.search||z.memory||z.rally||z.home
      const aimY=z.memoryY??z.rallyY??ground
      const live=aim[0]===g.p[0]&&aim[1]===g.p[1]&&Math.abs(aimY-g.y)<.36
      let bypass,routeField,u=unit(sub(aim,z.p)),speed=0,approach=Infinity
      const listening=z.notice&&z.notice.age<z.notice.duration
      const room=route?route.room:g.room
      const entry=chase&&!listening&&!z.metro&&approachWindow(g,z,room)
      if(z.ingress){z.notice=undefined;continue}
      if(!chase){
        if(leaving&&dist2(z.p,aim)>1)speed=1.08
        else if(z.wander>1.8&&distance<72){
          const gap=dist2(z.p,aim)
          // Take a shorter first and final step. Pace belongs to the
          // individual and survives a save. A fresh cue bypasses this.
          if(gap>1)speed=street?Math.min(
            (.31+.052*z.pace)*aggression,z.speed+.21*aggression,
            .09+(z.wander-1.8)*2.7,.11+(gap-1)*2.8
          ):.47*aggression
        }
      }else if(!listening){
        const destination=route?route.building:building
        const waypoint=route?route.waypoint:currentWaypoint
        const indoor=entry||(base?floorDestination(g,z,base,destination,aim,aimY):null)
        const distance2=dist2(z.p,aim)
        // A wreck can hide the rider's feet on the last approach. A
        // ground route then points around the car and never reaches the
        // lip where a climb can begin. Use the recorded location only.
        const roof=!base&&!z.metro&&!z.support&&!z.search&&distance2<5**2&&
          aimY>ground+.3&&roofAtClue(g.space,aim,aimY)
        // Use the open entrance directly when a higher floor is hiding
        // the survivor. The outdoor grid rounds door jambs to whole metres.
        // Keep the sight probe inside the .291 m movement capsule so that
        // brushing a door jamb never starts a cast inside the wall.
        if(z.doorClue&&!entry&&!z.flight)u=unit(sub(z.doorClue.p,z.p))
        else if(indoor)u=unit(sub(indoor,z.p))
        else if(z.metro&&!z.search&&(!tracking||z.stuck>.32||Math.abs(dz)>1)){
          const toward=this.stationRoute(z,ground,aim,aimY)
          if(toward)u=toward
        }
        else if(!base&&waypoint&&!z.search&&dist2(z.p,waypoint)<18**2&&!z.decoy&&
          !this.flow.crossesWater(z.p,waypoint)&&
          g.space.cast(z.p,g.space.height(z.p)+.88,waypoint,destination.y+.88,.28)>.994)u=unit(sub(waypoint,z.p))
        // A clear last stretch to a sound needs neither the metre grid
        // nor a prediction of a moving target.
        else if(!pursuing&&!base&&!waypoint&&!z.force&&!z.metro&&!z.search&&!z.support&&!z.flight&&!close&&
          z.stuck<.18&&Math.abs(ground-aimY)<.66&&distance2<11**2&&!this.flow.crossesWater(z.p,aim)&&
          g.space.cast(z.p,ground+.61,aim,aimY+.61,.288)>.999){
          u=steerPursuit(g,z,u,Math.sqrt(distance2),ground,this.shared?.bins||this.bins,key,true)
        }
        else if(!roof&&!z.metro&&!z.support&&!z.search&&(!tracking||z.reroute||z.stuck>.32)){
          if(flowPending&&live){this.flow.update(g);flowPending=false}
          const cost=live?this.flow.cost:this.flow.trail(g,waypoint||aim)
          const steer=cost&&this.flow.toward(z.p,g,z.floorY===undefined?ground:undefined,cost,waypoint||aim)
          routeField=cost
          if(steer)u=steer
        }
        else if(tracking&&!close&&!elevated&&!base&&!z.flight&&Math.abs(dz)<1){
          const gap=live?distance:Math.sqrt(distance2)
          u=steerPursuit(g,z,u,gap,ground,this.shared?.bins||this.bins,key,false,dt)
        }
        if(g.mode==='horde'&&z.force&&!roof&&!base&&!entry&&!z.search&&!z.support&&!z.flight&&!z.metro&&!z.attack&&!z.stagger&&distance2>3**2){
          bypass=hordeDetour(g,z,aim,ground,this.flow,routeField||(live&&this.flow.cost))
          if(bypass){u=unit(sub(bypass,z.p));approach=dist(bypass,z.p)}
        }
        if(this.flow.hasWater&&z.stuck>.11&&!base&&!z.metro&&!z.support&&!entry)u=alongBank(g.space,z.p,u,ground)
        // Search a smaller area at a walk. Only direct pursuit calls for
        // the full sprint, including the swift night runners.
        const range2=pursuing||Math.abs(ground-aimY)>.66?Infinity:distance2
        if(range2>(z.decoy?.9:.21)){
          speed=z.search?Math.min(1.45,pursuit):pursuing||z.force&&!z.decoy?pursuit:Math.min(pursuit,z.pace*(g.dark?1.14:1))
          // Carry a few steps into a blind turn, then ease down to the
          // investigation pace. Only the last observation drives this.
          if(!pursuing&&!z.search&&z.observedAt!=null&&g.time>=z.observedAt){
            speed+=Math.max(0,pursuit-speed)*clamp((z.observedAt+1.08-g.time)/.78)
          }
        }
        if(entry)speed=Math.min(pursuit,dist(z.p,entry)*3.8)
        if(z.flight&&z.flight.i>=3&&z.flight.i<=6)speed=Math.min(3.06,speed)
        if(tracking&&distance2<1.7**2){
          const gap=live?distance:Math.sqrt(distance2+(ground-aimY)**2)
          approach=gap-(close?.817:1.01)
        }else if(range2<2.5&&!entry)approach=Math.sqrt(range2)-(z.decoy?.94:.45)
      }
      // Farther away, reuse the staggered sight check. Always test the
      // exact contact line again in reach of the visitor or companion.
      const ally=visitor&&g.coopWorld.pursued.has(z)?visitor:companion?.health>0?companion:null
      const victim=g.raids?.actors.size&&!z.metro&&nearbyRaider(g,others.get(z))
      const friend=victim&&(!ally||dist2(z.p,victim.p)<dist2(z.p,ally.p))?victim:ally
      const friendTarget=friend&&(friend===visitor?g.coopWorld.pursued:friend)
      const range=friend?dist2(z.p,friend.p):Infinity
      const other=friend&&range<1.67**2&&openReach(g,z,z.p,ground,friend)
      const nearer=other&&(z.attack>recoverAt?z.onFriend:distance*distance>range||!tracking&&!g.driving)
      if(nearer){
        u=unit(sub(friend.p,z.p))
        approach=Math.sqrt(range)-(close?.865:1.08)
        if(friend===victim)speed=pursuit
      }
      const closing=!z.attack&&!entry&&approach<.75&&
        (nearer?others.get(z)===friend:tracking&&!g.driving)&&closingStride(z,u,pursuit)
      if(closing)approach=runningReach(z,approach,g.time,closing)
      if(z.attack>0){
        const swing=z.attack
        const target=z.onFriend?friendTarget:survivor
        // Older saves carry only onFriend. There is no sound way to
        // identify a particular friend after resuming such a swing.
        const same=target&&(swings.get(z)??(!z.onFriend&&survivor))===target
        z.attack=same?Math.max(0,z.attack-dt*swipeRate):0
        if(same)speed*=z.attack>plantAt?.16:z.attack>recoverAt?0:.14
        const touch=same&&swing>1-reachContact&&z.attack<=1-reachContact
        if(touch&&z.onFriend){
          const across=friend===companion?visitor:friend===visitor?companion:null
          if(other&&swipeReaches(z,ground,friend,close?1.055:1.285)&&!crewInWay(g,z,ground,friend,across)){
            if(friend===visitor)g.coopWorld.bite(z.id)
            else if(friend===victim)g.raids.hurt(friend,close?12:21,{infected:true,from:z.p})
            else wound(g,friend)
          }
        }else if(touch&&g.health>0&&distance<(g.driving?1.68:contactRange)&&this.attackWait<=0&&
          (g.driving||swipeReaches(z,ground,g,contactRange))&&openReach(g,z,z.p,ground,g,g.driving)){
          this.attackWait=.421
          if(g.driving)g.damageCar(infectedWear(g.vehicles[g.driving]),'carBite',z.p)
          else g.bite(z)
        }
      }else if(z.wait<=0&&z.stagger<=0){
        const own=survivor&&g.health>0&&chase&&distance<(close?1.18:1.46)&&Math.abs(g.y-ground)<heightLimit&&
          (z.see||g.driving)&&openReach(g,z,z.p,ground,g,g.driving)
        if(own||other&&range<(friend===victim?(close?1.02:1.23):1.46)**2){
          const onFriend=!own||!!nearer
          const target=onFriend?friendTarget:survivor
          const gap=onFriend?Math.sqrt(range):distance
          const reach=onFriend?(close?1.055:1.285):g.driving?null:contactRange
          if(canSwing(z,onFriend?friend.p:g.p,target,this.shared?.bins||this.bins,key,swings,gap,reach)){
            z.onFriend=onFriend
            z.swingSpeed=closing&&onFriend===!!nearer?swingStride(z,closing,gap,reach,pursuit):undefined
            swings.set(z,target)
            // Count actual wind-ups. A frame counter would change the
            // cadence at another refresh rate or after a checkpoint.
            z.wind=(z.wind|0)+1
            // Recover the momentum carried into a running swipe before
            // planting again. Standing strikes keep their old cadence.
            z.attack=1;z.wait=1.32+roll(hash(z.id),z.wind)*.92+(z.swingSpeed||0)*.075
            if(onFriend?friend===visitor:z.see)warnLunge(this,z,ground)
          }
        }
      }
      if(z.swingSpeed&&!z.attack)z.swingSpeed=undefined
      // A neighbour can jostle a resting actor just outside reach each
      // tick. Ease out the last step instead of restarting a full sprint.
      if(approach<.65)speed=Math.min(speed,Math.max(0,approach)*12)
      const brace=!z.metro&&!entry&&!other&&!close&&!listening&&leanOnWall(g,z,chase,dt,room)
      if(brace?.hold){
        u=[-brace.out[0],-brace.out[1]]
        speed=0
      }else if(entry||other||close)z.press=null
      if(!bypass&&z.tryAt>g.time&&chase&&speed>0&&!brace&&!entry&&!other&&!z.flight&&!z.support&&!z.search&&!base){
        const around=roundBarrier(g.space,z,aim,ground,g.time,u)
        if(around){u=around;speed=Math.min(speed,3.12)}
      }
      if(z.notice&&(z.attack>0||z.flight||brace||entry||other))z.notice=undefined
      // Hold an idle bearing. At home the direction vector is zero and
      // atan2(0,-0) would turn every quiet street towards due south.
      // A stair lane or a route around furniture can point across a
      // visible victim even after the last step stops. Keep the feet on
      // that route, but turn toward the sighting within striking range.
      // The normal turn cap and the contact-time arc still allow a dodge.
      const facingTarget=tracking&&!nearer&&!entry&&distance<1.46&&
        Math.abs(ground-aimY)<heightLimit&&(aim[0]!==z.p[0]||aim[1]!==z.p[1])
      const paused=!speed&&!brace&&!other&&!facingTarget&&(!(u[0]||u[1])||
        z.search&&canSweep(g,z,ground)&&dist2(z.p,z.search)<=.21)
      if(z.notice)speed=orient(z,paused?z.notice.bearing:heading(u),speed,dt)
      else if(!paused&&(chase||speed||other)){
        // Most pursuit steps adjust the bearing by just a few degrees.
        const target=brace?heading(brace.out)+Math.PI:facingTarget?Math.atan2(aim[0]-z.p[0],z.p[1]-aim[1]):heading(u)
        const angle=target-z.yaw
        const delta=Math.abs(angle)<Math.PI?angle:turn(z.yaw,target)
        const arc=swingTurn(z.attack,dt)
        z.yaw+=clamp(delta,-arc,arc)
        if(!chase&&!other)speed*=clamp((1.18-Math.abs(delta))/.76)
        else if(speed>0&&!entry&&!z.flight&&!z.support&&!brace)speed*=turnStride(delta)
      }
      // Carry an existing run straight through the contact key. No
      // steering after the plant, no speed gain, and a short brake
      // against physical contact even if the runner stops abruptly.
      if(z.swingSpeed&&z.attack>recoverAt&&!entry&&!z.support&&!z.flight&&!brace&&!z.stagger){
        const space=z.onFriend?Math.sqrt(range):distance
        u=facing(z.yaw)
        speed=z.swingSpeed*clamp((z.attack-recoverAt)/(1-reachContact-recoverAt))*clamp((space-.69)/.18)
      }
      if(z.stagger>0){
        speed=z.reaction?-recoilDistance(z.reaction,g.time,dt)/dt:-3.6*z.stagger
        u=z.push?[-z.push[0],-z.push[1]]:u
      }
      if(distance>78&&!chase&&!leaving){z.speed=0;continue}
      if(z.slowUntil>g.time)speed*=.18
      const factor=z.missing?mobility(z):1
      if(speed>0)speed*=factor
      const limit=dt*(speed<0?PURSUIT_SPEED:pursuit*factor)
      // Maintain the same room for shoulders through the landing fight.
      // Switching spacing at the final tread could shove the first row
      // against the furniture. Never constrain a scripted entry.
      const stairSpacing=z.flight||base?.stairs&&ground>base.y+.4&&(pursuing||z.force)&&
        Math.abs(ground-aimY)<.47&&dist2(z.p,aim)<3.35**2
      crowd.gap=stairSpacing?.46:.49
      crowd.reach=speed<0||brace||entry||z.support?0:crowd.gap+limit
      const side=this.separation(z,crowd)
      if(stairSpacing){
        const reduction=Math.min(.628,1.07/(Math.hypot(...side)||1))
        side[0]*=reduction;side[1]*=reduction
      }
      // The leading foot takes the weight through the reach. Keep the
      // hard shoulder constraint below, but don't let the soft buffer
      // slide a planted attacker a hand's length away from contact.
      if(z.attack>.31&&z.stagger<=0){
        const weight=1-.89*clamp((z.attack-.31)/.14)
        side[0]*=weight;side[1]*=weight
      }
      // When shoulders balance against the outside of a guard, shift
      // weight from one foot to the other. Leave the treads themselves
      // to the flight controller. Contact and speed caps still apply.
      if(base?.stairs?.kind==='straight'&&!z.flight&&speed>0&&Math.abs(ground-aimY)>.47&&z.speed<1.12&&crowd.stiffness>8){
        const sway=.63*(1-z.speed/1.12)*Math.sin(g.time*3.7+z.phase)
        side[0]-=u[1]*sway;side[1]+=u[0]*sway
      }
      // At a crowded bank a blocked runner can brace against a shove
      // into water while still shuffling along the dry edge towards a
      // bridge. Never relax the hard shoulder or water checks below.
      if(this.flow.hasWater&&!base&&!z.metro&&z.stuck>.28&&speed>0&&crowd.stiffness>8){
        const q=add(z.p,side,.145)
        if(g.space.water(q)){
          if(g.space.water([q[0],z.p[1]]))side[0]*=.12
          if(g.space.water([z.p[0],q[1]]))side[1]*=.12
        }
      }
      if(other){
        const repel=(.885-dist(z.p,friend.p))*8.85
        if(repel>0){const away=unit(sub(z.p,friend.p));side[0]+=repel*away[0];side[1]+=repel*away[1]}
      }
      const sharing=z.support&&z.support===g.support
      // Crowd spacing alone must not push the intended target out of a
      // short tool's reach between the start of a lunge and contact.
      const strike=g.melee?.active
      const personal=sharing?.678:close?.742:
        strike?.style&&strike.foe===z&&!strike.checked?Math.min(.91,strike.reach):.91
      if(distance<personal){
        const away=unit(sub(z.p,g.p))
        side[0]+=away[0]*(personal-distance)*9;side[1]+=away[1]*(personal-distance)*9
      }
      const pressure=Math.max(0,-(u[0]*side[0]+u[1]*side[1]))
      const drive=speed>0?speed*clamp(1-pressure*.31,.12,1):speed
      // On a straight run the queue can give a little under load, but a
      // full backwards step bounces between rows on successive ticks.
      // Keep lateral movement and the sidestep around a turning flight.
      if(stairSpacing&&base?.stairs?.kind==='straight'&&speed>0&&pressure>drive){
        const excess=.9*(pressure-drive)
        side[0]+=excess*u[0];side[1]+=excess*u[1]
      }
      // Let a quiet walker wait beside a neighbour instead of shoving
      // against them until the whole wandering interval expires.
      if(!chase&&!leaving&&street&&pressure>.04&&speed>0&&drive-pressure<.08)z.wander=Math.min(z.wander,1.8)
      // At low frame rates several compressed shoulders can reverse the
      // entire step on alternating ticks. Limit the pressure response by
      // the summed slope of the spacing force, leaving a free stride alone.
      const responseSlope=speed>0&&pressure>0&&pressure<.88/.31?1+.31*speed:1
      const stiffness=crowd.stiffness*(stairSpacing?.55:responseSlope)
      const strideDt=crowd.reach&&stiffness*dt>1.36?1.36/stiffness:dt
      const delta=[(u[0]*drive+side[0])*strideDt,(u[1]*drive+side[1])*strideDt]
      if(brace){
        const {out,p,hold}=brace
        const forward=dot(out,sub(p,z.p))*8.8,normal=dot(delta,out)
        const t=hold?.34:.83
        for(let k=0;k<2;k++){
          delta[k]=(delta[k]-normal*out[k])*t+out[k]*forward*dt
          if(hold)delta[k]+=((p[k]-z.p[k])*.87)*dt
        }
      }
      // Leave ordinary stair traffic alone. Only brace after repeated
      // blocked attempts while pinned between a neighbour and the rail.
      if(z.stuck>1.8&&z.flight?.i===2&&base?.stairs?.kind==='straight'&&crowd.count)
        slideRail(base.stairs,z.p,delta)
      // Keep a short step sideways available even when squeezed between
      // two bodies. Opposing repulsion forces alone can cancel exactly.
      for(let i=0;i<crowd.count;i+=3){
        const x=crowd.contacts[i],y=crowd.contacts[i+1]
        const gap=delta[0]*x+delta[1]*y+Math.max(0,crowd.contacts[i+2]-crowd.gap)
        if(gap<0){delta[0]-=gap*x;delta[1]-=gap*y}
      }
      // Resolve crowd steering inside the speed budget. Otherwise the
      // separation vector can launch the front row past a running player.
      const travel2=delta[0]*delta[0]+delta[1]*delta[1]
      if(travel2>limit*limit){
        const ratio=limit/Math.sqrt(travel2)
        delta[0]*=ratio;delta[1]*=ratio
      }
      // The occupied car has already been swept at its current transform.
      // Its coarse navigation proxy refreshes only every fifth tick.
      let p=z.support?deckMove(g.space,z,delta,z.floorY,.291,1.6,sharing&&z.stagger<=0?g.p:null):
        pursuitStep(g.space,z.p,delta,ground,limit,g.speed>.21?g.driving:null)
      if(!z.metro&&!entry&&!impaired(z)&&chase&&!base&&!z.flight&&!other&&!z.search&&speed>0&&!z.descent){
        const expected=delta[0]*delta[0]+delta[1]*delta[1]
        const actual=(p[0]-z.p[0])*delta[0]+(p[1]-z.p[1])*delta[1]
        if(!bypass&&actual<expected*.66){
          // Give distant wave members a chance to cross the first fence
          // on their route. They can use only one of the five probes.
          const distant=g.mode==='horde'&&z.force&&this.climbs.probes===0&&(this.count<10||(hash(z.id,this.tick)&7)===0)
          if((dist2(z.p,aim)<35**2||distant)&&this.climbs.try(g,z,u,aim,aimY,routeField))continue
        }
      }
      if(z.metro){
        const floor=g.space.metro(p,ground)
        if(floor&&Math.abs(floor.y-ground)<.73)z.floorY=floor.y
        else p=z.p
      }else if(this.flow.hasWater&&g.space.water(p)){
        const dry=[p[0],z.p[1]],along=[z.p[0],p[1]]
        p=[dry,along].find(q=>!g.space.water(q)&&!g.space.solid(q,g.space.height(q),.291))||z.p
      }
      // The last shoulder or a stair rail can redirect an otherwise
      // legal step into the first neighbour again. Keep a little room
      // to slide out of a crush, without letting a second body pass
      // through the first. A queue is not a wall to bash.
      let yielding=false
      if(crowd.count&&(z.flight||base?.stairs)){
        const dx=p[0]-z.p[0],dy=p[1]-z.p[1]
        for(let i=0;i<crowd.count;i+=3){
          const d=crowd.contacts[i+2]
          const x=d*crowd.contacts[i]+dx,y=d*crowd.contacts[i+1]+dy
          // Preserve the existing clearance if already compressed.
          // Even a tiny per-tick concession adds up over a long wait.
          if(x*x+y*y<Math.min(.43**2,d*d)-1e-7){
            p=z.p;yielding=true;break
          }
        }
      }
      // Agents pinned by their neighbours should shuffle rather than sprint in place.
      const metres=dist(p,z.p)
      const actual=Math.min(pursuit,Math.abs(speed)+.56,metres/dt)
      z.speed=mix(z.speed,actual,dt===tickDt?response:decay(0,1,9,dt))
      const travel=Math.min(metres,actual*dt)
      if(pursuit>z.pursuit&&actual>4.5)z.runMetres=Math.min(nightSprintDistance,(z.runMetres||0)+travel)
      advanceStride(z,travel,low)
      // A queue can cancel the drive before any wall contact. A blocked
      // step requires an attempted move, or neighbours can bash thin air.
      if(!yielding&&speed>1&&travel2>dt*dt*.18&&metres*metres<dt*dt*.18){
        z.stuck+=dt
        if(!z.metro&&z.stuck>.56&&z.wait<=0&&chase){g.bash(z);z.wait=1.02}
      }else z.stuck=Math.max(0,z.stuck-2*dt)
      z.p=p
      if(z.support)z.floorY=deckFloor(g.space,z)
    }
    this.tangle=decay(this.tangle,clamp((contact-1)*.22,0,.61),8,dt)
    this.count=count;this.nearest=near;this.alerted=alerted;this.pressure=pressureCount
    // Final pursuit and Breakout reuse the simulation's distance checks.
    // No new crowd search, stored target or line-of-sight change.
    this.closest=g.mode==='horde'&&!g.benchmark&&(count<=3||g.round.series?.breakout)?closest:null
    if(this.shared)Object.assign(this,this.observed)
  }
}
