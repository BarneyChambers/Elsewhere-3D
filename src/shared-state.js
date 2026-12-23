import {cancelLift} from './cycles/mount.js'
import {isBike,hasSidecar} from './cycles/catalogue.js'
import {dismount} from './cycles/access.js'
import {applyShared,restoreCheckpoint,validateCheckpoint} from './coop-save.js'
import {validateSurvivor,validateSurvivors} from './survivor-save.js'
import {gameFormat} from './game.js'
import {infectedSnapshot} from './horde.js'
import {reserveParcel} from './stock/parcels.js'
import {withInjury} from './population.js'
import {clearScar,rememberScar,mergeMask,scarRows} from './raid-state.js'
import {resetCar,parkLoose} from './car-impact.js'
import {restoreAircraft,parkBeforeTravel} from './aircraft.js'
import {BoatParty,shorePoint,shoreCompanion} from './boats/crew.js'
import {moor,restoreBoats} from './boats/records.js'
import {exitPoint} from './boarding.js'
import {passengerBoard} from './passenger.js'
import {coachPlan} from './coach/plan.js'
import {tileAt,add,dot,normal,sub} from './geo.js'
import {Space} from './space.js'
import {inPassage} from './pocket-doors.js'
import {inGarage} from './garage-space.js'
import {roadSpeed} from './chassis.js'
import {cancelField} from './field-state.js'
import {careHistory} from './livestock.js'
import {validStreetSnapshot} from '../Elsewhere/src/street-archive.js'

// One worker owns all actors. The original game mutates objects in place
// but replaces several arrays during pruning. Such fields must follow the
// room even after reassignment. Per-player packs never enter this list.
const stores=['cache','storedExpiry','storedFabrics']
const refs=[...stores,'exchangePapers','parcelOrders','killed','injuredInfected','metroClears','structures','drops','vehicles','caravans','wreckage','garages',
  'crashed','salvaged','doorDamage','harvest','taps','fridges','floorSupply','unlit','finishedShelves','brokenPanes']
const worldKeys=[...refs,'serial','issuedCamp','open','clock','weatherFlow','climateControl','planes','breaks',
  'shelter','livestock','boats','raids']
const allowed=new Set([...worldKeys,'version','seed','nonce','mode','roomLures'])
const legacy=new WeakMap()
const loaded=new WeakMap()
const savedActors=new WeakMap()
const crew=id=>id.startsWith('crew/')
const validStores=(s,accept)=>stores.every(key=>key==='storedFabrics'&&s[key]===undefined||
  s[key]&&typeof s[key]==='object'&&!Array.isArray(s[key])&&Object.keys(s[key]).every(accept))
const select=(obj,fn)=>Object.fromEntries(Object.entries(obj||{}).filter(([id])=>fn(id)))
const common=obj=>select(obj,id=>!crew(id))
export const validSeat=role=>typeof role==='string'&&/^(?:host|guest(?:[2-9]|[1-9]\d|1\d\d)?)$/.test(role)
const seatKey=(id,role)=>id.replace(/\/(host|guest\d*)$/,'')+'/'+role
const identity=({seed,nonce,mode})=>({seed,nonce,mode})
function check(ok){
  if(!ok)throw Error('Invalid dedicated world save.')
}
function unique(list){
  check(Array.isArray(list)&&new Set(list.map(v=>v.id)).size===list.length)
}
function verifyShared(game,s){
  check(s&&s.version===2&&game.seed===s.seed&&game.mode===s.mode&&game.nonce===s.nonce)
  check(Object.keys(s).every(key=>allowed.has(key)))
  check(Number.isSafeInteger(s.serial)&&s.serial>=0&&Number.isFinite(s.clock)&&s.clock>=0)
  if(s.roomLures!==undefined){
    check(Array.isArray(s.roomLures)&&s.roomLures.length<=200*8)
    const alarms=new Map()
    for(const row of s.roomLures){
      check(Array.isArray(row)&&row.length===6)
      const [seat,x,z,y,metro,left]=row
      check(validSeat(seat)&&Number.isFinite(x)&&Math.abs(x)<=2**39&&Number.isFinite(z)&&Math.abs(z)<=2**39&&
        Number.isFinite(y)&&y>=-12000&&y<=32000&&typeof metro==='boolean'&&Number.isFinite(left)&&left>0&&left<=8)
      const prior=alarms.get(seat)
      check(!prior||prior.count<8&&left>=prior.left)
      alarms.set(seat,{count:(prior?.count??0)+1,left})
    }
  }
  unique(s.structures);unique(s.drops)
  check(validStores(s,id=>!crew(id)))
  // A world may outlive both characters. Even when neither has a living
  // survivor to validate against, run the native inventory/transport checks.
  validateSurvivor({...s,format:gameFormat,town:'World',p:[0,0],yaw:0,camYaw:0,pitch:0,time:0,
    health:100,stats:{kills:0,searched:0,built:0,crafted:0,distance:0,driven:0},
    bag:{},equip:{},records:[],enemies:[]},game.seed)
}

