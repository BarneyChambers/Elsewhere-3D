import {guideFrame,receiveGuide} from './world-depth/arc/client/places.js'
import {dist2,facing} from './geo.js'
import {MovementHistory} from './prediction.js'
import {boatChannel,readBoatChannel} from './boats/channel.js'
import {FleetReplica} from './boats/replica.js'
import {driveState} from './vehicle-replay.js'
import {makeAnimal,species} from './habitats.js'
import {encodeHorde,readHorde,decodeHorde} from './horde-wire.js'
import {currentCall,hearCall} from './pursuit-cues.js'
import {crewChanged} from './crew/passbook.js'
import {actorFields,packFields,optionalPack,validateFrame,applyFields} from './frame-contract.js'
import {openSource,pendingPanel} from './server-actions.js'
import {receiveRoadPose} from './road-recovery.js'
import {forecourtRows,readService} from './forecourt/channel.js'
import {impactFrame,receiveImpacts} from './incoming-hit.js'
import {appearanceCode,readAppearance} from './wardrobe/gameplay.js'
import {humanWear,readHumanWear} from './dna-format.mjs'
import {showerRunning} from './shower.js'
import {sendLetter,readLetter} from './papers.js'
import {nearbyDoors} from './pocket-doors.js'
import {cleanOptics} from './weapon-design.js'
import {recordShots,reconcileShots} from './shot-network.js'
import {recordMount,receiveMount} from './mount-wire.js'
import {raidDrop,raidNotice,raidRows,receiveRaids,receiveStreetCar,streetRow} from './raid-channel.js'

// Generate geometry and rigs independently. Only simulation results cross
// the wire. A channel is a replacement within the current area of interest.
// Refresh all channels periodically to correct failed client predictions.
const round=n=>Math.round(n*1000)/1000
const point=p=>[round(p[0]),round(p[1])]
const practiceFields=['skills','stats']
const characterFields=practiceFields.concat('wellbeing mission deck alarm notes records homePin sightings fieldNotes salvaged'.split(' '))
const journalFields=['tradeskills','garments','shelter','livestock','trailPack','keepsakes','localStories','trailBoxes','postRun','shopping','roadReturn','floorSupply','unlit']
const encode=new TextEncoder()
const wireBytes=value=>typeof Buffer==='function'?Buffer.byteLength(value):encode.encode(value).length
const occupancy=new WeakSet()
const near=(p,r)=>a=>dist2(p,a.p)<=r*r
function nearest(p,rows,n){
  if(rows.length<=n)return rows
  return rows.sort((a,b)=>dist2(a.p,p)-dist2(b.p,p)).slice(0,n)
}
function select(g,fields){
  const result={}
  for(const k of fields)if(g[k]!==undefined)result[k]=g[k]
  return result
}
function wildlife(g){
  return g.wildlife.animals.filter(near(g.p,162)).slice(0,32).map(a=>[
    a.id,a.kind,...point(a.p),round(a.y),round(a.yaw),round(a.pitch),round(a.bank),round(a.air),
    a.action,round(a.phase),round(a.speed),a.group,a.down??null,a.alert||0,a.feeding||false,
    a.sector??null,a.family?[a.family,a.size]:null])
}
function animals(g,rows){
  const current=new Map(g.wildlife.animals.map(a=>[a.id,a]))
  g.wildlife.animals=rows.map(([id,kind,x,z,y,yaw,pitch,bank,air,action,phase,speed,group,down,alert,feeding,sector,family])=>{
    const p=[x,z],a=current.get(id)||makeAnimal(kind,p,y,id,group)
    if(action!==a.action){a.last=a.action;a.previous=a.phase;a.blend=1}
    else a.blend=Math.max(0,a.blend-.5)
    Object.assign(a,{p,y,yaw,pitch,bank,air,action,phase,speed,down,alert,feeding,sector})
    if(family){
      a.family=family[0];a.size=family[1]
      a.radius=species[kind].radius*a.size
      a.tint=a.family.tint.slice()
    }
    return a
  })
}

// A well-travelled room can have more orders than fit in one frame.
// Send the nearest posted changes first, including a sold-out last item.
// The welcome checkpoint carries the full public board for solo copies.
function postedPrices(g){
  if(!g.trades||!Object.keys(g.trades).length)return {}
  const seen=new Set()
  const changed=g.space.nearby(g.p,'containers',580).filter(f=>{
    if(!f.counter||seen.has(f.id)||g.trades[f.id]?.day!==g.day)return false
    seen.add(f.id)
    return true
  })
  return Object.fromEntries(nearest(g.p,changed,32).map(f=>[f.id,g.trades[f.id]]))
}

