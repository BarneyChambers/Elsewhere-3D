import {validGathering} from './courtyard-meeting.js'
import {validMotel} from './motel-guest.js'
import {validLocalCamp} from './world-depth/host/owner/solo-camp.js'
import {validUpperRoads} from '../Elsewhere/src/routing.js'
import {validDeposits} from './world-depth/cash/client/deposit.js'
import {validMount} from './mount-core.js'
import {validCounterJournal} from './stock/counter-binding.js'
import {validExpiry} from './food/freshness.js'
import {isBike,hasSidecar} from './cycles/catalogue.js'
import {readOrder,seedLabel} from './coach/catalogue.js'
import {validRoadLife} from './road-life.js'
import {validRaidState} from './raid-state.js'
import {validList} from './shopping.js'
import {validKeepsakes} from './souvenirs.js'
import {validStories} from './neighbourhood/records.js'
import {validBoxes} from './letterbox/records.js'
import {validDistrictStops} from './world-depth/id/client/visited.js'
import {validNotes} from './field-log.js'
import {validOccupationBook,validRecoveries} from './infected-notes.js'
import {validPhotoFrame,printLimit,validPrint} from './photo-stamp.js'
import {validFamilies} from './husbandry.js'
import {canTrade,saleProduct} from './stock/merchants.js'
import {validStudy} from './trade-school.js'
import {validPack} from './trail-library.js'
import {validGarments} from './garment-care.js'
import {accessorySlots,obstructingGear,separateLayers} from './wardrobe/loadout.js'
import {validFabrics} from './wardrobe/recovery.js'
import {validate as validateWardrobe} from './wardrobe/wardrobe.js'
import {validShelter} from './shelter-care.js'
import {defence,soundHealth,builtHealth,bracedHealth} from './camp/state.js'
import {validRack} from './camp/rack-time.js'
import {validCatchment} from './camp/rain.js'
import {validPostRun} from './relief/book.js'
import {validRules} from './world-rules.js'
import {validRunStart} from './replay-start.js'
import {gameFormat} from './saves.js'
import {freeOfSessionState} from './session-state.js'
import {validCondition} from './wellbeing.js'
import {items} from './items.js'
import {paperStories} from './papers.js'
import {validDelivery} from './stock/parcels.js'
import {usedSlots} from './packing.js'
import {guns,weapons,loanSize} from './field-kit.js'
import {opticChoices} from './weapon-design.js'
import {MAX_INFECTED} from './horde.js'
import {validSeries} from './horde-series.js'
import {knownProfile,waveLimit} from './horde-rules.js'
import {validInfectedState,validTraveller,validVault,validDescent} from './infected-save.js'
import {cars} from './car-models.js'
import {validSetup} from './tuning.js'
import {validFleet} from './boats/records.js'
import {airframes,liveries} from './airframes.js'
import {validDNA} from './dna-format.mjs'
import {validHumanSave} from './human/persistence.js'
import {outfits} from './survivor.js'
import {outfits as professions} from './professions.js'
import {lastRound} from './round-stories.js'
import {validFirstLight} from './first-light-story.js'
import {validPassbook} from './crew/passbook.js'
import {validTickets} from './passenger/stubs.js'
import {validAttire} from './wardrobe/encounters.js'
import {ownsOutfit} from './wardrobe/costume-loot.js'
import {validBar,validHeld} from './action-bar.js'
import {skies} from './climate.js'
import {seasonalCrop} from './fieldwork.js'
import {batteryMinutes,reserveBottles,stationLead,stationMinutes} from './household.js'