function releasePosition(g,v,passenger=false,forced=true){
  if(isBike(v)){
    const spot=dismount(g,v,passenger)
    if(spot||!forced)return spot
  }
  const room=g.space.room(v.p),garage=inGarage(room,v.p)?room:null
  const floor=g.space.publicFloor(v.p,v.y)?.y
  const door=exitPoint(v),side=normal(v.u)
  // Reflect the native door across the centreline so both players can
  // leave in the same tick without landing on top of each other.
  const target=passenger?add(door,side,-2*dot(sub(door,v.p),side)):door
  const spot=g.space.safeSpot(target,.41,true,5,garage,floor)
  if(spot||!forced)return spot
  return g.space.safeSpot(target,.41,false,12,garage,floor)||g.passengerOrigin?.slice()||v.p.slice()
}
const stopped=v=>!v.airborne&&!v.rolling&&roadSpeed(v)<=.35&&Math.abs(v.spin||0)<.25
function followDriver(g,v){
  g.p=v.p.slice()
  g.y=v.y;g.yaw=v.yaw
  g.speed=roadSpeed(v)
  const lateral=v.lateral||0
  g.velocity=[v.u[0]*v.v-v.u[1]*lateral,v.u[1]*v.v+v.u[0]*lateral]
  g.room=g.prompt=null
}
function disembark(g,forced=false){
  const v=g.vehicles[g.passenger]
  if(v&&!forced&&(!stopped(v)||v.tumble&&!v.tumble.rest)){
    g.message('Wait for the car to stop')
    return
  }
  const spot=v?releasePosition(g,v,true,forced):g.passengerOrigin
  if(!spot&&!forced){g.message('No room beside the car');return}
  g.passenger=null
  delete g.passengerOrigin
  g.speed=g.vertical=0;g.velocity=[0,0]
  if(spot){g.p=spot;g.y=g.space.ground(spot,v?.y)}
  g.rideBoard=forced?null:passengerBoard(g,v,true)
  g.sound(hasSidecar(v)?'mountBike':'carClose')
  if(!g.dead)g.updateContext()
}
function park(v){
  resetCar(v)
  v.headlights=v.highBeam=false
  v.parked=v.modified=true
}
function parkPlane(v){
  parkBeforeTravel({pilot:v,planes:new Map()})
  v.crew=false
}
// Once a street traveller becomes a recoverable car, its persistent record
// wins over either survivor's older ambient snapshot. Reserve the ID even
// when a fresh survivor has no street snapshot of their own.
function streets(vehicles,roadLife){
  if(roadLife)check(validStreetSnapshot(roadLife))
  let serial=roadLife?.serial??0
  for(const id of Object.keys(vehicles))if(/^street\/[1-9]\d{0,9}$/.test(id))
    serial=Math.max(serial,Number(id.slice(7)))
  if(!roadLife&&!serial)return
  return {serial,attempt:roadLife?.attempt??0,agents:(roadLife?.agents||[]).filter(a=>!Object.hasOwn(vehicles,a.id)),
    ...roadLife?.getawayDue!=null&&{getawayDue:roadLife.getawayDue}}
}
function normalize(s){
  const snapshot=streets(s.vehicles,s.roadLife)
  if(snapshot)s.roadLife=snapshot
  if(s.driving&&s.vehicles[s.driving])park(s.vehicles[s.driving])
  if(s.pilot){
    const plane=s.planes?.find(v=>v.id===s.pilot)
    if(plane){parkPlane(plane);s.p=plane.p.slice()}
  }
  delete s.pilot
  if(s.helm){
    const boat=s.boats?.find(b=>b.id===s.helm)
    if(boat)moor(boat)
    delete s.helm
  }
  s.driving=null
  if(s.partner)s.partner.ride=s.partner.approach=s.partner.board=null
  s.enemies=s.enemies.filter(z=>z.hp<=0||!Object.hasOwn(s.killed,z.id))
  if(s.injuredInfected)s.enemies=s.enemies.map(z=>withInjury(s,z))
  if(s.stats.broadcast!==undefined)s.stats.broadcast=Math.min(s.stats.broadcast,Math.floor(s.clock/360))
  return s
}