// Private containers stay in reach. Include the public belongings of a
// visible infected so that a solo copy has the exact remaining reward.
// Null clears an emptied or predicted drop.
function stock(g,source,drops=[]){
  const ids=new Set()
  if(source)ids.add(source.id)
  // Keep the owner's pack available for a solo export even with its
  // panel closed. Other players' crew can share this cache dictionary.
  const crew=g.partner?.id
  if(g.partner?.joined&&crew?.startsWith('crew/')&&(!g.seatId||crew.endsWith('/'+g.seatId)))ids.add(crew)
  for(const boot of g.nearbyBoots())if(ids.size<32)ids.add(boot.id)
  const room=g.space.room(g.p,g.y)
  for(const list of [g.drops,g.structures,g.space.nearby(g.p,'containers',7,room)]){
    for(const f of list)if(dist2(g.p,f.p)<49&&ids.size<32)ids.add(f.id)
  }
  for(const d of drops)if(d.outfit||raidDrop(d)||g.storedFabrics[d.id])ids.add(d.id)
  return Array.from(ids,id=>{
    const row=[id,g.cache[id]??null,g.storedExpiry[id]??null,
      g.harvest.regrowth[id]??null,g.fridges[id]??null,g.finishedShelves[id]??null]
    const orders=g.parcelOrders?.[id]
    if(g.storedFabrics[id]||orders)row.push(g.storedFabrics[id]??null)
    if(orders)row.push(orders)
    return row
  })
}

// Empty lists matter when a reader returns a letter to the shelf. Only
// original copies carry a lead. Keep the existing six to eight stock
// columns readable by older clients and charge the companion field to
// the same page and delta as its bag.
const paperField=',"exchangePapers":'
const originals=(g,id)=>id.endsWith('/exchange')?g.exchangePapers[id]??[]:null

// Each stock row replaces one whole container. A crowded camp can exceed
// the channel budget, so remember rows already sent until the next baseline.
// Keep the open container first and never split its bag from its dyes.
function stockPage(g,rows,context,full,panel,limit){
  const previous=full?null:context.stockRows
  const sent=context.stockRows=new Map(),page=[]
  let room=limit-1,hasPapers=false
  for(const row of rows){
    const id=row[0],papers=originals(g,id)
    const value=JSON.stringify(row)+(papers?JSON.stringify({[id]:papers}):'')
    if(id!==panel?.data.id&&previous?.get(id)===value){
      sent.set(id,value)
      continue
    }
    const bytes=wireBytes(value)+1+(papers&&!hasPapers?paperField.length:0)
    if(bytes>room){
      if(bytes>=limit)continue
      break
    }
    room-=bytes
    if(papers)hasPapers=true
    sent.set(id,value)
    page.push(row)
  }
  return page
}

// Use fixed-width rows for moving street actors. Crashed cars leave this
// channel and enter the persistent fleet in the same simulation step.
function streets(g,batch){
  const shared=batch&&(batch.streetRows??=new WeakMap())
  const rows=(pool,r,n)=>nearest(g.p,[...pool.values()].filter(near(g.p,r)),n).map(v=>{
    const cached=shared?.get(v)
    if(cached)return cached
    const row=streetRow(v)
    shared?.set(v,row)
    return row
  })
  return [rows(g.traffic.cars,180,48),rows(g.traffic.people,125,64)]
}
function receiveStreets(g,[cars,people]){
  const roads=g.traffic
  const vehicles=new Set(),walkers=new Set()
  let rebuild=false
  for(const row of cars){
    const id=row[0]
    if(g.vehicles[id])continue
    vehicles.add(id)
    if(receiveStreetCar(g,row))rebuild=true
  }
  for(const id of roads.cars.keys())if(!vehicles.has(id)){
    roads.cars.delete(id)
    rebuild=true
  }
  for(const [id,x,z,y,yaw,v,travel,seed,attire] of people){
    walkers.add(id)
    const old=roads.people.get(id)
    const a=old||{id,walk:true,seed}
    if(old)roads.frames.set(a,{out:Object.create(a),p:a.p,y:a.y,yaw:a.yaw,travel:a.travel,t:-1})
    Object.assign(a,{p:[x,z],u:facing(yaw),y,yaw,v,travel,attire:attire??undefined})
    if(!old)roads.people.set(id,a)
  }
  for(const id of roads.people.keys())if(!walkers.has(id))roads.people.delete(id)
  roads.acc=0
  return rebuild
}