const record=v=>v!==null&&typeof v==='object'&&[Object.prototype,null].includes(Object.getPrototypeOf(v))
const text=v=>typeof v==='string'&&!!v.trim()
const id=v=>text(v)&&!['__proto__','prototype','constructor'].includes(v)
const occupation=v=>v===undefined||text(v)&&Object.hasOwn(professions,v)
const within=(v,min=0,max=100)=>Number.isFinite(v)&&v>=min&&v<=max
const integer=(v,min=0,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(v)&&v>=min&&v<=max
const point=p=>Array.isArray(p)&&p.length===2&&within(p[0],-(2**39),2**39)&&within(p[1],-(2**39),2**39)
const direction=u=>point(u)&&Math.abs(Math.hypot(...u)-1)<.01
const finite=(v,...keys)=>keys.every(k=>Number.isFinite(v[k]))
function check(ok,field){
  if(!ok)throw Error('Invalid survivor data for '+field+'. Try an earlier save or a different copy.')
}
function entries(v,field){
  check(record(v),field)
  return Object.entries(v)
}
function list(v,field){
  check(Array.isArray(v),field)
  return v
}

function validRound(a){
  const m=a.memory,r=a.round
  if(m!==undefined){
    if(!a.joined||!record(m)||!Object.keys(m).every(k=>['rescues','town','event'].includes(k)))return false
    if(m.rescues!==undefined&&!integer(m.rescues,1)||m.town!==undefined&&!text(m.town))return false
    if(m.event!==undefined&&!(m.event==='rescued'&&m.rescues||m.event==='travel'&&m.town))return false
  }
  if(r===undefined)return true
  if(!a.joined||!a.settled||!record(r)||!Object.hasOwn(lastRound.voices,a.outfit))return false
  if(!Object.keys(r).every(k=>['sites','read','call','ending','day'].includes(k)))return false
  if(!Array.isArray(r.sites)||r.sites.length!==2||!Array.isArray(r.read)||r.read.length>2||
    !r.read.every(i=>integer(i,0,1))||new Set(r.read).size!==r.read.length)return false
  for(const s of r.sites)if(!record(s)||!Object.keys(s).every(k=>['p','y','name','kind'].includes(k))||
    !point(s.p)||!finite(s,'y')||!text(s.name)||
    !id(s.kind)||!Object.hasOwn(lastRound.notes,s.kind))return false
  const [p,q]=r.sites.map(s=>s.p)
  if(Math.hypot(p[0]-q[0],p[1]-q[1])<14)return false
  if(r.ending!==undefined){
    return id(r.ending)&&Object.hasOwn(lastRound.reserve,r.ending)&&integer(r.day,1)&&r.read.length===2&&r.call===undefined
  }
  if(r.day!==undefined)return false
  if(r.call===undefined)return true
  const c=r.call
  return r.read.length===2&&record(c)&&Object.keys(c).every(k=>['p','y','elapsed'].includes(k))&&
    point(c.p)&&finite(c,'y','elapsed')&&c.elapsed>=0&&c.elapsed<lastRound.seconds
}

// IndexedDB can contain values that would never pass through a JSON file.
// Local snapshots can also have absent optional properties and shared points.
function checkTree(v,path=new Set(),depths,local=false){
  if(v==null||typeof v==='boolean'||typeof v==='string'||Number.isFinite(v))return
  check((record(v)||Array.isArray(v))&&path.size<=64&&!path.has(v),'saved values')
  // Reusing a checked subtree is safe only at the same or a shallower
  // depth. The same value nested in a longer path could exceed the limit.
  if(depths?.get(v)>=path.size)return
  path.add(v)
  // Only a local structured clone can contain explicit undefined fields.
  // Rebuild just the branches that differ from their portable form. Never
  // shift a list, fill a hole, or modify the checkpoint being reviewed.
  let copy
  if(Array.isArray(v))for(let i=0;i<v.length;i++){
    check(v[i]!==undefined,'list entries')
    const item=checkTree(v[i],path,depths,local)
    if(item){copy??=v.slice();copy[i]=item}
  }
  else for(const key of Object.keys(v)){
    check(id(key),'record names')
    if(local&&v[key]===undefined){
      copy??={...v}
      delete copy[key]
    }else{
      const item=checkTree(v[key],path,depths,local)
      if(item){copy??={...v};copy[key]=item}
    }
  }
  path.delete(v)
  depths?.set(v,path.size)
  return copy
}

// These two retired items are still migrated by upgradeKit, including
// copies stored in the companion's bag and unopened containers.
function inventory(bag,field){
  for(const [key,n] of entries(bag,field))
    check((Object.hasOwn(items,key)||key==='pulse'||key==='spark')&&integer(n,1),field)
}
export function validateShopCounters(trades){
  // Older saves may have a different mix of goods. Check the ticket
  // itself without rerolling or imposing today's range on yesterday.
  for(const [key,ticket] of entries(trades,'shop counters')){
    check(id(key)&&record(ticket)&&integer(ticket.day,1)&&integer(ticket.float)&&record(ticket.shelf),'shop counter')
    const {shelf,wanted}=ticket
    check(text(wanted)&&Object.hasOwn(items,wanted)&&canTrade(items[wanted])&&!Object.hasOwn(shelf,wanted),'shop request')
    check(Object.keys(shelf).length<=6,'shop stock')
    for(const [k,n] of Object.entries(shelf))check(Object.hasOwn(items,k)&&saleProduct(items[k])&&integer(n,0,4),'shop stock')
  }
}
function checkInventory(s){
  inventory(s.bag,'backpack inventory')
  if(s.loan!==undefined||s.loanCount!==undefined)check(s.testKit===true&&text(s.loan)&&Object.hasOwn(weapons,s.loan)&&
    integer(s.loanCount,1,Math.min(s.bag[s.loan]||0,loanSize(s.loan))),'playtest rack')
  if(s.actionBar!==undefined)check(validBar(s.actionBar),'action bar')
  if(s.gunOptics!==undefined)for(const [gun,key] of entries(s.gunOptics,'weapon sights'))
    check(Object.hasOwn(guns,gun)&&opticChoices(gun).includes(key),'weapon sights')
  check(record(s.equip),'equipment')
  const equip=separateLayers(s.equip)
  if(s.heldItem!==undefined)check(validHeld(s.heldItem,s.bag,equip),'held item')
  for(const [slot,key] of entries(equip,'equipment')){
    const matches=slot==='pulse'?key==='pulse':typeof key==='string'&&Object.hasOwn(items,key)&&items[key].slot===slot
    check(matches&&Object.hasOwn(s.bag,key),'equipped items')
  }
  check(!(equip.gun&&equip.blade),'equipped items')
  for(const slot of accessorySlots)if(equip[slot])
    check(!obstructingGear(equip,equip[slot],slot),'incompatible equipment')
  // packing() builds one cell per stack. Allow old overfull bags, while
  // bounding the work even when a tiny file claims billions of items.
  check(usedSlots(s.bag,equip,s.testKit,s.loan,s.loanCount)<=4096,'backpack size')
  for(const [,bag] of entries(s.cache,'stored inventory'))inventory(bag,'stored inventory')
  if(s.fabrics!==undefined)check(validFabrics(s.fabrics,s.bag),'clothing fabric')
  if(s.storedFabrics!==undefined)for(const [key,rows] of entries(s.storedFabrics,'stored fabric'))
    check(Object.hasOwn(s.cache,key)&&validFabrics(rows,s.cache[key]),'stored fabric')
  if(s.trades!==undefined)validateShopCounters(s.trades)
  if(s.parcelOrders!==undefined)for(const [key,codes] of entries(s.parcelOrders,'shelf parcels'))
    check(id(key)&&!Object.hasOwn(Object.prototype,key)&&!Object.hasOwn(s.cache,key)&&validDelivery(codes),'shelf parcels')
  if(s.exchangePapers!==undefined)for(const [key,ids] of entries(s.exchangePapers,'exchange papers')){
    check(key.endsWith('/exchange')&&Object.hasOwn(s.cache,key)&&Array.isArray(ids)&&ids.length>0&&
      ids.length===new Set(ids).size&&ids.every(id=>typeof id==='string'&&Object.hasOwn(paperStories,id)&&
      Object.hasOwn(s.cache[key],id)),'exchange papers')
  }
  if(s.taps!==undefined)for(const [,n] of entries(s.taps,'sink reserves'))
    check(integer(n,0,reserveBottles),'sink reserves')
  if(s.hearths!==undefined)for(const [,until] of entries(s.hearths,'hearths'))
    check(within(until,0,s.clock+420),'hearths')
  if(s.floorSupply!==undefined)for(const [,until] of entries(s.floorSupply,'floor power'))
    check(within(until,0,s.clock+stationMinutes+stationLead),'floor power')
  if(s.unlit!==undefined)for(const [,off] of entries(s.unlit,'light switches'))
    check(off===true,'light switches')
  if(s.fridges!==undefined)for(const [key,unit] of entries(s.fridges,'refrigerators')){
    check(Object.hasOwn(s.cache,key)&&record(unit)&&within(unit.checked,0,Number.MAX_SAFE_INTEGER)&&
      (unit.station===undefined||within(unit.station,0,unit.checked+stationMinutes+stationLead))&&
      (unit.backup===undefined||within(unit.backup,0,unit.checked+batteryMinutes)),'refrigerator settings')
  }
  if(s.order!==undefined)check(list(s.order,'pack layout').every(k=>k===null||text(k)),'pack layout')
  // Older postcards carry unused allocations. restoreLoads reconciles
  // those with the quantities in the bag without issuing extra items.
  if(s.loaded!==undefined)for(const [key,n] of entries(s.loaded,'equipment slots'))
    check(Object.hasOwn(guns,key)&&integer(n,0,guns[key].size),'equipment slots')
  function checkDates(dates,bag){
    for(const [key,n] of entries(dates,'expiry dates')){
      check(Object.hasOwn(items,key)&&validExpiry(n,items[key].perish?bag?.[key]:0),'expiry dates')
    }
  }
  if(s.perishable!==undefined)checkDates(s.perishable,s.bag)
  for(const [key,dates] of Object.entries(s.storedExpiry||{}))checkDates(dates,s.cache?.[key])
}

function checkTransport(s){
  const vehicles=s.vehicles,caravans=s.caravans||{}
  const pose=v=>record(v)&&point(v.p)&&direction(v.u)&&finite(v,'yaw','y')
  for(const [key,v] of entries(vehicles,'vehicles')){
    check(pose(v)&&v.id===key&&integer(v.model,0,cars.length-1),'vehicle position or model')
    if(v.roadKeeper!==undefined)check(typeof v.roadKeeper==='string'&&/^(?:host|guest(?:[2-9]|[1-9]\d|1\d\d)?)$/.test(v.roadKeeper),'vehicle keeper')
    if(v.mount!==undefined)check(validMount(v),'mounted weapons')
      if(v.motorSeed!==undefined)check(seedLabel(readOrder(key.slice(key.lastIndexOf('~')+1)),v.motorSeed),'vehicle seed')
    if(key.includes('~EB1-')){
      check(isBike(v)&&!v.tow&&!v.tumble,'bike build')
      if(v.crank!==undefined)check(within(v.crank,-2*Math.PI,2*Math.PI),'pedal angle')
      if(v.lean!==undefined)check(within(v.lean,-Math.PI/2,Math.PI/2),'bike lean')
    }
    if(v.tip!==undefined||v.fall!==undefined){
      check(isBike(v)&&!hasSidecar(v)&&s.driving!==key&&within(v.tip??0,-1.57,1.57),'bike position')
      const f=v.fall
      if(f!==undefined)check(record(f)&&[1,-1].includes(f.side)&&within(f.delay,0,2)&&within(f.speed,-8,12)&&
        (f.hit===undefined||f.hit===true)&&(!v.tip||f.side===Math.sign(v.tip)),'bike fall')
    }
    if(v.incident!==undefined)check(['collision','breakdown','abandoned'].includes(v.incident),'vehicle incident')
    check(within(v.hp)&&within(v.fuel)&&Number.isFinite(v.v),'vehicle condition')
    if(v.fuelLog!==undefined)check(record(v.fuelLog)&&finite(v.fuelLog,'metres','litres')&&
      v.fuelLog.metres>=0&&v.fuelLog.litres>=0,'vehicle fuel log')
    for(const k of ['flats','dents','flex','supported','wheelPhases'])if(v[k]!==undefined){
      const data=list(v[k],'vehicle wheels')
      check(data.length===4&&data.every(n=>k==='flats'?within(n,0,1):Number.isFinite(n)),'vehicle wheels')
    }
    if(v.setup!==undefined)check(validSetup(v.setup),'vehicle setup')
    if(v.redline!==undefined)check(validSetup(v.redline),'service log')
    if(v.tow!=null)check(id(v.tow)&&caravans[v.tow]?.puller===key,'hitched caravan')
  }
  for(const [key,v] of entries(caravans,'caravans')){
    check(pose(v)&&v.id===key,'caravan position')
    if(v.puller!=null)check(id(v.puller)&&vehicles[v.puller]?.tow===key,'tow vehicle')
  }
  for(const [key,v] of entries(s.wreckage||{},'wreckage'))check(pose(v)&&v.id===key,'wreck position')
  if(s.roadLife!==undefined)check(validRoadLife(s),'street traffic')
  if(s.driving!=null)check(id(s.driving)&&Object.hasOwn(vehicles,s.driving),'driven vehicle')
  if(s.tickets!==undefined)check(s.mode!=='horde'&&validTickets(s.tickets),'passenger tickets')
  if(s.roadReturn!=null){
    const r=s.roadReturn
    check(record(r)&&id(r.id)&&r.id.length<=512&&Object.hasOwn(vehicles,r.id)&&point(r.p)&&Object.keys(r).length===2,'roadside return')
  }
  check(validFleet(s),'boats and helm')
  const planes=new Set()
  for(const v of list(s.planes??[],'aircraft')){
    check(record(v)&&id(v.id)&&!planes.has(v.id)&&typeof v.type==='string'&&Object.hasOwn(airframes,v.type)&&
      integer(v.paint,0,liveries.length-1)&&point(v.p)&&finite(v,'yaw','y','v','bank','pitch','climb','throttle'),'aircraft')
    if(v.mount!==undefined)check(validMount(v),'mounted weapons')
    if(v.taxi!=null)check(list(v.taxi,'taxi route').every(point),'taxi route')
    planes.add(v.id)
  }
  if(s.pilot!=null)check(planes.has(s.pilot)&&!s.flight&&!s.driving,'piloted aircraft')
  if(s.flight!=null){
    const f=s.flight
    check(record(f)&&!s.driving&&point(f.origin)&&within(f.y,-12000,32000)&&Number.isFinite(f.clock)&&within(f.scale,.125,4),'noclip position')
  }
}

// The player's boarding pose is transient. A companion can still be
// walking round the car or working its door on the first resumed tick.
function checkCompanionMotion(a,vehicles){
  const {vault,descent,board:b,approach}=a
  for(const k of ['joined','follow','settled','travel','air'])
    if(a[k]!==undefined)check(typeof a[k]==='boolean','companion state')
  for(const k of ['speed','attack','stagger','wait','shield','vertical','immersion','damp','stuck'])
    if(a[k]!=null)check(Number.isFinite(a[k]),'companion movement')
  if(a.support!=null)check(id(a.support),'companion support')
  if(vault!=null)check(!descent&&record(vault)&&validVault(vault,point,id),'companion climb')
  if(descent!=null)check(record(descent)&&validDescent(descent,point),'companion descent')
  if(approach!=null&&approach!==false)check(a.ride&&!b&&Array.isArray(approach)&&
    approach.length>0&&approach.every(point),'companion approach')
  if(b!=null){
    check(record(b)&&id(b.id)&&Object.hasOwn(vehicles,b.id)&&(!a.ride||a.ride===b.id)&&
      typeof b.exit==='boolean'&&[-1,1].includes(b.side)&&point(b.p)&&point(b.goal)&&
      finite(b,'y','yaw','travel','distance','elapsed','duration')&&b.travel>0&&b.duration>0&&b.distance>=0,
    'companion boarding')
    if(b.mount!=null)check(Array.isArray(b.mount)&&b.mount.length===4&&b.mount.every(Number.isFinite),'companion door')
    if(b.limit!==undefined)check(Number.isFinite(b.limit)&&b.limit>0&&b.limit<=1.18,'companion door travel')
    if(b.sidecar!==undefined)check(b.sidecar===true&&b.side===1&&point(b.walk)&&Number.isFinite(b.direction),'companion sidecar')
    if(b.path!=null)check(Array.isArray(b.path)&&b.path.length>0&&b.path.every(s=>point(s?.a)&&point(s.b)&&
      finite(s,'yaw','length','from')&&s.length>0),'companion boarding route')
  }
  for(const step of list(a.trail,'companion trail'))check(point(step?.p)&&Number.isFinite(step.y)&&
    (step.over==null||direction(step.over)),'companion trail')
}

function checkActors(s,checked,wounds){
  if(s.livestock?.families!==undefined)check(validFamilies(s.livestock.families),'herd families')
  if(s.livestock?.pastures!==undefined){
    for(const [key,day] of entries(s.livestock.pastures,'pastures'))
      check(/^-?\d{1,11}:-?\d{1,11}$/.test(key)&&integer(day,1),'pasture care')
  }
  if(s.injuredInfected!==undefined){
    const saved=s.injuredInfected
    check(s.mode==='survival'&&record(saved)&&record(s.killed),'infected wounds')
    if(wounds?.get(saved)!==s.killed){
      for(const [key,wound] of Object.entries(saved)){
        check(id(key)&&!Object.hasOwn(s.killed,key)&&record(wound)&&
          Number.isFinite(wound.hp)&&wound.hp>0&&wound.hp<=98&&
          (wound.missing===undefined||integer(wound.missing,0,15))&&
          Object.keys(wound).every(k=>k==='hp'||k==='missing'),'infected wound')
      }
      wounds?.set(saved,s.killed)
    }
  }
  const ids=new Set(),enemies=list(s.enemies,'infected')
  if(s.metroClears!==undefined)for(const area of list(s.metroClears,'cleared platforms'))
    check(point(area?.p)&&Number.isFinite(area.y),'cleared platform')
  // Multiple nearby survival populations can merge. The solo challenge
  // retains its fixed round size independently of the network view.
  check(enemies.length<=(s.mode==='horde'?MAX_INFECTED:1000),'infected count')
  let living=0
  for(const z of enemies){
    if(!checked?.has(z)){
      check(record(z)&&id(z.id)&&point(z.p)&&point(z.home)&&finite(z,'hp','yaw','pace','scale')&&
        integer(z.model,1,8)&&z.scale>0&&occupation(z.outfit)&&validInfectedState(z,point,id)&&
        (z.attire===undefined||validAttire(z.attire)),'infected')
      checked?.add(z)
    }
    check(!ids.has(z.id),'infected')
    ids.add(z.id)
    const wound=s.injuredInfected&&Object.hasOwn(s.injuredInfected,z.id)&&s.injuredInfected[z.id]
    if(wound)check(z.hp===wound.hp&&(z.missing||0)===(wound.missing||0),'infected wound')
    if(z.hp>0)living++
  }
  if(s.round!==undefined){
    const r=s.round
    check(record(r)&&integer(r.number,1)&&integer(r.size,0,MAX_INFECTED)&&typeof r.cleared==='boolean'&&
      Number.isFinite(r.start)&&(r.remaining===undefined||integer(r.remaining,0,r.size)),'round')
    if(s.mode==='horde')check(living<=r.size&&(!r.cleared||!living&&r.size>0)&&
      (r.size>0||!enemies.length)&&(r.remaining===undefined||!enemies.length&&(!r.cleared||!r.remaining)),'Horde count')
    if(s.mode==='horde')check(within(r.start,0,s.time)&&(r.duration===undefined||
      r.cleared&&within(r.duration,0,s.time-r.start+1e-6)),'round time')
    if(r.profile!==undefined)check(s.mode==='horde'&&knownProfile(r.profile)&&
      r.size<=waveLimit(r.profile,r.number),'Horde profile')
    if(r.series!==undefined)check(s.mode==='horde'&&validSeries(r,s.time,MAX_INFECTED,point,s)&&
      r.series.down+(r.remaining??living)<=r.size,'Horde series')
    if(r.origin!==undefined)check(integer(r.origin,0,s.wave),'wave origin')
    if(r.travellers!==undefined){
      check(s.mode==='horde'&&!enemies.length&&list(r.travellers,'travellers').length===r.remaining,'travellers')
      for(const z of r.travellers){
        check(record(z)&&validTraveller(z)&&id(z.id)&&!ids.has(z.id)&&occupation(z.outfit)&&Number.isFinite(z.hp)&&z.hp>0&&
          (z.missing===undefined||integer(z.missing,0,15))&&
          (z.attire===undefined||validAttire(z.attire)),'travelling infected')
        ids.add(z.id)
      }
    }
  }
  const a=s.partner
  if(a!=null){
    check(record(a)&&id(a.id)&&text(a.name)&&id(a.outfit)&&Object.hasOwn(outfits,a.outfit)&&
      point(a.p)&&point(a.velocity)&&finite(a,'y','yaw')&&within(a.health)&&point(a.post?.p)&&point(a.home?.p),'companion')
    if(a.ride!=null)check(id(a.ride)&&Object.hasOwn(s.vehicles,a.ride),'companion vehicle')
    if(a.foe!=null)check(point(a.foe),'companion target')
    checkCompanionMotion(a,s.vehicles)
    check(validRound(a)&&validFirstLight(a,{record,point,integer,text}),'companion history')
    check(validPassbook(a,point),'companion passbook')
    if(a.bag!==undefined)inventory(a.bag,'companion inventory')
  }
}

function checkWorld(s){
  if(s.marker!=null)check(point(s.marker),'waypoint')
  if(s.upperDrive!==undefined){
    const d=s.upperDrive
    check(s.navigation===undefined&&s.route===undefined&&record(d)&&point(s.marker)&&point(d.origin)&&
      typeof d.regional==='boolean'&&d.mode==='drive'&&d.cursor===0&&validUpperRoads(d.upperRoads)&&
      Object.keys(d).length===5,'upper road directions')
  }
  if(s.navigation!==undefined){
    const n=s.navigation
    check(record(n)&&point(s.marker)&&point(n.origin)&&typeof n.regional==='boolean'&&
      ['walk','drive','cycle','wheelchair','park','transit','stepTransit','parkTransit','stepParkTransit'].includes(n.mode)&&
      integer(n.cursor)&&Object.keys(n).every(k=>['origin','mode','cursor','regional','floors','stops','ground','meeting','road'].includes(k)),'directions')
    if(n.meeting!==undefined)check(Number.isSafeInteger(n.meeting)&&n.meeting>0&&n.mode==='walk'&&!n.regional&&
      n.ground===undefined&&n.floors===undefined&&n.stops===undefined&&n.cursor===0,'meeting walk')
    if(n.ground!==undefined)check(['post','camp','road'].includes(n.ground)&&n.mode==='walk'&&!n.regional&&
      n.floors===undefined&&n.stops===undefined&&n.cursor===0,'ground walk')
    if(n.road!==undefined||n.ground==='road'){
      const r=n.road
      check(n.ground==='road'&&record(r)&&Object.keys(r).every(k=>['job','id','tail'].includes(k))&&id(r.id)&&r.id.length<=512&&
        ['back','wreck','donor','counter','park'].includes(r.job),'road walk')
      if(r.tail!==undefined)check(Array.isArray(r.tail)&&r.tail.length>0&&
        r.tail.length<=({wreck:2,donor:1,back:0})[r.job]&&r.tail.every(k=>id(k)&&k.length<=512)&&
        new Set([r.id,...r.tail]).size===r.tail.length+1,'road stops')
    }
    if(n.floors!==undefined)check(['walk','wheelchair'].includes(n.mode)&&record(n.floors)&&
      Object.keys(n.floors).length===2&&[-1,0,1].includes(n.floors.startLevel)&&
      [-1,0,1].includes(n.floors.endLevel),'destination floor')
    check(n.stops===undefined?n.cursor===0:
      Array.isArray(n.stops)&&n.stops.length<=256&&n.cursor<n.stops.length&&
      n.stops.every(k=>typeof k==='string'&&k.length<=4096),'journey stops')
  }
  if(s.route!=null)check(list(s.route,'route').every(point),'route')
  if(s.support!=null)check(id(s.support),'surface support')
  if(s.floor!=null)check(id(s.floor.id)&&(Number.isFinite(s.floor.y)||Number.isFinite(s.floor.above)),'saved floor')
  if(s.mission!=null){
    const m=s.mission
    // Once the broadcast has finished, older records may omit the clock.
    check(integer(m.phase,0,4)&&point(m.tower)&&Number.isFinite(m.y)&&
      (m.timer===undefined&&m.phase>=3||Number.isFinite(m.timer))&&
      (m.cache==null||id(m.cache)&&point(m.cachePos)),'relay mission')
    if(m.shipment!==undefined)check(typeof m.shipment==='boolean','relay shipment')
    if(m.spares!==undefined)for(const [key,value] of entries(m.spares,'relay spares'))
      check(['fuse','cell'].includes(key)&&value===true,'relay spares')
  }
  if(s.weatherFlow!==undefined)check(point(s.weatherFlow),'weather position')
  if(s.harvest!==undefined){
    check(record(s.harvest),'harvest')
    // Exploration can move the clock back after a catch or a harvest.
    for(const [cell,until] of entries(s.harvest.shoals,'fishing stock'))
      check(/^-?\d+:-?\d+$/.test(cell)&&within(until,0,Number.MAX_SAFE_INTEGER),'fishing stock')
    for(const [key,until] of entries(s.harvest.regrowth,'wild regrowth'))
      check(Object.hasOwn(s.cache,key)&&!Object.keys(s.cache[key]).length&&within(until,0,Number.MAX_SAFE_INTEGER),'wild regrowth')
  }
  if(s.weatherMotion!==undefined)check(point(s.weatherMotion?.drift)&&Number.isFinite(s.weatherMotion.altitude),'weather movement')
  if(s.climateControl!=null)check(['',...skies].includes(s.climateControl.sky)&&within(s.climateControl.rate,0,60),'weather settings')
  const built=new Set(),sealed=new Set()
  for(const b of list(s.structures,'camp structures')){
    check(id(b?.id)&&point(b.p)&&direction(b.u)&&Number.isFinite(b.y),'camp position')
    check(!built.has(b.id),'duplicate camp structure')
    built.add(b.id)
    if(b.ratedHealth!==undefined)check(defence(b)&&integer(b.ratedHealth,soundHealth,builtHealth)&&
      b.ratedHealth%5===0&&integer(b.hp,1,bracedHealth),'camp defence health')
    if(b.door){check(!sealed.has(b.door),'duplicate door boards');sealed.add(b.door)}
    if(b.type==='collector')check(within(b.litres,0,7),'barrel capacity')
    if(b.catchment!==undefined)check(b.type==='collector'&&validCatchment(b.catchment),'barrel catchment')
    if(b.type==='fire')check(Number.isFinite(b.until),'campfire expiry')
    if(b.rack!==undefined)check(validRack(b),'camp drying rack')
    if(b.type==='stash')check(b.storage===true&&Object.hasOwn(s.cache,b.id),'camp storage')
    if(b.type==='plot'){
      if(b.crop!==undefined)check(!b.pear&&typeof b.crop==='string'&&seasonalCrop(b.crop),'seasonal crop')
      if(b.greens!==undefined||b.growHours!==undefined)
        check(integer(b.greens,2,4)&&integer(b.growHours,14,22),'garden survey')
      if(b.watered!==undefined)check(typeof b.watered==='boolean','garden irrigation')
    }
    if(b.type==='patch')check(id(b.pane)&&within(b.span,.01,128)&&within(b.rise,.01,128),'window patch')
    else if(b.type==='board')check(id(b.door),'door boards')
    else check(id(b.type)&&b.type!=='coldFire'&&items[b.type]?.place&&['w','d','h'].every(k=>within(b[k],.01,128)),'camp dimensions')
  }
  for(const d of list(s.drops,'dropped supplies')){
    check(id(d?.id)&&point(d.p)&&Number.isFinite(d.y)&&occupation(d.outfit),'dropped supplies')
    if(d.outfit)check(Object.hasOwn(s.cache,d.id),'infected belongings')
  }
  for(const e of list(s.flying??[],'moving items'))check(point(e?.p)&&point(e.v)&&finite(e,'y','age','rise'),'moving items')
  for(const entry of list(s.records,'journal'))check(text(entry?.text)&&text(entry.time)&&integer(entry.day,1),'journal')
  if(s.homePin!=null)check(point(s.homePin.p),'home location')
  for(const k of ['finds','prints'])for(const e of list(s[k]??[],k)){
    check(point(e?.p)&&(e.target==null||point(e.target.p)),k)
    if(k==='prints'&&e.frame!==undefined)check(s.prints.length<=printLimit&&validPrint(e.jpeg)&&validPhotoFrame(e.frame),k)
    if(e.target?.goods!==undefined)inventory(e.target.goods,'parcel contents')
  }
  check(list(s.open,'open doors').every(id),'open doors')
}

// Validate before Game restores references or upgrades any legacy objects.
// Never edit a checkpoint, issue gear or create a replacement slot here.
export function validateSurvivor(state,seed=state?.seed){
  return validate(state,seed)
}

// Validate the unmodified input first. Omission must never hide a missing
// inventory quantity or other required value. Recheck a migrated copy
// before it can replace simulation defaults or go to the native writer.
export function validateLocalCheckpoint(state,seed=state?.seed){
  return validate(state,seed,undefined,true)
}

// A dedicated checkpoint contains repeated references to the same actor
// and world data. No validation result survives this synchronous pass.
export function validateSurvivors(states,seed){
  const cache=states.length>1?{depths:new WeakMap(),actors:new WeakSet(),wounds:new WeakMap()}:null
  for(const s of states)validate(s,seed,cache)
}

function validate(state,seed,cache,local=false){
  check(record(state),'the save file')
  if(state.format!==gameFormat)throw Error('Unsupported survivor format. Use the version of Elsewhere 3D that created this save.')
  check(freeOfSessionState(state),'session state')
  check(validCounterJournal(state),'counter purchases')
  const copy=checkTree(state,undefined,cache?.depths,local)
  check(text(seed)&&seed===state.seed&&seed===seed.trim()&&seed.length<=80&&!/[\r\n]/.test(seed),'world seed')
  check(['survival','explore','horde'].includes(state.mode),'game mode')
  if(state.swimming!==undefined)check(state.swimming===true,'swimming')
  if(state.militaryStart!==undefined)check(state.militaryStart===true&&state.mode==='survival'&&seed==='Halcyon','military start')
  if(state.nightfall!==undefined)check(state.nightfall===true&&state.mode==='survival'&&seed==='Halcyon','nightfall start')
  if(state.runStart!==undefined)check(record(state.runStart)&&validRunStart(state),'original start')
  if(state.rules!==undefined)check(state.mode==='survival'&&validRules(state.rules),'survival settings')
  check(integer(state.nonce)&&text(state.town),'survivor identity')
  if(state.slot!==undefined)check(typeof state.slot==='string'&&/^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(state.slot),'save slot')
  if(state.savedAt!==undefined)check(integer(state.savedAt,1),'save date')
  if(state.dna!==undefined)check(validDNA(state.dna),'survivor DNA')
  check(validHumanSave(state),'human appearance')
  if(state.outfit!==undefined)check(id(state.outfit)&&Object.hasOwn(outfits,state.outfit),'outfit')
  check(point(state.p)&&(state.centre===undefined||point(state.centre))&&finite(state,'yaw','camYaw','pitch'),'survivor position')
  // A bad shoulder multiplier can invalidate the camera before the
  // survivor has even moved. Older saves can omit either preference.
  if(state.shoulder!==undefined)check(state.shoulder===1||state.shoulder===-1,'camera shoulder')
  if(state.skyYaw!==undefined)check(Number.isFinite(state.skyYaw),'camera heading')
  check(finite(state,'time','clock')&&state.time>=0&&state.clock>=0,'world time')
  if(state.alarm!==undefined)check(integer(state.alarm,-1,1439),'watch alarm')
  if(state.lastPlayed!==undefined)check(Number.isFinite(state.lastPlayed),'playback time')
  if(state.skills!==undefined)for(const [,value] of entries(state.skills,'skills'))
    check(Number.isFinite(value)&&value>=0,'skill progress')
  if(state.lures!==undefined){
    const lures=list(state.lures,'noise lures')
    check(lures.length<=8&&lures.every((e,i)=>record(e)&&point(e.p)&&within(e.y,-12000,32000)&&
      within(e.until,state.time,state.time+8)&&e.until>state.time&&(!i||e.until>=lures[i-1].until)),'noise lures')
  }
  check(within(state.health)&&state.health>0,'health')
  if(state.wellbeing!==undefined)check(validCondition(state.wellbeing),'personal condition')
  if(state.garments!==undefined)check(validGarments(state.garments),'clothing care')
  if(state.wardrobe!==undefined)check(ownsOutfit(state,validateWardrobe(state.wardrobe)),'costume ownership')
  if(state.tradeskills!==undefined)check(validStudy(state.tradeskills),'trades')
  if(state.trailPack!==undefined)check(state.mode!=='horde'&&validPack(state.trailPack,state.seed),'trail pack')
  if(state.shelter!==undefined)check(state.mode==='survival'&&validShelter(state.shelter,state),'shelter')
  if(state.postRun!==undefined)check(state.mode==='survival'&&validPostRun(state.postRun,state.clock),'relief posts')
  if(state.finishedShelves!==undefined)for(const [key,day] of entries(state.finishedShelves,'household jobs')){
    check(key.endsWith('/shelf')&&Object.hasOwn(state.cache||{},key)&&
      integer(day,1,1+Math.floor(state.clock/1440)),'household jobs')
  }
  if(state.bleed!==undefined)check(within(state.bleed,0,4),'bleeding')
  for(const k of ['wet','rain','snow','packSnow'])if(state[k]!==undefined)check(within(state[k],0,1),k)
  for(const k of ['notes','serial','wave','kitRevision'])if(state[k]!==undefined)check(integer(state[k]),k)
  for(const k of ['crouch','walkView','torch','testKit','issuedCamp','cockpit','telemetry','telemetryKnown','bikeTelemetry'])
    if(state[k]!==undefined)check(typeof state[k]==='boolean',k)
  for(const k of ['stamina','food','water','energy','warmth','mood','pain','infection','illness','charge'])
    if(state[k]!==undefined)check(within(state[k]),k)
  for(const k of ['killed','doorDamage','crashed','perishable','storedExpiry','brokenPanes','breaks','prepared',
    'sightings','livestock','shopVisits','trades','garages','caravans','wreckage','deck','salvaged'])
    if(state[k]!==undefined)check(record(state[k]),k)
  const stats=state.stats
  if(state.shopping!==undefined)check(validList(state.shopping,state.mode),'shopping list')
  if(state.keepsakes!==undefined)check(validKeepsakes(state.keepsakes,point),'keepsakes')
  if(state.localStories!==undefined)check(state.mode!=='horde'&&validStories(state.localStories,point),'local stories')
  if(state.trailBoxes!==undefined)check(state.mode!=='horde'&&validBoxes(state.trailBoxes,point,state.mode),'trail boxes')
  check(validGathering(state),'courtyard gathering')
  check(validDeposits(state),'deposit account')
  if(state.districtStops!==undefined)check(validDistrictStops(state.districtStops,state.seed),'visited districts')
  check(validLocalCamp(state),'local camp pickup')
  if(state.fieldNotes!==undefined)check(validNotes(state.fieldNotes,point),'field notes')
  check(validMotel(state),'motel job')
  if(state.occupationBook!==undefined)check(validOccupationBook(state.occupationBook),'infected field guide')
  if(state.occupationRewards!==undefined)check(validRecoveries(state.occupationRewards),'specialist rewards')
  for(const key of ['foundMelee','foundGun'])if(stats?.[key]!==undefined)check(typeof stats[key]==='boolean','weapon progress')
  if(stats?.traded!==undefined)check(integer(stats.traded),'trade statistics')
  if(stats?.archivedParcels!==undefined)check(integer(stats.archivedParcels),'parcel statistics')
  if(stats?.broadcast!==undefined)check(integer(stats.broadcast,0,Math.floor(state.clock/360)),'local radio')
  check(record(stats)&&['kills','searched','built','crafted'].every(k=>integer(stats[k]))&&
    finite(stats,'distance','driven')&&stats.distance>=0&&stats.driven>=0&&
    ['cycled','motorcycled'].every(k=>stats[k]===undefined||Number.isFinite(stats[k])&&stats[k]>=0),'statistics')
  if(state.raids!==undefined)check(validRaidState(state),'raider encounters')
  for(const k of ['raiders','drivers','carjacks','holdouts'])if(stats[k]!==undefined)check(integer(stats[k]),'raider statistics')
  checkInventory(state)
  checkTransport(state)
  checkActors(state,cache?.actors,cache?.wounds)
  checkWorld(state)
  return copy?validateSurvivor(copy,seed):state
}