// A legacy survivor can first join before or after another seat has already
// upgraded the room. Keep the established group's AI and the lower observed
// health in both the serialized merge and the live bind. Never reissue loot.
function migrateRaids(world,old,visitor){
  const current=world.raids,extra=old.raids
  if(!current&&!extra)return
  const live=current?.actors instanceof Map
  const groups=live?current.groups:new Map(current?.groups.map(group=>[group.id,group]))
  const injuries=live?current:{scars:new Map()}
  if(!live)for(const row of current?.scars||[])rememberScar(injuries,...row)
  const {scars}=injuries
  for(const row of extra?.scars||[])rememberScar(injuries,...row)
  for(const row of extra?.groups||[]){
    const group=live?visitor?.groups.get(row.id):row
    if(group&&!groups.has(row.id)&&groups.size<2048){
      groups.set(row.id,group)
      if(live)for(const a of group.members)current.actors.set(a.id,a)
    }
    if(row.id.startsWith('raid/'))for(const a of row.members)rememberScar(injuries,a.id,a.hp,a.missing)
  }
  for(const id of scars.keys())if(Object.hasOwn(world.killed,id))clearScar(injuries,id)
  for(const [id,group] of groups){
    group.members=group.members.filter(a=>{
      if(Object.hasOwn(world.killed,a.id)){
        if(live)current.actors.delete(a.id)
        return false
      }
      if(scars.has(a.id)){
        a.hp=Math.min(a.hp,scars.get(a.id))
        if(injuries.lost?.has(a.id))a.missing=mergeMask(a.missing,injuries.lost.get(a.id))
        clearScar(injuries,a.id)
      }
      return true
    })
    if(!group.members.length)groups.delete(id)
  }
  if(!live)world.raids=groups.size||scars.size?{groups:[...groups.values()],scars:scarRows(injuries)}:undefined
}

// Older rooms could have two independently numbered camp/1 structures or
// drop/1 piles. Allocate new IDs and move their cargo as one unit. Never
// repopulate a generated container already collected in the live world.
function migrate(world,old,visitor){
  world.serial=Math.max(world.serial,old.serial||0)
  world.storedFabrics??={}
  world.exchangePapers??={}
  old.storedFabrics??={}
  // Exploration also allocated vehicle IDs from personal serial numbers.
  // Preserve each custom build, along with its boot and any hitched trailer.
  for(const [key,v] of Object.entries(old.vehicles)){
    if(!world.vehicles[key]||!key.startsWith('explore/car/'))continue
    let id
    const build=key.includes('~')?key.slice(key.lastIndexOf('~')):''
    do{id='explore/car/'+ ++world.serial+build}while(world.vehicles[id]||old.vehicles[id])
    delete old.vehicles[key]
    old.vehicles[id]=v
    v.id=id
    if(v.tow&&old.caravans[v.tow])old.caravans[v.tow].puller=id
    for(const name of stores){
      const source=old[name]['boot/'+key]
      if(!source)continue
      old[name]['boot/'+id]=source
      delete old[name]['boot/'+key]
    }
  }
  for(const [key,t] of Object.entries(old.caravans)){
    if(!world.caravans[key]||!t.puller||old.vehicles[t.puller]?.tow!==key||world.vehicles[t.puller])continue
    let id
    do{id='tour/legacy/'+ ++world.serial}while(world.caravans[id]||old.caravans[id])
    delete old.caravans[key]
    old.caravans[id]=t
    t.id=old.vehicles[t.puller].tow=id
    for(const name of stores)if(old[name][key]){
      old[name][id]=old[name][key]
      delete old[name][key]
    }
  }
  for(const [field,prefix] of [['structures','camp/'],['drops','drop/']]){
    const used=new Set(world[field].map(v=>v.id))
    for(const item of old[field]){
      const key=item.id
      if(used.has(key)){
        if(!/^(camp|drop)\/\d+$/.test(key))continue
        do{item.id=prefix+ ++world.serial}while(used.has(item.id))
        for(const site of old.shelter||[]){
          if(site.camp&&site.id===key)site.id=item.id
          site.walls=site.walls.map(id=>id===key?item.id:id)
        }
      }
      world[field].push(item)
      used.add(item.id)
      for(const name of stores)if(old[name][key])world[name][item.id]=old[name][key]
    }
  }
  for(const site of old.shelter||[]){
    world.shelter??=[]
    if(!world.shelter.some(s=>s.id===site.id)&&world.shelter.length<4)world.shelter.push(site)
  }
  for(const field of ['vehicles','caravans','wreckage','garages','killed','brokenPanes','doorDamage','crashed',
    'salvaged',...stores,'exchangePapers','taps','fridges','finishedShelves']){
    for(const [key,value] of Object.entries(old[field]||{})){
      if(crew(key)||Object.hasOwn(world[field],key))continue
      // A returning version-one seat can have opened this shelf in a
      // separate world. Keep an outstanding room delivery authoritative.
      if(world.parcelOrders?.[key]&&stores.includes(field))continue
      if((field==='storedFabrics'||field==='exchangePapers')&&world.cache[key]!==old.cache[key])continue
      world[field][key]=value
    }
  }
  if(old.injuredInfected){
    world.injuredInfected??={}
    for(const [id,wound] of Object.entries(old.injuredInfected))
      world.injuredInfected[id]??=wound
  }
  if(world.injuredInfected)for(const id in world.injuredInfected)
    if(Object.hasOwn(world.killed,id))delete world.injuredInfected[id]
  migrateRaids(world,old,visitor)
  for(const key of old.open)world.open.add(key)
  for(const key of old.closed||[])world.open.delete(key)
  for(const plane of old.planes||[])if(!world.planes.has(plane.id))world.planes.set(plane.id,plane)
  if(old.boats?.length){
    if(world.boats instanceof Map){
      const restored={}
      restoreBoats(restored,old)
      for(const [id,b] of restored.boats)if(!world.boats.get(id)?.modified)world.boats.set(id,b)
    }else{
      world.boats??=[]
      const ids=new Set(world.boats.map(b=>b.id))
      for(const b of old.boats)if(!ids.has(b.id))world.boats.push(b)
    }
  }
}