function transport(g,batch){
  const driversByVehicle=batch?.drivers
  const fleets=batch&&(batch.fleets??=new WeakMap())
  let fleet=fleets?.get(g.vehicles)
  if(!fleet){
    fleet=Object.values(g.vehicles)
    fleets?.set(g.vehicles,fleet)
  }
  const cars=[],trailers=[],planes=[],drivers={}
  // An exit pose needs its physical car even after the seat is free.
  // A new mode can interrupt that pose before the next animation tick.
  const board=g.board&&g.vehicles[g.board.id]?g.board:null
  const rideBoard=!board&&!g.driving&&!g.pilot&&!g.helm&&!g.flight&&!g.dead&&
    g.rideBoard&&g.vehicles[g.rideBoard.id]?g.rideBoard:null
  const active=g.driving||g.passenger||board?.id||rideBoard?.id
  for(const v of fleet){
    const distance=dist2(g.p,v.p)
    // A returning observer regenerates the hangar before seeing the
    // driver. Include moved service vehicles while their home is loaded
    // so the vacated bay never offers a second copy.
    const bay=v.military&&v.modified&&g.space.sectors.has(v.owner)
    if(distance>235**2&&v.id!==active&&!bay)continue
    const seat=driversByVehicle?driversByVehicle.get(v.id):g.driverOf?.(v.id)
    if(seat)drivers[v.id]=seat
    if(!seat&&v.id!==active&&(!v.modified&&v.generated&&distance>6**2||distance>215**2&&!g.space.sectors.has(v.owner)))continue
    // Time trials contain historical position traces unrelated to live motion.
    const {runs,...state}=v
    cars.push(state)
  }
  const tow=g.vehicles[g.driving||g.passenger]?.tow
  const linked=tow&&g.caravans[tow]
  for(const t of Object.values(g.caravans))if(t!==linked&&(t.modified||t.puller||!t.generated))trailers.push(t)
  for(const p of g.planes.values())if(p.modified&&p!==g.pilot)planes.push(p)
  const aircraft=g.pilot?[g.pilot,...nearest(g.p,planes,7)]:nearest(g.p,planes,8)
  const pilots={}
  for(const p of aircraft){
    const seat=driversByVehicle?driversByVehicle.get(p.id):g.driverOf?.(p.id)
    if(seat)pilots[p.id]=seat
  }
  const occupied=cars.filter(v=>drivers[v.id]||v.id===active)
  const parked=cars.filter(v=>!drivers[v.id]&&v.id!==active)
  const cabin=batch?.cabins?.get(g.driving||g.passenger)
  const motion=g.driving?(cabin?{...cabin,input:undefined}:driveState(g)):cabin
  return {cars:occupied.concat(nearest(g.p,parked,Math.max(0,48-occupied.length))),
    trailers:linked?[linked,...nearest(g.p,trailers,15)]:nearest(g.p,trailers,16),
    planes:aircraft,drivers,...Object.keys(pilots).length&&{pilots},pilot:g.pilot?.id??null,
    motion,
    driving:g.driving,passenger:g.passenger??null,board,...rideBoard&&{rideBoard}}
}

// Reserve headroom for the WebSocket envelope and the peer's motion sample.
// Limits are per channel so a large diary or long vehicle history cannot
// prevent corrections for movement or inventory. Dynamic lists are near-first.
export function makeFrame(g,context={},batch){
  return buildFrame(g,context,batch)
}

// The worker sends immediately. Reuse the JSON bytes already produced for
// quota and delta checks. Effect rows stay editable until recordShots has
// attached projectile serials. Every joined value comes from JSON.stringify.
export function encodeFrame(g,context={},batch){
  const channels=[]
  const frame=buildFrame(g,context,batch,channels)
  return {seq:frame.seq,raw:JSON.stringify(frame).slice(0,-1)+channels.join('')+'}'}
}

// A rejected prediction leaves the authoritative bag unchanged. Invalidate
// the affected container in both the normal and paged change detectors.
// Other commands must not restart a large stock transfer on every input.
export function refreshAfterAction(context,{cmd,kind,source,k}){
  if(cmd==='shot'||!context.previous)return
  if(cmd==='crewWait'||cmd==='crewMeet'||cmd==='contactAction'){
    delete context.previous.partner
    context.crewPending=true
  }
  if(cmd==='crewWait'||cmd==='crewMeet')return
  delete context.previous.shopping
  if(cmd==='shopping')return
  if(cmd==='buy'||cmd==='buyList'||cmd==='sell'){
    delete context.previous.trades
    delete context.previous.stats
  }
  if(cmd==='counterParts'||cmd==='bay')delete context.previous.forecourts
  // Replace predicted training alongside the authoritative pack, even
  // when the host rejected this survivor's first craft at a closed station.
  if(cmd==='make'||cmd==='batch'||cmd==='assemble'||cmd==='reclaim'||
    (cmd==='use'||cmd==='pack'&&kind==='use')&&(k==='rag'||k==='flask')){
    for(const key of practiceFields)delete context.previous[key]
  }
  delete context.previous.floorSupply
  delete context.previous.unlit
  for(const key of ['pack','stock','doors','transport','drops','appearance'])delete context.previous[key]
  // Take all in Vicinity spans containers. Loot panels and direct
  // stack actions both name just one source.
  if(cmd==='pack'&&kind==='all')delete context.stockRows
  else if(source)context.stockRows?.delete(source)
}

