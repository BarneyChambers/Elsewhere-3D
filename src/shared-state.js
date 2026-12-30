import {clearGuide,publishGuide} from './world-depth/arc/client/places.js'
import {cancelLift,parkPickup} from './cycles/mount.js'
import {alignPosts} from './relief/book.js'
import {isBike,hasSidecar} from './cycles/catalogue.js'
import {dismount} from './cycles/access.js'
import {adoptRoomClock,applyShared,restoreCheckpoint} from './coop-save.js'
import {validateSurvivor,validateSurvivors} from './survivor-save.js'
import {gameFormat} from './game.js'
import {infectedSnapshot} from './horde.js'
import {verifiedCounterOwner} from './stock/counter-owner.js'
import {attachCounterSeat,departedCounterOrders} from './world-depth/cash/client/bind.js'
import {seatCounterBook,validCounterJournal,restoreCounterJournal,validRoomOrders,attachRoomOrders} from './stock/counter-binding.js'
import {reserveParcel} from './stock/parcels.js'
import {withInjury} from './population.js'
import {clearScar,rememberScar,mergeMask,scarRows} from './raid-state.js'
import {parkLoose} from './car-impact.js'
import {restoreAircraft,parkPlane} from './aircraft.js'
import {restoreMount} from './mount-core.js'
import {BoatParty,shorePoint,shoreCompanion} from './boats/crew.js'
import {moor,restoreBoats} from './boats/records.js'
import {reenter,turnBack} from './boarding.js'
import {compareSeats} from './targeting.js'
import {vehicleContact} from './vehicle-noise.js'
import {inGarage} from './garage-space.js'
import {entryRoute,exitRoute,hasRider} from './vehicle-access.js'
import {parkCar,releasePosition} from './vehicle-release.js'
import {passengerBoard} from './passenger.js'
import {coachPlan} from './coach/plan.js'
import {dist2,tileAt} from './geo.js'
import {Space} from './space.js'
import {inPassage} from './pocket-doors.js'
import {roadSpeed} from './chassis.js'
import {cancelField} from './field-state.js'
import {careHistory} from './livestock.js'
import {bindMoveChapter} from './world-depth/arc/client/bind.js'
import {readRoomCamp} from './world-depth/host/owner/room-camp.js'
import {validStreetSnapshot} from '../Elsewhere/src/street-archive.js'

// One worker owns all actors. The original game mutates objects in place
// but replaces several arrays during pruning. Such fields must follow the
// room even after reassignment. Per-player packs never enter this list.
const stores=['cache','storedExpiry','storedFabrics']
// Daily counter stock and till balances belong to the shop. A shopper's
// list, purchases, receipts and purse remain in their personal save.
const refs=[...stores,'trades','exchangePapers','parcelOrders','killed','injuredInfected','metroClears','structures','drops','vehicles','caravans','wreckage','garages',
  'crashed','salvaged','doorDamage','harvest','taps','fridges','floorSupply','unlit','finishedShelves','brokenPanes']
const worldKeys=[...refs,'serial','issuedCamp','open','clock','weatherFlow','climateControl','planes','breaks',
  'shelter','livestock','boats','raids']