// Version 1 is read-only in dedicated mode. The first committed tick upgrades
// it. An absent second player keeps their original save until they next join.
export function restoreState(game,personal,shared){
  if(personal?.roadLife&&personal.vehicles)personal={...personal,roadLife:streets(personal.vehicles,personal.roadLife)}
  if(!shared||shared.version===1){
    const saved=restoreCheckpoint(game,personal,shared)
    if(saved){
      legacy.set(saved.structures,personal)
      normalize(saved)
    }
    return saved
  }
  verifyShared(game,shared)
  if(personal===null)return null
  if(personal.worldFormat!==2){
    validateCheckpoint(game,personal)
    const old=normalize(restoreCheckpoint(game,personal))
    const prior={...old,closed:personal.closed}
    const merged=structuredClone(shared)
    merged.open=new Set(merged.open)
    merged.planes=new Map((merged.planes||[]).map(v=>[v.id,v]))
    migrate(merged,structuredClone(prior))
    merged.open=[...merged.open]
    merged.planes=[...merged.planes.values()]
    const saved=normalize({...old,...merged})
    for(const key of stores)Object.assign(saved[key],select(old[key],crew))
    delete saved.version
    if(shared.roomLures!==undefined)delete saved.lures
    loaded.set(saved.structures,merged.roomLures)
    delete saved.roomLures
    legacy.set(saved.structures,prior)
    return validateSurvivor(saved,game.seed)
  }
  const saved=structuredClone(combine(game,personal,shared))
  loaded.set(saved.structures,structuredClone(shared.roomLures))
  return validateSurvivor(normalize(saved),game.seed)
}

function combine(game,personal,shared){
  check(personal.seed===game.seed&&personal.nonce===game.nonce&&personal.mode===game.mode)
  check(!['helm','boats','helmSeat','injuredInfected','raids','roomLures','exchangePapers','parcelOrders'].some(key=>Object.hasOwn(personal,key)))
  check(validStores(personal,crew))
  const saved={...personal}
  delete saved.worldFormat
  // An empty room list is authoritative too. An absent survivor may
  // still have a personal checkpoint from before room alarms existed.
  if(shared.roomLures!==undefined)delete saved.lures
  for(const key of worldKeys)if(Object.hasOwn(shared,key))saved[key]=shared[key]
  for(const key of stores)saved[key]={...shared[key],...personal[key]}
  return saved
}

// Validate exactly the restore view without making a private deep copy of
// the world and every visible infected for every survivor. Normalisation
// can touch the companion and radio counter. A legacy driving record still
// needs the full private copy to park its vehicle.
export function validateGroup(game,personal,shared){
  verifyShared(game,shared)
  const states=[]
  for(const [role,p] of Object.entries(personal)){
    check(validSeat(role))
    if(p===null)continue
    check(p.worldFormat===2)
    if(p.driving||p.pilot||p.vehicles){
      restoreState(game,p,shared)
      continue
    }
    const saved=combine(game,p,shared)
    if(saved.partner)saved.partner=structuredClone(saved.partner)
    if(saved.stats?.broadcast!==undefined)saved.stats=structuredClone(saved.stats)
    states.push(normalize(saved))
  }
  validateSurvivors(states,game.seed)
}

// A new character or a respawn has no personal file. Install world state
// before terrain generation so collisions, cargo and parked cars are ready.
export function applyState(g,shared){
  if(!shared)return
  if(shared.version===1)return applyShared(g,shared)
  verifyShared(g,shared)
  const s=structuredClone(shared)
  for(const key of refs)if(s[key]!==undefined)g[key]=s[key]
  loaded.set(g.structures,s.roomLures)
  g.serial=s.serial
  g.issuedCamp=s.issuedCamp
  g.clock=s.clock
  if(s.shelter)g.shelter=s.shelter
  g.livestock=careHistory(g,s.livestock||g.livestock)
  g.climateControl=s.climateControl
  g.localWeather=null
  g.weatherFlow=s.weatherFlow
  g.breaks=new Map(Object.entries(s.breaks||{}))
  g.glassVersion=Object.keys(g.brokenPanes).length
  g.space.open=new Set(s.open)
  g.space.blocked.clear();g.space.patches.clear()
  g.indexBarricades()
  restoreAircraft(g,s)
  restoreBoats(g,s)
  if(s.raids)g.raids.restore(s.raids)
  reserveStreets(g)
}