function buildFrame(g,context,batch,channels){
  const seq=context.seq=(context.seq||0)+1
  const previous=context.previous??={}
  const full=seq%16===1
  let available=240*1024
  const frame={seq,p:point(g.p),y:round(g.y),yaw:round(g.yaw),speed:round(g.speed),velocity:point(g.velocity),
    time:round(g.time),clock:round(g.clock),dead:!!g.dead,actor:select(g,actorFields),
    pressure:[g.horde.count,g.horde.alerted,g.horde.nearest,g.horde.pressure,g.horde.tangle]}
  const impacts=impactFrame(g,context,full)
  if(impacts)frame.impacts=impacts
  const channel=(key,data,limit=12000,always=false,attachment='')=>{
    const value=JSON.stringify(data)
    const stamp=attachment?value+attachment:value
    if(value===undefined||!full&&!always&&previous[key]===stamp)return
    if(stamp.length>limit)return false
    const bytes=wireBytes(stamp)
    if(bytes>available||key==='stock'&&bytes>limit)return false
    available-=bytes
    previous[key]=stamp
    // The worker serializes the payload before the next step. Isolated
    // callers still need a point-in-time copy when retaining frames.
    if(channels&&key!=='effects')channels.push(',',JSON.stringify(key),':',value)
    else frame[key]=batch?data:JSON.parse(value)
    return true
  }
  const guide=guideFrame(g)
  if(guide)channel('campGuide',guide,4096,true)
  // Prioritise the response to an explicit companion order over scenery
  // in busy rooms. In all other frames retain the ordinary actor cadence.
  const priorityCrew=context.crewPending&&(full||seq%2===0)
  if(priorityCrew){
    channel('partner',g.partner?{...g.partner,trail:[]}:null,24000)
    delete context.crewPending
  }
  const source=openSource(g),panel=pendingPanel(g)
  if(panel)frame.panel=panel
  const drops=nearest(g.p,g.drops.filter(near(g.p,115)),56)
  function sendStock(){
    const send=(list,always)=>{
      let papers
      for(const [id] of list){
        const ids=originals(g,id)
        if(ids)(papers??={})[id]=ids.slice()
      }
      const sent=channel('stock',list,22000,always,papers?paperField+JSON.stringify(papers):'')
      if(sent&&papers)frame.exchangePapers=papers
      return sent
    }
    const rows=stock(g,source,drops)
    if(send(rows,!!panel)!==false){
      if(context.stockRows)delete context.stockRows
      return
    }
    const page=stockPage(g,rows,context,full,panel,Math.min(22000,available))
    if(page.length)send(page,true)
  }
  if(source)sendStock()
  // Only the tap and expiry cross the wire. A missing value also
  // cancels a predicted activation rejected by the host.
  if(showerRunning(g))frame.shower={id:g.shower.id,until:round(g.shower.until)}
  // Only the thrower gets a marker. The room-wide AI hearing list also
  // contains distant players' locations and never goes into a frame.
  const own=g.roomLures?.own
  if(own&&(full||own.at(-1)?.until>g.time||previous.lures!=='[]')){
    const alarms=[]
    for(const e of own){
      const until=Math.min(frame.time+8,round(e.until))
      if(until>frame.time)alarms.push([point(e.p),round(e.y),until])
    }
    channel('lures',alarms)
  }
  // Always correct occupied helms, including a rejected start at a pier.
  // A stationary authoritative hull can still have pending local inputs.
  if(g.boats.size||previous.fleet)channel('fleet',boatChannel(g,batch),60000,!!g.helm)
  // Reserve mode changes before the journal or the scenery. Nearby
  // traffic can exceed the transport allowance on a crowded street.
  // Keep a correction for the local car, its trailer or the aircraft.
  channel('flight',g.flight??null)
  const vehicles=transport(g,batch)
  if(channel('transport',vehicles,75000)===false){
    const id=vehicles.driving||vehicles.passenger||vehicles.board?.id||vehicles.rideBoard?.id
    const near=nearest(g.p,vehicles.cars.filter(v=>v.id!==id),16)
    const planes=vehicles.planes.filter(p=>p.id===vehicles.pilot)
    const local=vehicles.cars.filter(v=>v.id===id)
    for(const cars of [local.concat(near),local]){
      const drivers={}
      for(const v of cars)if(vehicles.drivers[v.id])drivers[v.id]=vehicles.drivers[v.id]
      const trailers=vehicles.trailers.filter(t=>cars.some(v=>v.tow===t.id))
      if(channel('transport',{...vehicles,cars,drivers,trailers,planes,pilots:undefined,partial:true},75000)!==false)break
    }
  }
  recordMount(g,context,batch,channel)
  // Send the moving target and driver together, even when distant scenery
  // updates are thinned. Also send the first empty row after a dismount.
  const chase=g.traffic.cars.size>0
  if(chase||context.chase||full||!batch?.dense||seq%2===0)channel('traffic',streets(g,batch),24000)
  context.chase=chase
  if(g.raids&&g.mode==='survival'&&(full||g.raids.actors.size||g.raids.notice||previous.raids))
    channel('raids',[raidRows(g,g.p),raidNotice(g,g.raids.notice,g.raids.glance)],16000)
  channel('pack',select(g,packFields),22000)
  if(full||seq%5===0||previous.trades===undefined)channel('trades',postedPrices(g),24000)
  const bays=forecourtRows(g)
  if(bays.length||previous.forecourts||full)channel('forecourts',bays,5200)
  // Keep the complete preference map out of routine ammo updates.
  channel('gunOptics',g.gunOptics)
  channel('appearance',appearanceCode(g.wardrobe),65536)
  if(g.human)channel('humanWear',humanWear(g.humanState))
  // These actions spend materials. Reconcile the journal and pack together,
  // including clearing a released shelter or a rejected predicted claim.
  for(const key of journalFields)channel(key,g[key]??null,36000)
  // Stubs are replaced as a set only on completed journeys. A rejected
  // packet must leave the change eligible for the next delta.
  if((full||context.tickets!==g.tickets)&&channel('tickets',g.tickets??null,36000)!==false)
    context.tickets=g.tickets
  // An acknowledgement can be lost after payment. Report the server's
  // actual landing only on full refreshes, beside its receipts.
  if(full&&g.tickets?.length)channel('arrival',{town:g.town,centre:g.centre},1600)
  channel('structures',nearest(g.p,g.structures.filter(near(g.p,220)),128),44000)
  channel('broken',Object.keys(g.brokenPanes))
  channel('doors',nearest(g.p,nearbyDoors(g.space,g,54),88).map(d=>{
    const row=[d.id,g.space.open.has(d.id)],timer=g.doorTimers[d.id]
    // A sliding panel's occupied span changes throughout its travel.
    // Share only active motion, in the same clock as the actor snapshot.
    if(d.pocket&&timer&&timer.until>g.time)row.push(timer.from,timer.until,timer.length)
    // A latch can weaken several times before the open bit changes.
    // The optional last entry leaves the two old row shapes intact.
    const hits=g.doorDamage[d.id]
    if(Number.isSafeInteger(hits)&&hits>0)row.push(Math.min(4,hits))
    return row
  }))
  channel('drops',drops,21000)
  if(!source)sendStock()
  encodeHorde(g,frame,context)
  const call=currentCall(g,g.p,context.call)
  if(call){frame.call=call.row.slice();context.call=call}
  channel('weather',[g.weatherFlow,g.climateControl??null])
  if(full||seq%2===0){
    channel('wildlife',wildlife(g),26000)
    if(!priorityCrew)channel('partner',g.partner?{...g.partner,trail:[]}:null,24000)
  }
  if(full||seq%5===0){
    // Keep the complete personal collection on the slower cadence of
    // the other logs, even for readers with a full legacy journal.
    channel('finds',g.finds.map(sendLetter),65536)
    for(const k of characterFields)channel(k,g[k]??null)
    channel('effects',g.effects.snapshot())
  }else for(const k of practiceFields)if(!Object.hasOwn(previous,k))channel(k,g[k]??null)
  const message=g.messages.at(-1)
  if(g.roadWork&&g.gesture?.road&&!g.dead&&!g.driving&&!g.passenger)
    frame.roadPose=round(Math.max(.01,g.roadWork.poseEnd-g.roadWork.elapsed))
  if(message&&message!==context.message&&message.until>g.time){
    context.message=message
    frame.notice=message.text
  }
  recordShots(g,frame,context,batch)
  return frame
}