const allowed=new Set([...worldKeys,'version','seed','nonce','mode','roomLures','roomCamp','roomTrades','roomOrders'])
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
// Keep the room's pickup journal outside worldKeys. It follows the world
// through a dedicated checkpoint, never a personal or portable survivor.
function roomCampRecord(game,s){
  if(!s||!Object.hasOwn(s,'roomCamp'))return
  check(s.version===2&&game.seed===s.seed&&game.mode===s.mode&&game.nonce===s.nonce)
  const record=readRoomCamp(s,validSeat)
  check(record)
  return record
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
  if(Object.hasOwn(s,'roomTrades'))check(s.mode!=='horde'&&s.roomTrades&&
    !Array.isArray(s.roomTrades)&&typeof s.roomTrades==='object')
  if(Object.hasOwn(s,'roomOrders'))check(validRoomOrders(s.roomOrders,s.roomTrades,validSeat))
  unique(s.structures);unique(s.drops)
  // A shared price board must never carry private survivor metadata.
  if(s.trades!==undefined)for(const row of Object.values(s.trades||{}))
    check(row&&Object.keys(row).every(k=>['day','shelf','float','wanted'].includes(k)))
  check(validStores(s,id=>!crew(id)))
  // A world may outlive both characters. Even when neither has a living
  // survivor to validate against, run the native inventory/transport checks.
  validateSurvivor({...s,trades:s.roomTrades??s.trades,format:gameFormat,town:'World',p:[0,0],yaw:0,camYaw:0,pitch:0,time:0,
    health:100,stats:{kills:0,searched:0,built:0,crafted:0,distance:0,driven:0},
    bag:{},equip:{},records:[],enemies:[]},game.seed)
  return roomCampRecord(game,s)
}