function reserveStreets(g){
  const sim=g.traffic.sim
  const snapshot=streets(g.vehicles,{serial:sim.serial,attempt:sim.attempt,agents:sim.pending})
  sim.serial=snapshot.serial
  sim.pending=snapshot.agents
}

// A two-player save may contain a half-opened personal parcel. When
// upgrading the room, put the remainder at the returning survivor's feet.
// It becomes a normal pile and keeps the original best-before times.
function unpackMail(g){
  for(const key of Object.keys(g.cache)){
    if(!key.startsWith('drop/mail/'))continue
    g.checkStorage(key)
    const remaining=g.cache[key]
    if(Object.keys(remaining).length){
      const pile=g.addDrop(g.p,'dropped',null,remaining)
      for(const [id,expiry] of Object.entries(g.storedExpiry[key]||{}))g.storeUntil(pile.id,id,expiry)
    }
    delete g.cache[key];delete g.storedExpiry[key]
  }
}

function companion(g,role){
  const id=g.partner?.id
  if(!id||!crew(id))return
  const next=seatKey(id,role)
  if(id===next)return
  g.partner.id=next
  for(const obj of [g.cache,g.storedExpiry,g.storedFabrics])if(Object.hasOwn(obj,id)){
    obj[next]=obj[id]
    delete obj[id]
  }
}
export class SharedState{
  constructor(settings,shared){
    this.settings=identity(settings)
    this.initial=shared
    this.games=new Map()
    this.boatParty=new BoatParty(this.games)
    this.indexes=new Map()
    this.pending=new Set()
  }
  driverOf(id){
    if(!id)return null
    for(const [role,g] of this.games)if(g.driving===id||g.board?.pickup&&g.board.id===id||
      g.pilot?.id===id||g.helm?.id===id&&!(g.helmSeat>0))return role
    return null
  }
  bind(role,g){
    check(validSeat(role)&&!this.games.has(role))
    const old=legacy.get(g.structures)
    let alarms
    companion(g,role)
    if(!this.body){
      if(this.initial&&!old&&!loaded.has(g.structures)){
        // A fresh guest can be the first player to return to a saved world.
        const privateStores=stores.map(key=>select(g[key],crew))
        applyState(g,this.initial)
        for(const [i,key] of stores.entries())Object.assign(g[key],privateStores[i])
      }
      alarms=loaded.get(g.structures)
      this.initial=null
      this.body={serial:g.serial,issuedCamp:g.issuedCamp,open:g.space.open,blocked:g.space.blocked,
        lures:[],legacyLures:alarms===undefined?new Set():null,
        patches:g.space.patches,planes:g.planes,boats:g.boats,breaks:g.breaks,doorTimers:g.doorTimers,closingPanels:g.closingPanels,
        glassVersion:g.glassVersion,glassChanges:g.glassChanges,livestock:g.livestock,raids:g.raids?.shared,
        shelter:g.mode==='survival'?g.shelter||[]:undefined}
      for(const key of refs)this.body[key]=g[key]||{}
    }else{
      const b=this.body
      if(old)migrate(b,structuredClone(old),g.raids)
      for(const key of stores)Object.assign(b[key],select(g[key],crew))
      const other=this.games.values().next().value
      if(other){
        g.clock=other.clock
        g.climateControl=other.climateControl
        g.weatherFlow=other.weatherFlow.slice()
        g.localWeather=null
      }
    }
    const b=this.body
    // Arrays such as structures and drops are replaced during pruning.
    // Accessors also make serial allocation atomic across all actors.
    for(const key of ['serial','issuedCamp','structures','drops','glassVersion','livestock']){
      Object.defineProperty(g,key,{enumerable:true,configurable:true,get:()=>b[key],set:value=>{b[key]=value}})
    }
    if(b.shelter)g.shelter=b.shelter
    for(const key of refs)if(key!=='structures'&&key!=='drops')g[key]=b[key]
    if(g.enemies.length){
      g.enemies=g.enemies.map(z=>withInjury(g,z))
      g.horde.importInjuries()
    }
    reserveStreets(g)
    Object.assign(g.space,{open:b.open,blocked:b.blocked,patches:b.patches})
    g.doorTimers=b.doorTimers;g.breaks=b.breaks;g.planes=b.planes;g.glassChanges=b.glassChanges
    if(g.boats!==b.boats)for(const [id,boat] of g.boats)if(!boat.modified&&!b.boats.has(id))b.boats.set(id,boat)
    g.boats=b.boats
    this.boatParty.bind(g)
    // The group, its injuries and its reward are room state. Keep the
    // simulation facade and warning clock private to the observing seat.
    if(g.raids)g.raids.shared=b.raids
    // Import pre-upgrade local alarms only on that seat's first arrival.
    // A live room can retain events across an empty interval and a rejoin.
    if(!b.legacyLures||b.legacyLures.has(role))g.resumeSounds=null
    else b.legacyLures.add(role)
    g.horde.bindLures(role,b.lures,alarms)
    g.closingPanels=b.closingPanels
    g.indexBarricades()
    this.games.set(role,g)
    // Import old private leads only when their reader joins. A shelf
    // opened in the meantime has already been settled for the room.
    g.parcelReaders=this.games
    for(const note of g.finds)reserveParcel(g,note)
    // Travelling rebuilds Horde while the seat remains in this party.
    g.metroParty=this.games
    g.occupiedByPeer=f=>{
      for(const peer of this.games.values())if(peer!==g&&!peer.dead&&inPassage(f,peer.p,peer.y))return true
      return false
    }
    // Native spawn, towing, workshop and eviction paths all invalidate
    // dynamic collision via reindex. Batch the other player's refresh,
    // including when a new vehicle appears in an already loaded sector.
    const rebuild=g.reindex.bind(g)
    const index=changed=>{
      // A takeover in another seat converts the shared object immediately.
      // Prune its stale street mirror before indexing the permanent fleet.
      if(g.streetOwner&&g.traffic.cars.size)for(const [id,v] of g.traffic.cars)
        if(!v.traffic)g.traffic.cars.delete(id)
      rebuild(changed)
    }
    g.indexStreet=index
    this.indexes.set(g,index)
    g.reindex=changed=>{
      index(changed)
      this.pending.delete(g)
      for(const other of this.games.values())if(other!==g)this.pending.add(other)
    }
    g.space.detachWreck=v=>{
      for(const other of this.games.values()){
        const copy=other===g?v:other.space.decks.get(v.id)?.v
        if(copy)Space.prototype.detachWreck.call(other.space,copy)
      }
    }
    g.driverOf=id=>this.driverOf(id)
    g.passengerOf=id=>{
      for(const [r,player] of this.games)if(player.passenger===id)return r
    }
    g.passenger=null
    const reach=g.canReachCar.bind(g),context=g.updateContext.bind(g)
    g.canReachCar=v=>{
      // Most cars in the room are out of reach. Only check every seat
      // for the few the player can actually touch, once per candidate.
      if(g.passenger||!v)return false
      const getaway=v.getaway&&v.traffic&&v.driverHP>0&&g.traffic.cars.get(v.id)===v
      if(!getaway&&g.vehicles[v.id]!==v||!reach(v))return false
      const driver=g.driverOf(v.id)
      return !driver||driver===role
    }
    g.rideAlong=requested=>{
      if(g.passenger){
        disembark(g)
        return true
      }
      if(g.dead||g.driving||g.flight||g.pilot||g.helm||g.board||g.air||g.interaction||g.descent||g.trainTrip)return false
      for(const peer of this.games.values()){
        if(peer===g||peer.dead||!peer.driving||requested!==undefined&&peer.driving!==requested)continue
        const v=b.vehicles[peer.driving]
        // Use the original range, garage and line-of-sight checks. Only
        // the occupied-driver restriction differs for a passenger.
        if(!v||v.parked||v.tumble||!stopped(v)||!reach(v)||g.passengerOf(v.id))continue
        if(coachPlan(v).single||peer.partner?.ride===v.id)continue
        g.rideBoard=passengerBoard(g,v,false,peer.board)
        g.passenger=v.id
        g.passengerOrigin=g.p.slice()
        cancelField(g);g.melee.reset(g)
        g.crouch=g.sprint=g.torch=false
        g.vertical=0;g.camYaw=v.yaw
        followDriver(g,v)
        g.sound(hasSidecar(v)?'mountBike':'carOpen')
        g.message('Riding as passenger · Wait for a stop before getting out')
        return true
      }
      return false
    }
    g.updateContext=()=>{
      context()
      const f=g.prompt
      if(f?.action==='pilot'&&g.driverOf(f.item.id))g.prompt=null
    }
    const remove=g.removeBuild.bind(g)
    g.removeBuild=(obj,reclaim)=>b.structures.includes(obj)&&remove(obj,reclaim)
    const add=g.addDrop.bind(g)
    g.addDrop=(p,kind,ref,...rest)=>{
      if(ref&&b.drops.some(d=>d.id==='drop/'+ref))return
      return add(p,kind,ref,...rest)
    }
    const spawn=g.readyAtSpawn.bind(g)
    g.readyAtSpawn=(...args)=>{
      spawn(...args)
      companion(g,role)
      if(old)unpackMail(g)
      // The fallback relay crate has a fixed ID even in an empty atlas tile.
      const signal=b.drops.find(d=>d.id==='signal/box')
      if(signal)b.drops=b.drops.filter(d=>d.id!=='signal/box'||d===signal)
    }
    const integrate=g.integrate.bind(g)
    g.integrate=(d,rebuild)=>{
      if(!g.space.boatContacts)this.boatParty.bind(g)
      // Native terrain arrival settles parked vehicles against the ground.
      // A passenger's new ring must not reset the other driver's suspension.
      const moving=[]
      for(const peer of this.games.values())if(peer!==g&&peer.driving){
        const car=b.vehicles[peer.driving],trailer=b.caravans[car?.tow]
        for(const v of [car,trailer])if(v&&tileAt(v.p)===d.key)moving.push([v,{...v}])
      }
      try{integrate(d,rebuild)}finally{for(const [v,copy] of moving)Object.assign(v,copy)}
    }
    const unload=g.unload.bind(g)
    g.unload=(key,rebuild=true)=>{
      const pinned=[...this.games.values()].some(other=>other!==g&&other.space.sectors.has(key))
      if(!pinned)return unload(key,rebuild)
      // Eviction is local to a streaming ring. Keep the room objects alive
      // while another survivor's collision index still references them.
      g.vehicles={...b.vehicles};g.caravans={...b.caravans};g.planes=new Map(b.planes)
      g.boats=new Map(b.boats)
      try{unload(key,false)}finally{g.vehicles=b.vehicles;g.caravans=b.caravans;g.planes=b.planes;g.boats=b.boats}
      if(rebuild)g.reindex()
    }
    if(this.games.size>1){
      g.rolling.clear()
      g.fallingBikes.clear()
    }
    // Other seats have no new geometry to index until the arriving ring
    // is ready, unless a legacy save just introduced shared records.
    if(old||this.games.size===1)this.reindex()
    else index()
  }
  reindex(){
    for(const index of this.indexes.values())index()
    this.pending.clear()
    this.lastCount=this.body.structures.length
    this.lastStructures=this.body.structures
  }
  sync(){
    const b=this.body
    if(!b)return
    if(b.structures!==this.lastStructures||b.structures.length!==this.lastCount)this.reindex()
    else if(this.pending.size){
      for(const g of this.pending)this.indexes.get(g)()
      this.pending.clear()
    }
    const rolling=new Set(),moving=new Map()
    // Each shelter schedules its next absolute world minute, so both actors
    // experience exposure but the same wall damage only happens once.
    const latest=Math.max(...[...this.games.values()].map(g=>g.clock))
    for(const [role,g] of this.games){
      if(g.clock<latest)g.clock=latest
      // Releasing the final site deletes the local field in the solo game.
      if(b.shelter&&g.shelter!==b.shelter)g.shelter=b.shelter
      companion(g,role)
      if(g.dead)this.release(g)
      if(g.passenger){
        const driver=this.games.get(this.driverOf(g.passenger)),v=b.vehicles[g.passenger]
        if(!driver||driver.dead||!v||v.parked)disembark(g,true)
        else followDriver(g,v)
      }
      for(const [id,v] of g.rolling){
        if(this.driverOf(id)||rolling.has(id)){g.rolling.delete(id);if(this.driverOf(id))delete v.rolling}
        else rolling.add(id)
      }
      // Only vehicles in motion need a cross-player collision update.
      // On foot, this avoids rebuilding an empty array for every pair.
      const car=g.vehicles[g.driving||g.board?.id]
      if(car){
        moving.set(car,g)
        if(car.tow&&g.caravans[car.tow])moving.set(g.caravans[car.tow],g)
      }
      for(const v of g.rolling.values())moving.set(v,g)
      for(const bike of g.fallingBikes)moving.set(bike,g)
    }
    if(moving.size)for(const g of this.games.values())for(const [object,owner] of moving){
      if(g===owner)continue
      const index=object.caravan?g.space.coaches:g.space.decks
      if(index.has(object.id)!==!!g.space.get(object.p)){this.indexes.get(g)();break}
      if(index.has(object.id))g.space.reposition(object)
    }
    this.boatParty.sync(this.indexes)
  }
  release(g){
    cancelLift(g)
    if(g.helm)this.boatParty.release(g)
    g.rideBoard=null
    if(g.passenger)disembark(g,true)
    if(g.driving&&g.vehicles[g.driving]){
      const v=g.vehicles[g.driving]
      park(v)
      g.driving=g.board=null
      g.p=releasePosition(g,v)
      for(const rider of this.games.values())if(rider.passenger===v.id)disembark(rider,true)
    }
    if(g.pilot){parkPlane(g.pilot);g.pilot=null}
  }
  unbind(role){
    const g=this.games.get(role)
    if(!g)return
    this.release(g)
    for(const v of g.rolling.values())parkLoose(g,v)
    // A fall can outlive the player who released the machine.
    for(const peer of this.games.values())if(peer!==g){
      for(const v of g.fallingBikes)peer.fallingBikes.add(v)
      break
    }
    this.games.delete(role)
    g.metroParty=null
    g.parcelReaders=null
    g.roomLures=null
    this.indexes.delete(g)
    this.pending.delete(g)
    for(const obj of [g.cache,g.storedExpiry,g.storedFabrics])for(const id of Object.keys(obj))if(crew(id)&&id.endsWith('/'+role))delete obj[id]
    for(const list of [g.vehicles,g.caravans]){
      for(const [id,v] of Object.entries(list)){
        if(v.generated&&!v.modified&&!g.vehicles[v.puller]?.modified&&
          ![...this.games.values()].some(other=>other.space.sectors.has(v.owner??tileAt(v.p))))delete list[id]
      }
    }
    for(const [id,v] of g.planes)if(!v.modified&&![...this.games.values()].some(other=>other.space.get(v.p)))
      g.planes.delete(id)
    for(const [id,v] of g.boats)if(!v.modified&&![...this.games.values()].some(other=>other.space.get(v.p)))
      g.boats.delete(id)
    this.reindex()
  }
  worldSnapshot(g,raw){
    const shared={version:2,...this.settings}
    for(const key of worldKeys)if(raw[key]!==undefined)shared[key]=raw[key]
    shared.serial=g.serial
    // Store durations, not absolute personal times. A new survivor can
    // open the same checkpoint with a simulation clock starting at zero.
    shared.roomLures=[]
    for(const e of this.body.lures)if(e.until>g.time)
      shared.roomLures.push([e.seat,...e.p,e.y,e.metro,Math.min(8,e.until-g.time)])
    for(const key of stores)shared[key]=common(g[key])
    shared.brokenPanes=g.brokenPanes
    shared.salvaged=g.salvaged||{}
    const copy=structuredClone(shared)
    for(const boat of copy.boats||[])moor(boat)
    for(const v of [...Object.values(copy.vehicles),...Object.values(copy.wreckage)])if(v.rolling)
      parkLoose({rolling:new Map(),navVersion:0},v)
    for(const actor of this.games.values()){
      const b=actor.board
      if(b?.pickup&&copy.vehicles[b.id]){
        const bike=copy.vehicles[b.id]
        bike.tip=b.pickup.tip;delete bike.ride;delete bike.bank
      }
      if(actor.driving&&g.vehicles[actor.driving]){
        copy.vehicles[actor.driving]??=structuredClone(g.vehicles[actor.driving])
        park(copy.vehicles[actor.driving])
      }
      const v=copy.planes?.find(p=>p.id===actor.pilot?.id)
      if(v)parkPlane(v)
    }
    return copy
  }
  checkpoint(role,shared){
    const row=this.#capture(role,shared)
    restoreState(this.settings,row.personal,row.shared)
    return row
  }
  // No simulation step can interleave this loop. The isolated capture is
  // still untrusted until the checkpoint worker validates the whole group.
  captureGroup(roles=this.games.keys()){
    const personal={}
    let shared
    for(const role of roles){
      const row=this.#capture(role,shared)
      shared=row.shared
      personal[role]=row.personal
    }
    if(shared)return {personal,shared}
  }
  checkpointGroup(roles){
    const snapshot=this.captureGroup(roles)
    if(snapshot)validateGroup(this.settings,snapshot.personal,snapshot.shared)
    return snapshot
  }
  #capture(role,shared){
    const g=this.games.get(role)
    check(g)
    // Cache by live object within this one immutable checkpoint, never by
    // procedural ID across checkpoints. The worker can transfer one actor
    // graph even if every survivor can see the same infected.
    const cache=savedActors.get(shared)??new WeakMap()
    const raw=g.snapshot(actor=>{
      let snapshot=cache.get(actor)
      if(!snapshot){
        snapshot=structuredClone(infectedSnapshot(actor))
        cache.set(actor,snapshot)
      }
      return snapshot
    })
    const copy=shared??this.worldSnapshot(g,raw)
    savedActors.set(copy,cache)
    let personal=null
    if(!g.dead&&g.health>0){
      personal={...raw,worldFormat:2}
      for(const key of [...worldKeys,'slot','prints','pilot','driving','helm','lures'])delete personal[key]
      for(const key of stores)personal[key]=select(g[key],id=>crew(id)&&id.endsWith('/'+role))
      if(g.trainTrip)personal=structuredClone(personal)
      else{
        delete personal.enemies
        personal=structuredClone(personal)
        personal.enemies=raw.enemies
      }
      // Exploration no longer runs a street population, but legacy saves
      // can still own recovered cars. Reserve their sequence without ever
      // restoring old ambient traffic into an inactive simulation.
      const sim=g.traffic.sim
      if(personal.roadLife||sim.serial)personal.roadLife=streets(copy.vehicles,personal.roadLife??
        {serial:sim.serial,attempt:sim.attempt,agents:[]})
      if(g.driving)personal.p=releasePosition(g,g.vehicles[g.driving])
      if(g.passenger)personal.p=releasePosition(g,g.vehicles[g.passenger],true)
      if(g.pilot)personal.p=copy.planes.find(p=>p.id===g.pilot.id).p.slice()
      if(g.helm){
        const exit=shorePoint(g)
        personal.p=exit.p.slice()
        if(!g.helmSeat&&g.helm.crew&&personal.partner)shoreCompanion(g,exit,personal.partner)
      }
    }
    return {personal,shared:copy}
  }
}