function receiveTransport(g,t){
  let rebuild=false
  const drivers=t.drivers
  g.aircrew=t.pilots?new Set(Object.values(t.pilots)):null
  g.driverOf=id=>drivers[id]||t.pilots?.[id]||g.boatDriver?.(id)||null
  if(!occupancy.has(g)){
    occupancy.add(g)
    const reachable=g.canReachCar.bind(g)
    g.canReachSeat=reachable
    g.canReachCar=v=>!!v&&(!g.driverOf(v.id)||v.id===g.driving)&&reachable(v)
  }
  const seen=new Set(t.cars.map(v=>v.id))
  if(!t.partial)for(const v of Object.values(g.vehicles)){
    if(v.id.startsWith('explore/car/')&&!seen.has(v.id)&&dist2(g.p,v.p)<195**2){
      delete g.vehicles[v.id];rebuild=true
    }
  }
  for(const data of t.cars){
    if(g.traffic.cars.delete(data.id))rebuild=true
    const old=g.vehicles[data.id]
    if(!old){g.vehicles[data.id]=data;rebuild=true;continue}
    // Preserve references held by the renderer, a boot panel and collision
    // decks. Clearing obsolete keys also releases a previous tow or rollover.
    const moved=dist2(old.p,data.p)>.000001||Math.abs(old.yaw-data.yaw)>.0001||old.tip!==data.tip
    const changed=!!old.tumble!==!!data.tumble||!!old.tow!==!!data.tow
    for(const key of Object.keys(old))if(key!=='runs'&&!Object.hasOwn(data,key))delete old[key]
    Object.assign(old,data)
    if(changed||moved&&g.space.decks.has(old.id)!==!!g.space.get(old.p))rebuild=true
    else if(moved)g.space.reposition(old)
  }
  for(const t1 of t.trailers){
    const old=g.caravans[t1.id]
    if(!old){g.caravans[t1.id]=t1;rebuild=true}
    else{
      if(!Object.hasOwn(t1,'puller'))delete old.puller
      Object.assign(old,t1)
      g.space.reposition(old)
    }
  }
  for(const plane of t.planes){
    const old=g.planes.get(plane.id)
    plane.u=facing(plane.yaw)
    if(plane.id!==t.pilot){
      if(plane.type==='kestrel'){
        if(!g.space.repositionRotor(plane))rebuild=true
      }else if(!old||dist2(old.p,plane.p)>.05)rebuild=true
    }
    g.planes.set(plane.id,plane)
  }
  if((g.pilot?.id??null)!==t.pilot)rebuild=true
  g.pilot=t.pilot?g.planes.get(t.pilot):null
  if(g.driving!==t.driving||(g.passenger??null)!==t.passenger){
    g.driving=t.driving
    g.passenger=t.passenger
    g.board=null;g.roadClock=null
    g.interaction=g.seat=g.evading=g.vault=null
    g.crouch=g.sprint=g.focus=g.firstPerson=false
    rebuild=true
  }
  g.board=t.passenger?null:t.board
  g.rideBoard=t.rideBoard||null
  return rebuild
}