function parkSurvivors(g,copy,v,crew){
  copy.p=releasePosition(g,v,false,null,crew||hasRider(g,v))
  const a=copy.partner
  if(!crew||!a)return
  a.p=releasePosition(g,v,true,copy.p)
  a.y=g.space.ground(a.p,v.y)
  a.ride=a.board=a.approach=null
  a.velocity=[0,0];a.trail=[];a.speed=0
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
function disembark(g,forced=false,assigned,apart){
  const v=g.vehicles[g.passenger]
  if(v&&!forced&&(!stopped(v)||v.tumble&&!v.tumble.rest)){
    g.message('Wait for the car to stop')
    return
  }
  const manual=v&&!forced&&!assigned
  const undo=manual&&turnBack(g,v,g.rideBoard)
  const door=assigned??(manual&&!undo&&!isBike(v)?exitRoute(g,v,{rider:true}):null)
  const room=!v&&g.space.room(g.p,g.y)
  const spot=!v?g.space.safeSpot(g.p,.41,true,12,inGarage(room,g.p)?room:null,g.y):forced?releasePosition(g,v,true,apart):
    undo?undo.p:door?.p??(isBike(v)?dismount(g,v,true,null,apart):null)
  if(!spot&&!forced){g.message('No clear exit · Ask the driver to move');return}
  g.passenger=null
  g.speed=g.volume=g.vertical=0;g.velocity=[0,0]
  if(spot){g.p=spot;g.y=g.space.ground(spot,v?.y)}
  g.rideBoard=forced?null:undo||passengerBoard(g,v,true,null,door)
  if(undo){g.yaw=undo.yaw;g.camYaw=undo.camYaw}
  if(v&&!forced){
    if(hasSidecar(v))vehicleContact(g,v,'mountBike',6)
    else if(!g.rideBoard)vehicleContact(g,v,'carClose',17)
  }
  if(!g.dead)g.updateContext()
}
function returnPilot(saved,v,crew){
  saved.p=v.p.slice()
  if(crew&&saved.partner){
    saved.partner.p=v.p.slice()
    saved.partner.y=v.y
  }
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
  if(s.driving&&s.vehicles[s.driving])parkCar(s.vehicles[s.driving])
  if(s.pilot){
    const plane=s.planes?.find(v=>v.id===s.pilot)
    if(plane){
      const crew=plane.crew
      parkPlane(plane)
      returnPilot(s,plane,crew)
    }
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
  if(s.postRun)alignPosts(s)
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

function moveCargo(old,from,to){
  for(const key of stores)if(old[key]?.[from]){
    old[key][to]=old[key][from]
    delete old[key][from]
  }
}

function migrateTransport(world,old,resident){
  // Trailers were optional on both sides before the towing update.
  world.caravans??={}
  old.caravans??={}
  // A default car in a streamed street is absent from the same room's
  // checkpoint. A returning parked car must win in both cases. Never
  // dislodge a resident mid-board, during repairs or with a custom tow.
  if(resident)for(const key in old.vehicles){
    const v=world.vehicles[key]
    if(!v?.generated||v.modified||resident.driverOf(key)||resident.passengerOf(key)||
      resident.roadOccupied(key)||resident.roadWork?.plan.v.id===key)continue
    const t=v.tow&&world.caravans[v.tow]
    if(t){
      if(!t.generated||t.modified)continue
      if(!old.caravans[t.id]&&world.cache[t.id]){
        delete t.puller
        t.modified=true
      }else delete world.caravans[t.id]
    }
    delete world.vehicles[key]
  }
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
    moveCargo(old,'boot/'+key,'boot/'+id)
  }
  for(const [key,t] of Object.entries(old.caravans)){
    if(!t.puller)continue
    // The established room owns this puller. An independently acquired
    // trailer can stay at its recorded position without a dangling hitch.
    if(world.vehicles[t.puller]){
      delete t.puller
      t.modified=true
      continue
    }
    if(!world.caravans[key])continue
    let id
    do{id='tour/legacy/'+ ++world.serial}while(world.caravans[id]||old.caravans[id])
    delete old.caravans[key]
    old.caravans[id]=t
    t.id=old.vehicles[t.puller].tow=id
    moveCargo(old,key,id)
  }
}

// Older rooms could have two independently numbered camp/1 structures or
// drop/1 piles. Allocate new IDs and move their cargo as one unit. Never
// repopulate a generated container already collected in the live world.
function migrate(world,old,visitor,resident){
  world.serial=Math.max(world.serial,old.serial||0)
  migrateTransport(world,old,resident)
  const boards=new Map(world.structures.filter(b=>b.door).map(b=>[b.door,b.id]))
  const built=new Map()
  for(const [field,prefix] of [['structures','camp/'],['drops','drop/']]){
    const used=new Set(world[field].map(v=>v.id))
    if(field==='structures')for(const s of world.shelter||[]){
      if(s.camp)used.add(s.id)
      for(const id of s.walls)used.add(id)
    }
    for(const item of old[field]){
      const key=item.id
      // An older seat can still carry the original, now emptied camp kit.
      if(world.roomCamp&&key==='drop/camp-kit')continue
      if(item.door&&boards.has(item.door)){
        built.set(key,boards.get(item.door))
        continue
      }
      if(used.has(key)){
        if(!/^(camp|drop)\/\d+$/.test(key))continue
        do{item.id=prefix+ ++world.serial}while(used.has(item.id)||world.cache[item.id]||old.cache[item.id])
        moveCargo(old,key,item.id)
      }
      world[field].push(item)
      used.add(item.id)
      if(field==='structures')built.set(key,item.id)
    }
  }
  for(const site of old.shelter||[]){
    if(site.camp)site.id=built.get(site.id)??site.id
    // A destroyed wall can share its old ID with an unrelated room stash.
    site.walls=site.walls.map(id=>built.get(id)).filter(Boolean)
    world.shelter??=[]
    if(!world.shelter.some(s=>s.id===site.id)&&world.shelter.length<4)world.shelter.push(site)
  }
  // Dates, dyes and cooling belong to the accepted bag. Copying them in
  // separate passes can attach one player's mixed stack to another's food.
  const contents=['storedExpiry','storedFabrics','exchangePapers','fridges','finishedShelves']
  // Older rooms predate some maps. Explicit empty maps keep the later
  // personal/world overlay from inheriting a rejected bag's metadata.
  for(const field of contents)world[field]??={}
  for(const [key,bag] of Object.entries(old.cache)){
    if(world.roomCamp&&key==='drop/camp-kit')continue
    if(crew(key)||Object.hasOwn(world.cache,key)||world.parcelOrders?.[key])continue
    world.cache[key]=bag
    for(const field of contents)if(old[field]?.[key]!==undefined)world[field][key]=old[field][key]
    if(old.harvest.regrowth[key]!==undefined){
      world.harvest??={shoals:{},regrowth:{}}
      world.harvest.regrowth[key]=old.harvest.regrowth[key]
    }
  }
  for(const field of ['vehicles','caravans','wreckage','garages','killed','brokenPanes','doorDamage','crashed',
    'salvaged','taps','floorSupply']){
    world[field]??={}
    for(const [key,value] of Object.entries(old[field]||{})){
      if(!crew(key)&&!Object.hasOwn(world[field],key))world[field][key]=value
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
  if(old.planes?.length){
    // An unpiloted, untouched stand in a resident's ring is absent from
    // that room's checkpoint. Do not let it erase a returning aircraft.
    const incoming={}
    if(resident)restoreAircraft(incoming,old)
    for(const plane of old.planes){
      const current=world.planes.get(plane.id)
      if(!current||resident&&!current.modified&&!resident.driverOf(plane.id))
        world.planes.set(plane.id,incoming.planes?.get(plane.id)??plane)
    }
  }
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

// Older files put a driver and passenger at the centre of the moving
// chassis. The terrain for a checked release is available only on spawn.
function rememberLegacy(saved,personal,old=personal){
  const car=personal.driving&&personal.vehicles[personal.driving]
  legacy.set(saved.structures,{old,car,crew:car&&personal.partner?.ride===car.id})
}

// Version 1 is read-only in dedicated mode. The first committed tick upgrades
// it. An absent second player keeps their original save until they next join.
export function restoreState(game,personal,shared,role){
  check(!personal||!Object.hasOwn(personal,'roomCamp')&&!Object.hasOwn(personal,'roomOrders'))
  if(role!==undefined)checkRoomSeat(personal,shared,role)
  if(personal&&(Object.hasOwn(personal,'roomCounter')||Object.hasOwn(personal,'roomTradeSeat')))
    check(personal.worldFormat===2&&shared?.version===2&&shared.roomTrades)
  if(personal?.roadLife&&personal.vehicles)personal={...personal,roadLife:streets(personal.vehicles,personal.roadLife)}
  if(!shared||shared.version===1){
    const saved=restoreCheckpoint(game,personal,shared)
    if(saved){
      rememberLegacy(saved,personal)
      normalize(saved)
    }
    return saved
  }
  const roomCamp=verifyShared(game,shared)
  if(personal===null)return null
  // Older seats can be offline when a paid member upgrades. A profile
  // without either counter field cannot identify its own seat in that room.
  // The caller must use the seat it loaded, never infer it from the pack.
  if(role===undefined&&personal.worldFormat===2&&!Object.hasOwn(personal,'roomTradeSeat')&&
    !Object.hasOwn(personal,'roomCounter'))
    check(!Object.values(shared.roomOrders??{}).some(row=>(row.purchases??row).length))
  if(personal.worldFormat!==2){
    const old=normalize(restoreCheckpoint(game,personal))
    adoptRoomClock(old,shared.clock)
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
    loaded.set(saved.structures,{alarms:merged.roomLures,roomCamp})
    delete saved.roomCamp
    delete saved.roomOrders
    delete saved.roomLures
    rememberLegacy(saved,personal,prior)
    return validateSurvivor(saved,game.seed)
  }
  const saved=structuredClone(combine(game,personal,shared))
  loaded.set(saved.structures,{alarms:structuredClone(shared.roomLures),roomCamp,roomCounter:personal.roomCounter})
  return validateSurvivor(normalize(saved),game.seed)
}

function combine(game,personal,shared){
  check(personal.seed===game.seed&&personal.nonce===game.nonce&&personal.mode===game.mode)
  check(!['helm','boats','helmSeat','injuredInfected','raids','roomLures','roomCamp','roomOrders','exchangePapers','parcelOrders'].some(key=>Object.hasOwn(personal,key)))
  check(validStores(personal,crew))
  const saved={...personal}
  delete saved.worldFormat
  if(shared.roomTrades){
    check(!Object.hasOwn(saved,'counterJournal'))
    saved.trades=shared.roomTrades
    if(Object.hasOwn(personal,'roomTradeSeat')){
      const role=personal.roomTradeSeat
      check(validSeat(role)&&shared.roomOrders?.[role]?.version===2)
      checkRoomSeat(personal,shared,role)
      delete saved.roomTradeSeat
    }
    if(Object.hasOwn(personal,'roomCounter')){
      const entry=personal.roomCounter
      check(entry&&validSeat(entry.seat))
      const issued=shared.roomOrders?.[entry.seat]
      // The seat and its host record must refer to the same checkpoint.
      // A legacy seat has neither field until it first returns.
      if(issued?.version===2)check(personal.roomTradeSeat===entry.seat)
      check(issued?Object.keys(entry).length===3&&entry.checkouts===(issued.purchases??issued).length:
        Object.keys(entry).length===2&&!Object.hasOwn(entry,'checkouts'))
      check(validCounterJournal({...saved,counterJournal:entry.journal},entry.seat,issued))
      delete saved.roomCounter
    }
  }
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
// A removed journal is not a new character. Keep the host seat independent
// of the optional personal receipt book, including on a single-seat load.
function checkRoomSeat(p,shared,role){
  check(validSeat(role))
  const issued=shared?.roomOrders?.[role]
  if(issued?.version===2)check(p?.roomTradeSeat===role)
  if(p&&Object.hasOwn(p,'roomTradeSeat'))check(p.roomTradeSeat===role&&issued?.version===2)
  if(p?.roomCounter)check(p.roomCounter.seat===role)
  else check(!(issued?.purchases??issued)?.length)
}

export function validateGroup(game,personal,shared){
  verifyShared(game,shared)
  const states=[]
  for(const [role,p] of Object.entries(personal)){
    checkRoomSeat(p,shared,role)
    if(p===null)continue
    check(p.worldFormat===2&&validStores(p,id=>crew(id)&&id.endsWith('/'+role)))
    if(p.driving||p.pilot||p.vehicles){
      restoreState(game,p,shared,role)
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
  const roomCamp=verifyShared(g,shared)
  const s=structuredClone(shared)
  for(const key of refs)if(s[key]!==undefined)g[key]=s[key]
  loaded.set(g.structures,{alarms:s.roomLures,roomCamp})
  g.serial=s.serial
  g.issuedCamp=s.issuedCamp
  g.clock=s.clock
  if(g.postRun)alignPosts(g)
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
  // A fresh guest can load shared transport without a personal Game save.
  // Retain the belts and timers, but never resume a previous pilot's flash.
  for(const v of Object.values(g.vehicles))if(v.mount)restoreMount(v)
  for(const v of g.planes.values())if(v.mount)restoreMount(v)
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

// Resolve old unsuffixed packs before any room state is touched. A solo
// copy can also carry the active companion under a previous seat's name.
// A second, unrelated seat's inventory can never be part of this arrival.
function assignPacks(g,role){
  for(const key of stores){
    const rows=g[key]
    for(const id in rows)if(crew(id)&&!id.endsWith('/'+role)){
      const next=seatKey(id,role)
      check((id===g.partner?.id||next===id+'/'+role)&&!Object.hasOwn(rows,next))
      rows[next]=rows[id]
      delete rows[id]
    }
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
  #household
  #orders
  constructor(settings,shared,arc,arcFrame){
    this.settings=identity(settings)
    this.initial=shared
    // Existing worlds keep their per-survivor markets. New room shelves
    // become authoritative once a verified dedicated worker opens them.
    this.markets=shared?structuredClone(shared.roomTrades??null):undefined
    this.#orders=structuredClone(shared?.roomOrders??{})
    roomCampRecord(this.settings,shared)
    this.games=new Map()
    this.boatParty=new BoatParty(this.games)
    this.indexes=new Map()
    this.pending=new Set()
    // The host selects the household and supplies a separate chapter reply.
    // Resolve once per room, even if a guest is the first seat to reconnect.
    if(arc!==undefined||arcFrame!==undefined||Object.hasOwn(settings,'household')){
      const household=Object.getOwnPropertyDescriptor(settings,'household')?.value
      const savedGenerator=Object.getOwnPropertyDescriptor(settings,'generator')?.value
      this.restoreHousehold({household,savedGenerator,arc,arcFrame,nonce:this.settings.nonce})
    }
  }
  // On cold load and after a successful checkpoint the dedicated writer
  // supplies a read of the published state. Never show a pending proposal,
  // an old handover acknowledgement or a selection without a fresh read.
  restoreHousehold(selection){
    const {seed,mode,nonce}=this.settings
    this.#household=undefined
    this.chapter=undefined
    const value=key=>Object.getOwnPropertyDescriptor(selection,key)?.value
    if(selection&&value('nonce')===nonce)this.chapter=bindMoveChapter({seed,mode,
      household:value('household'),savedGenerator:value('savedGenerator'),
      arc:value('arc'),arcFrame:value('arcFrame'),refusal:value('refusal')})
    const {resume,receipt,next}=this.chapter||{}
    if(resume&&receipt.action==='resume'&&next.chapter>0&&receipt.destination?.at){
      const links=Object.freeze({...resume,destination:receipt.destination})
      this.#household={rights:new Set(next.home.rights),actor:next.actor,links}
    }
    for(const [role,g] of this.games)this.#applyHousehold(role,g)
  }
  #applyHousehold(role,g){
    delete g.householdResume
    delete g.householdDispatch
    clearGuide(g)
    if(this.#household?.rights.has(role)&&!g.serverReplica&&!g.replica&&g.seed===this.settings.seed&&
      g.mode===this.settings.mode&&g.nonce===this.settings.nonce){
      publishGuide(g,role)
      Object.defineProperty(g,'householdResume',{value:this.#household.links,configurable:true})
      // Post numbers are local to one dispatch book. Another lead can
      // have the same post number without sharing the actor's job.
      if(g.mode==='survival'&&role===this.#household.actor)
        Object.defineProperty(g,'householdDispatch',{value:true,configurable:true})
    }
  }
  driverOf(id){
    if(!id)return null
    for(const [role,g] of this.games)if(g.driving===id||g.board?.pickup&&g.board.id===id||
      g.pilot?.id===id||g.helm?.id===id&&!(g.helmSeat>0))return role
    return null
  }
  bind(role,g){
    check(validSeat(role)&&!this.games.has(role))
    const entry=loaded.get(g.structures)?.roomCounter
    let arrival=legacy.get(g.structures)
    const old=arrival?.old
    let alarms
    assignPacks(g,role)
    companion(g,role)
    if(!this.body){
      if(this.initial&&!old&&!loaded.has(g.structures)){
        // A fresh guest can be the first player to return to a saved world.
        const privateStores=stores.map(key=>select(g[key],crew))
        applyState(g,this.initial)
        for(const [i,key] of stores.entries())Object.assign(g[key],privateStores[i])
      }
      const restored=loaded.get(g.structures)
      alarms=restored?.alarms
      const roomCamp=restored?.roomCamp??roomCampRecord(this.settings,this.initial)
      this.initial=null
      this.body={roomCamp,serial:g.serial,issuedCamp:g.issuedCamp,open:g.space.open,blocked:g.space.blocked,
        lures:[],legacyLures:alarms===undefined?new Set():null,
        patches:g.space.patches,planes:g.planes,boats:g.boats,breaks:g.breaks,doorTimers:g.doorTimers,closingPanels:g.closingPanels,
        glassVersion:g.glassVersion,glassChanges:g.glassChanges,livestock:g.livestock,raids:g.raids?.shared,
        shelter:g.mode==='survival'?g.shelter||[]:undefined}
      for(const key of refs)this.body[key]=g[key]||{}
    }else{
      const b=this.body
      const other=this.games.values().next().value
      if(old){
        const arriving=normalize(structuredClone(old))
        adoptRoomClock(arriving,other?.clock??g.clock)
        migrate(b,arriving,g.raids,other)
      }
      for(const key of stores)Object.assign(b[key],select(g[key],crew))
      if(other){
        adoptRoomClock(g,other.clock)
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
    // Only current links belong to a player. Keep journals, history and
    // handover events on the host, out of personal and shared checkpoints.
    this.#applyHousehold(role,g)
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
    g.roadSeat=role
    if(this.markets!==null&&g.seatId===role&&g.mode!=='horde'&&verifiedCounterOwner(g)){
      check(!entry||entry.seat===role)
      this.markets??=g.trades??{}
      this.body.trades=this.body.roomTrades=g.trades=this.markets
      check(attachCounterSeat(g,this,role))
      if(entry)restoreCounterJournal(g,{seed:g.seed,mode:g.mode,nonce:g.nonce,trades:g.trades,
        stats:g.stats,counterJournal:entry.journal},role,this.#orders[role])
      attachRoomOrders(g,this.#orders,role)
    }else check(!this.markets)
    g.roadOccupied=id=>{
      for(const player of this.games.values())if(player.board?.id===id||player.rideBoard?.id===id||
        player.partner?.ride===id||player.partner?.board?.id===id||player!==g&&player.roadWork?.plan.v.id===id)return true
      return false
    }
    g.passengerOf=id=>{
      for(const [r,player] of this.games)if(player.passenger===id)return r
    }
    g.releaseRider=(v,door,apart)=>{
      const rider=this.games.get(g.passengerOf(v.id))
      if(rider)disembark(rider,!door,door,apart)
    }
    g.passenger=null
    const reach=g.canReachCar.bind(g)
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
      if(g.dead||g.health<=0||g.driving||g.flight||g.pilot||g.helm||g.board||g.air||g.interaction||g.descent||g.trainTrip)return false
      const nearby=[]
      for(const peer of this.games.values()){
        if(peer===g||peer.dead||!peer.driving||requested!==undefined&&peer.driving!==requested)continue
        const v=b.vehicles[peer.driving]
        // Use the original range, garage and line-of-sight checks. Only
        // the occupied-driver restriction differs for a passenger.
        if(!v||v.parked||v.tumble||!stopped(v)||!reach(v)||g.passengerOf(v.id))continue
        if(coachPlan(v).single||peer.partner?.ride===v.id)continue
        nearby.push({peer,v})
      }
      if(nearby.length>1)nearby.sort((a,b)=>compareSeats(g,a.v,b.v))
      for(const {peer,v} of nearby){
        const resume=(!peer.board||peer.board.side!==g.rideBoard?.side)&&reenter(g,v,g.rideBoard)
        const route=resume||entryRoute(g,v,g,true,peer.board)
        if(!route)continue
        g.rideBoard=resume||passengerBoard(g,v,false,peer.board,route)
        g.passenger=v.id
        cancelField(g);g.melee.reset(g)
        g.crouch=g.sprint=g.torch=false
        g.vertical=g.volume=0;g.camYaw=resume?(resume.returnYaw??resume.camYaw):v.yaw
        followDriver(g,v)
        if(hasSidecar(v))vehicleContact(g,v,'mountBike',6)
        else if(!g.rideBoard)vehicleContact(g,v,'carOpen',10)
        g.message('Riding as passenger · Wait for a stop before getting out')
        return true
      }
      if(nearby.length)g.message('No clear route to the passenger seat')
      return false
    }
    const remove=g.removeBuild.bind(g)
    g.removeBuild=(obj,reclaim,instigator)=>b.structures.includes(obj)&&remove(obj,reclaim,instigator)
    const add=g.addDrop.bind(g)
    g.addDrop=(p,kind,ref,...rest)=>{
      if(ref&&b.drops.some(d=>d.id==='drop/'+ref))return
      return add(p,kind,ref,...rest)
    }
    const spawn=g.readyAtSpawn.bind(g)
    g.readyAtSpawn=(...args)=>{
      const car=arrival?.car
      if(car&&dist2(g.p,car.p)<1&&g.space.get(car.p)){
        // Another seat may have moved the same generated car far away.
        // Always release by the saved location, never at that remote car.
        const current=g.vehicles[car.id]
        parkSurvivors(g,g,current&&dist2(g.p,current.p)<1?current:car,arrival.crew)
      }
      spawn(...args)
      companion(g,role)
      if(arrival){unpackMail(g);arrival=null}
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
      if(g.pilot?.type==='kestrel')moving.set(g.pilot,g)
      for(const v of g.rolling.values())moving.set(v,g)
      for(const bike of g.fallingBikes)moving.set(bike,g)
    }
    if(moving.size)for(const g of this.games.values())for(const [object,owner] of moving){
      if(g===owner)continue
      if(object.type==='kestrel'){
        if(!g.space.repositionRotor(object)){this.indexes.get(g)();break}
        continue
      }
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
      parkCar(v)
      g.driving=g.board=null
      g.p=releasePosition(g,v)
      for(const rider of this.games.values())if(rider.passenger===v.id)disembark(rider,true,null,g.p)
    }
    if(g.pilot){parkPlane(g.pilot);g.pilot=null;g.reindex()}
  }
  restoreDepartedOrders(role,shared){
    check(validSeat(role))
    const previous=departedCounterOrders(this,role,shared)
    if(previous===null)delete this.#orders[role]
    else if(previous!==undefined)this.#orders[role]=previous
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
    if(g.dead||g.health<=0)delete this.#orders[role]
    delete g.householdResume
    delete g.householdDispatch
    clearGuide(g)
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
    if(this.body.roomCamp)shared.roomCamp=this.body.roomCamp
    if(this.body.roomTrades){
      shared.roomTrades=this.body.roomTrades
      shared.roomOrders={...this.#orders}
      for(const [role,player] of this.games)if(player.dead||player.health<=0)delete shared.roomOrders[role]
    }
    for(const key of worldKeys)if(raw[key]!==undefined)shared[key]=raw[key]
    if(shared.roomTrades)delete shared.trades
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
      if(b?.pickup&&copy.vehicles[b.id])parkPickup(b,copy.vehicles[b.id])
      if(actor.driving&&g.vehicles[actor.driving]){
        copy.vehicles[actor.driving]??=structuredClone(g.vehicles[actor.driving])
        parkCar(copy.vehicles[actor.driving])
      }
      const v=copy.planes?.find(p=>p.id===actor.pilot?.id)
      if(v)parkPlane(v)
    }
    return copy
  }
  checkpoint(role,shared){
    const row=this.#capture(role,shared)
    restoreState(this.settings,row.personal,row.shared,role)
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
      if(this.body.roomTrades){
        delete personal.trades
        const journal=seatCounterBook(g)
        const issued=this.#orders[role]
        if(issued?.version===2)personal.roomTradeSeat=role
        if(journal)personal.roomCounter={seat:role,journal,checkouts:issued.purchases.length}
      }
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
      if(g.driving){
        const v=g.vehicles[g.driving]
        parkSurvivors(g,personal,v,personal.partner?.ride===v.id)
      }
      if(g.passenger)personal.p=releasePosition(g,g.vehicles[g.passenger],true)
      if(g.pilot)returnPilot(personal,copy.planes.find(p=>p.id===g.pilot.id),g.pilot.crew)
      if(g.helm){
        const exit=shorePoint(g)
        personal.p=exit.p.slice()
        if(!g.helmSeat&&g.helm.crew&&personal.partner)shoreCompanion(g,exit,personal.partner)
      }
    }
    return {personal,shared:copy}
  }
}