function receiveStock(g,rows,papers){
  let changed=false
  for(const [id,bag,dates,regrowth,fridge,shelf,fabrics,orders] of rows){
    if(id.endsWith('/exchange')){
      // Older hosts lack this channel. Retire known papers as they leave,
      // without ever granting a new original for an ordinary deposit.
      const left=papers?.[id]??g.exchangePapers[id]?.filter(k=>bag?.[k])
      if(left?.length)g.exchangePapers[id]=left
      else delete g.exchangePapers[id]
    }
    if(g.parcelOrders||orders){
      g.parcelOrders??={}
      if(JSON.stringify(g.parcelOrders[id])!==JSON.stringify(orders))changed=true
      if(orders)g.parcelOrders[id]=orders
      else delete g.parcelOrders[id]
    }
    if(JSON.stringify(g.cache[id]??null)!==JSON.stringify(bag)||
      g.storedFabrics[id]!==fabrics&&JSON.stringify(g.storedFabrics[id]??null)!==JSON.stringify(fabrics??null))changed=true
    for(const [entries,data] of [[g.cache,bag],[g.storedExpiry,dates],[g.harvest.regrowth,regrowth],
      [g.fridges,fridge],[g.finishedShelves,shelf],[g.storedFabrics,fabrics]]){
      if(data==null)delete entries[id]
      else entries[id]=data
    }
  }
  return changed
}
export function applyFrame(g,f,context={}){
  if(!f||!Number.isSafeInteger(f.seq)||f.seq<=(context.last||0))return false
  const fleet=readBoatChannel(g,f)
  if(fleet===false)return false
  validateFrame(f,g)
  const condition=f.humanWear!==undefined&&readHumanWear(f.humanWear)
  if(f.humanWear!==undefined&&(!condition||!g.human))return false
  const crowd=f.hordeDelta!==undefined&&readHorde(f,context)
  const changed=Object.hasOwn(f,'appearance')&&f.appearance!==appearanceCode(g.wardrobe)
  const wardrobe=changed&&readAppearance(f.appearance,true)
  const first=!context.last
  context.last=f.seq
  let refresh=false,rebuild=false
  const wasDriving=g.driving,wasPassenger=g.passenger,wasHelm=g.helm,wasSeat=g.helmSeat
  if(f.transport)rebuild=receiveTransport(g,f.transport)
  if(fleet){
    const replica=context.fleet??=new FleetReplica(g)
    rebuild=replica.receive(g,f,fleet,first)||rebuild
  }
  if(f.traffic)rebuild=receiveStreets(g,f.traffic)||rebuild
  const reset=first||wasDriving!==g.driving||wasPassenger!==g.passenger||wasHelm!==g.helm||wasSeat!==g.helmSeat
  const localCrouch=g.crouch
  applyFields(g,f.actor,actorFields)
  if(condition)g.humanState=condition
  if(context.pendingCrouch&&!f.dead&&!g.driving&&!g.helm)g.crouch=localCrouch
  const prediction=context.prediction??=new MovementHistory()
  if(!g.driving&&!g.helm)prediction.reconcile(g,f,context.ack??0,context.held,reset)
  g.clock=f.clock;g.time=f.time
  receiveImpacts(g,f.impacts,first)
  if(f.lures){
    const cues=g.horde.confirmedLures=f.lures.map(([p,y,until])=>({p:p.slice(),y,until}))
    const last=cues.at(-1),old=g.lure
    // Sound schedules the next ring by object identity. A periodic full
    // frame must not restart its timer while the same alarm is ringing.
    if(!old||!last||last.until!==old.until||last.y!==old.y||dist2(last.p,old.p)!==0)
      g.lure=last??null
  }
  if(f.raids)receiveRaids(g,f.raids,f.time)
  const fixture=f.shower&&g.space.nearby(g.p,'fixtures',12,g.space.room(g.p,g.y)).find(v=>
    v.type==='shower'&&v.id===f.shower.id)
  g.shower=fixture?{id:fixture.id,room:fixture.room,until:f.shower.until}:null
  if(f.dead&&!g.dead)g.die()
  if(f.pack){
    const fabrics=g.fabrics
    refresh=g.loan!==f.pack.loan||g.loanCount!==f.pack.loanCount||g.testKit!==f.pack.testKit||
      JSON.stringify(g.bag)!==JSON.stringify(f.pack.bag)||JSON.stringify(g.equip)!==JSON.stringify(f.pack.equip)||
      JSON.stringify(g.actionBar)!==JSON.stringify(f.pack.actionBar)||
      JSON.stringify(g.prepared)!==JSON.stringify(f.pack.prepared)
    // Replace predicted rack assignments and crafted counts. A missing
    // optional field means this survivor has no such record at the host.
    for(const key of optionalPack)if(!Object.hasOwn(f.pack,key))delete g[key]
    applyFields(g,f.pack,packFields)
    if(fabrics!==g.fabrics){
      if(JSON.stringify(fabrics)===JSON.stringify(g.fabrics))g.fabrics=fabrics
      else refresh=true
    }
  }
  if(f.gunOptics){
    const optics=cleanOptics(f.gunOptics)
    const keys=Object.keys(optics)
    if(keys.length!==Object.keys(g.gunOptics).length||keys.some(id=>g.gunOptics[id]!==optics[id])){
      g.gunOptics=optics
      refresh=true
    }
  }
  if(changed){
    if(wardrobe)g.wardrobe=wardrobe
    else delete g.wardrobe
    refresh=true
  }
  if(f.structures){
    g.structures=g.structures.filter(b=>dist2(g.p,b.p)>220**2&&!f.structures.some(a=>a.id===b.id)).concat(f.structures)
    g.space.blocked.clear();g.space.patches.clear();g.indexBarricades()
    rebuild=true
  }
  if(f.broken){
    const broken=new Set(f.broken)
    for(const id of new Set([...Object.keys(g.brokenPanes),...broken])){
      if(!!g.brokenPanes[id]===broken.has(id))continue
      if(broken.has(id))g.brokenPanes[id]=true
      else delete g.brokenPanes[id]
      g.glassChanges.set(id.slice(0,id.lastIndexOf('@')),++g.glassVersion)
    }
  }
  if(f.doors)for(const row of f.doors){
    const [id,open,from,until,length]=row
    if(row.length===3||row.length===6)g.doorDamage[id]=row.at(-1)
    else if(Object.hasOwn(g.doorDamage,id))delete g.doorDamage[id]
    const changed=open!==g.space.open.has(id)
    if(!changed&&!length)continue
    if(open)g.space.open.add(id)
    else g.space.open.delete(id)
    g.doorTimers[id]=length?{from,to:+open,until,length}:{from:+!open,to:+open,until:g.time+.32,length:.32}
    if(changed)g.navVersion++
  }
  if(f.drops){
    const ids=new Set(f.drops.map(d=>d.id))
    // A late joiner can see belongings after the actor has left the
    // network view. The same identity cannot spawn again in a solo copy.
    if(g.mode==='survival')for(const d of f.drops)if((d.outfit||raidDrop(d))&&d.id.startsWith('drop/')){
      const id=d.id.slice(5)
      g.killed[id]??=g.clock
      delete g.injuredInfected[id]
    }
    for(const d of g.drops)if(!ids.has(d.id)&&dist2(g.p,d.p)<=115**2){
      delete g.cache[d.id];delete g.storedExpiry[d.id];delete g.storedFabrics[d.id];refresh=true
    }
    g.drops=g.drops.filter(d=>!ids.has(d.id)&&dist2(g.p,d.p)>115**2).concat(f.drops)
  }
  if(f.stock)refresh=receiveStock(g,f.stock,f.exchangePapers)||refresh
  if(f.weather){
    g.weatherFlow=f.weather[0]
    if(f.weather[1])g.climateControl=f.weather[1]
    else delete g.climateControl
    g.localWeather=null
  }
  if(crowd)decodeHorde(g,f,context,crowd)
  if(f.wildlife)animals(g,f.wildlife)
  const [count,alerted,nearest,pressure,tangle]=f.pressure
  Object.assign(g.horde,{count,alerted,nearest:nearest??Infinity,pressure,tangle})
  if(f.finds){
    const notes=f.finds.map(readLetter)
    if(JSON.stringify(g.finds)!==JSON.stringify(notes))refresh=true
    g.finds=notes
  }
  if(f.trades){
    if(Object.entries(f.trades).some(([id,v])=>JSON.stringify(g.trades[id])!==JSON.stringify(v)))refresh=true
    Object.assign(g.trades,f.trades)
  }
  for(const k of characterFields)if(Object.hasOwn(f,k)&&f[k]!=null)g[k]=f[k]
  // A first contact with an earlier host has no personal story channel.
  // Subsequent omissions are deltas and must retain confirmed readings.
  const storiesChanged=(first||Object.hasOwn(f,'localStories'))&&
    JSON.stringify(g.localStories??null)!==JSON.stringify(f.localStories??null)
  if(first&&!Object.hasOwn(f,'localStories'))delete g.localStories
  const boxesChanged=(first||Object.hasOwn(f,'trailBoxes'))&&g.trailBoxes?.revision!==f.trailBoxes?.revision
  if(first&&!Object.hasOwn(f,'trailBoxes'))delete g.trailBoxes
  const postChanged=(first||Object.hasOwn(f,'postRun'))&&g.postRun?.revision!==f.postRun?.revision
  if(first&&!Object.hasOwn(f,'postRun'))delete g.postRun
  if(first&&!Object.hasOwn(f,'roadReturn'))delete g.roadReturn
  if(first||Object.hasOwn(f,'tickets')){
    if(f.tickets==null)delete g.tickets
    else g.tickets=f.tickets
  }
  const stationUpdate=readService(g,f,context,first)
  if(receiveRoadPose(g,f.roadPose))refresh=true
  for(const k of journalFields)if(Object.hasOwn(f,k)){
    if(k==='shopping'&&JSON.stringify(g[k]??null)!==JSON.stringify(f[k]))refresh=true
    if(k==='roadReturn'&&g[k]?.id!==f[k]?.id)refresh=true
    if(f[k]==null)delete g[k]
    else g[k]=f[k]
  }
  const crewUpdate=Object.hasOwn(f,'partner')&&crewChanged(g.partner,f.partner)
  if(Object.hasOwn(f,'partner'))g.partner=f.partner
  if(Object.hasOwn(f,'flight'))g.flight=f.flight
  reconcileShots(g,f)
  receiveMount(g,f,context)
  if(rebuild)g.reindex()
  // Replay only after the matching doors, cargo, vehicles and barriers
  // have replaced the previous collision scene.
  if(g.driving||g.helm)prediction.reconcile(g,f,context.ack??0,context.held,reset)
  if(f.call)hearCall(g,f.call)
  if(f.notice&&g.messages.at(-1)?.text!==f.notice)g.message(f.notice)
  receiveGuide(g,f.campGuide)
  if(stationUpdate)context.refresh?.('forecourts')
  if(f.panel)context.panel?.(f.panel.id,f.panel.data)
  else if(storiesChanged)context.refresh?.('localStories')
  else if(boxesChanged)context.refresh?.('trailBoxes')
  else if(crewUpdate)context.refresh?.('crew')
  else if(postChanged)context.refresh?.('postRun')
  else if(refresh)context.refresh?.()
  return true
}
