import {validExpiry} from './food/freshness.js'
import {validRack} from './camp/rack-time.js'
import {validCatchment} from './camp/rain.js'
import {validForecourts} from './forecourt/channel.js'
import {items} from './items.js'
import {validSeat} from './shared-state.js'
import {validateShopCounters} from './survivor-save.js'
import {validDelivery} from './stock/parcels.js'
import {paperStories} from './papers.js'
import {stationMinutes,stationLead} from './household.js'
import {validList} from './shopping.js'
import {validKeepsakes} from './souvenirs.js'
import {validImpactFrame} from './incoming-hit.js'
import {validStories} from './neighbourhood/records.js'
import {validBoxes} from './letterbox/records.js'
import {validPassbook} from './crew/passbook.js'
import {validTickets} from './passenger/stubs.js'
import {validFirstLight} from './first-light-story.js'
import {validPostRun} from './relief/book.js'
import {validBar,validHeld} from './action-bar.js'
import {airframes,liveries} from './airframes.js'
import {cars} from './car-models.js'
import {validMount} from './mount-core.js'
import {validBurst} from './mount-wire.js'
import {validCall} from './pursuit-cues.js'
import {validGetaway,validRaidChannel} from './raid-channel.js'
import {validFabrics} from './wardrobe/recovery.js'

// These two channels directly update a Game. Keep the sender and receiver
// on the same field lists so optional future metadata cannot change seats,
// identities or other game-owned state on an older client.
// Include the current breath cycle with every energy sample, even on
// release and exhaustion. Replace prediction with these absolute values.
export const actorFields=('health stamina food water energy warmth mood bleed pain infection illness charge torch wet rain snow packSnow crouch swimming immersion air vertical stagger damage serial '+
  'holdingBreath breathLeft breathRecover breathPhase breathAmount breathLock').split(' ')
export const optionalPack=['loan','loanCount','lastGun','fabrics','prepared','heldItem']
export const packFields='bag equip loaded actionBar perishable order testKit'.split(' ').concat(optionalPack)

const record=v=>v!==null&&typeof v==='object'&&!Array.isArray(v)
const id=v=>typeof v==='string'&&!!v&&!Object.hasOwn(Object.prototype,v)&&v!=='prototype'
const finite=Number.isFinite
const point=p=>Array.isArray(p)&&p.length===2&&finite(p[0])&&finite(p[1])&&
  Math.abs(p[0])<=2**39&&Math.abs(p[1])<=2**39
const flag=v=>typeof v==='boolean'
const flags=new Set(['torch','crouch','swimming','air','holdingBreath','breathLock'])
const count=n=>Number.isSafeInteger(n)&&n>=0
const optional=(obj,keys,predicate)=>keys.every(k=>obj[k]===undefined||predicate(obj[k]))

export function applyFields(target,row,fields){
  for(const key of fields)if(Object.hasOwn(row,key))target[key]=row[key]
}
function check(ok){
  if(!ok)throw Error('Invalid actor update from the world server.')
}

function path(rows,key){
  check(Array.isArray(rows)&&rows.every(s=>record(s)&&point(s.a)&&point(s.b)&&
    finite(s.yaw)&&finite(s.from)&&s.from>=0&&finite(s[key])&&s[key]>0))
}

function cabin(b,seat,ids,rider){
  if(b==null)return
  // A lift reserves a fallen bike before the rider sits down. An exit
  // releases the seat immediately. A passenger's elapsed time may be
  // negative while waiting for the driver to clear the door.
  check(record(b)&&ids.has(b.id)&&flag(b.exit)&&
    (b.exit||b.pickup?seat==null:b.id===seat)&&
    point(b.p)&&point(b.goal)&&optional(b,['walk','target'],point)&&
    finite(b.elapsed)&&finite(b.y)&&finite(b.yaw)&&finite(b.duration)&&b.duration>0&&
    finite(b.travel)&&b.travel>0&&Math.abs(b.side)===1&&finite(b.side)&&
    optional(b,['progress','approach','distance','camYaw','direction','angle','door'],finite))
  if(b.limit!==undefined)check(finite(b.limit)&&b.limit>0&&b.limit<=1.18)
  if(b.sidecar!==undefined)check(rider&&b.sidecar===true&&b.side===1&&!b.bike&&point(b.walk)&&finite(b.direction))
  if(b.path!==undefined){
    path(b.path,'length')
    check(b.path.length>0)
  }
  if(b.bike){
    check(!rider&&b.bike===true)
    path(b.steps,'r')
  }
  if(b.pickup!==undefined){
    const k=b.pickup
    check(b.bike&&!b.exit&&record(k)&&['x','z','tip','bend','lift','time'].every(key=>finite(k[key]))&&
      k.bend>0&&k.lift>0&&k.time>0)
  }
  if(b.hand!==undefined){
    const h=b.hand
    check(b.pickup&&record(h)&&finite(h.kg)&&h.kg>0&&finite(h.speed)&&Math.abs(h.speed)<=2&&
      finite(h.walk)&&(h.stop===undefined||typeof h.stop==='string'&&h.stop.length<=40))
  }
}

function fleet(rows,kind){
  check(Array.isArray(rows))
  const ids=new Set()
  for(const v of rows){
    check(record(v)&&id(v.id)&&!ids.has(v.id)&&point(v.p)&&finite(v.y)&&finite(v.yaw)&&
      (kind==='planes'||point(v.u)&&Math.abs(Math.hypot(...v.u)-1)<.01)&&
      optional(v,['v','lateral','spin','pitch','bank','travel','ride'],finite))
    if(v.mount!==undefined)check(validMount(v))
    if(kind==='cars'&&v.tow!=null)check(id(v.tow))
    if(kind==='trailers'&&v.puller!=null)check(id(v.puller))
    if(kind==='cars'&&v.model!==undefined)check(count(v.model)&&v.model<cars.length)
    if(v.roadKeeper!==undefined)check(kind==='cars'&&validSeat(v.roadKeeper))
    if(kind==='planes')check(id(v.type)&&Object.hasOwn(airframes,v.type)&&count(v.paint)&&v.paint<liveries.length&&
      (v.takeoff==null||record(v.takeoff)&&point(v.takeoff.p)&&finite(v.takeoff.y)&&finite(v.takeoff.yaw))&&
      optional(v,['climb','throttle','slip','agl'],finite)&&optional(v,['airborne','hover'],flag)&&(v.taxi==null||Array.isArray(v.taxi)&&v.taxi.every(point)))
    ids.add(v.id)
  }
  return ids
}

function vehicleTransition(t,dead){
  check(record(t)&&record(t.drivers)&&optional(t,['partial'],flag))
  const ids=fleet(t.cars,'cars'),planes=fleet(t.planes,'planes')
  fleet(t.trailers,'trailers')
  for(const [vehicle,role] of Object.entries(t.drivers))check(ids.has(vehicle)&&validSeat(role))
  if(t.pilots!==undefined){
    check(record(t.pilots))
    const seen=new Set(Object.values(t.drivers))
    for(const [plane,role] of Object.entries(t.pilots)){
      check(planes.has(plane)&&validSeat(role)&&!seen.has(role))
      seen.add(role)
    }
  }
  const seats=[t.driving,t.passenger,t.pilot].filter(k=>k!=null)
  check(seats.length<=(dead?0:1))
  if(t.driving!=null)check(ids.has(t.driving))
  if(t.passenger!=null)check(ids.has(t.passenger))
  if(t.pilot!=null)check(planes.has(t.pilot))
  if(t.board||t.rideBoard)check(!dead&&!t.pilot&&!(t.board&&t.rideBoard)&&
    !(t.board&&t.passenger)&&!(t.rideBoard&&t.driving))
  cabin(t.board,t.driving,ids,false)
  cabin(t.rideBoard,t.passenger,ids,true)
  if(t.motion!==undefined){
    check(record(t.motion)&&optional(t.motion,['load','cargo','tow','thumpAt'],finite))
    const contact=t.motion.contact
    if(contact!=null)check(record(contact)&&contact.id===(t.driving||t.passenger)&&finite(contact.time)&&finite(contact.speed))
    const input=t.motion.input
    if(input!==undefined){
      check(record(input)&&optional(input,['w','a','s','d','run','jump','slow','looking'],flag))
      const pad=input.pad
      if(pad!=null)check(record(pad)&&finite(pad.gas)&&Math.abs(pad.gas)<=1&&
        finite(pad.steer)&&Math.abs(pad.steer)<=1&&optional(pad,['opposed','lock','slow'],flag))
    }
  }
}

function inventory(map,valid=count){
  return record(map)&&Object.entries(map).every(([k,n])=>id(k)&&valid(n))
}

const expiries=(map,bag)=>record(map)&&Object.entries(map).every(([k,n])=>
  id(k)&&validExpiry(n,items[k]?.perish?bag?.[k]:0))

// Validate every supplied channel that can replace the local actor before
// consuming its sequence number. A delta may omit an unchanged channel.
export function validateFrame(f,g){
  check(record(f)&&point(f.p)&&point(f.velocity)&&finite(f.y)&&finite(f.yaw)&&finite(f.speed)&&
    finite(f.time)&&f.time>=0&&finite(f.clock)&&f.clock>=0&&flag(f.dead))
  check(record(f.actor))
  for(const k of actorFields)if(Object.hasOwn(f.actor,k))check(flags.has(k)?flag(f.actor[k]):finite(f.actor[k]))
  const health=f.actor.health
  check(finite(health)&&health<=100&&(f.dead||health>0))
  check(Array.isArray(f.pressure)&&f.pressure.length===5&&f.pressure.every((n,i)=>n==null||finite(n)||i===2&&n===Infinity))
  if(f.floorSupply!=null)check(inventory(f.floorSupply,n=>finite(n)&&n>=0&&n<=f.clock+stationMinutes+stationLead+.001))
  if(f.unlit!=null)check(inventory(f.unlit,v=>v===true))
  if(f.trades!=null)validateShopCounters(f.trades)
  if(f.shopping!=null)check(validList(f.shopping,g.mode))
  if(f.tickets!=null)check(g.mode!=='horde'&&validTickets(f.tickets))
  if(f.roadPose!==undefined)check(!f.dead&&finite(f.roadPose)&&f.roadPose>0&&f.roadPose<=1.48)
  if(f.impacts!==undefined)check(!f.dead&&validImpactFrame(f.impacts,f.time))
  if(f.roadReturn!=null)check(record(f.roadReturn)&&id(f.roadReturn.id)&&f.roadReturn.id.length<=512&&
    point(f.roadReturn.p)&&Object.keys(f.roadReturn).length===2)
  if(f.keepsakes!=null)check(validKeepsakes(f.keepsakes,point))
  if(f.localStories!=null)check(g.mode!=='horde'&&validStories(f.localStories,point))
  if(f.trailBoxes!=null)check(g.mode!=='horde'&&validBoxes(f.trailBoxes,point,g.mode))
  if(f.postRun!=null)check(g.mode==='survival'&&validPostRun(f.postRun,f.clock))
  if(f.forecourts!==undefined)check(validForecourts(f.forecourts))
  if(f.partner!=null){
    check(record(f.partner)&&validFirstLight(f.partner,{record,point,text:v=>typeof v==='string'&&!!v.trim(),
      integer:(n,min,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(n)&&n>=min&&n<=max}))
    check(validPassbook(f.partner,point))
  }
  if(f.finds!=null)check(Array.isArray(f.finds)&&f.finds.every(n=>point(n?.p)&&
    (n.target==null||point(n.target.p)&&(n.target.goods===undefined||inventory(n.target.goods)))))
  if(f.call!==undefined)check(validCall(f.call))
  if(f.structures!==undefined)check(Array.isArray(f.structures)&&f.structures.length<=128&&
    f.structures.every(s=>record(s)&&(s.rack===undefined||validRack(s))&&
      (s.catchment===undefined||s.type==='collector'&&validCatchment(s.catchment))))
  if(f.doors!==undefined){
    check(Array.isArray(f.doors)&&f.doors.length<=88)
    for(const row of f.doors){
      check(Array.isArray(row)&&id(row[0])&&flag(row[1])&&[2,3,5,6].includes(row.length))
      if(row.length>=5)check(finite(row[2])&&finite(row[3])&&finite(row[4])&&row[4]>0)
      if(row.length===3||row.length===6)check(count(row.at(-1))&&row.at(-1)>=1&&row.at(-1)<=4)
    }
  }
  if(f.lures!==undefined)check(Array.isArray(f.lures)&&f.lures.length<=8&&f.lures.every((row,i)=>
    Array.isArray(row)&&row.length===3&&point(row[0])&&finite(row[1])&&row[1]>=-12000&&row[1]<=32000&&
    finite(row[2])&&row[2]>f.time&&row[2]<=f.time+8&&(!i||row[2]>=f.lures[i-1][2])))
  if(f.raids!==undefined)check(g.mode==='survival'&&validRaidChannel(f.raids))
  if(f.traffic!==undefined){
    check(Array.isArray(f.traffic)&&f.traffic.length===2)
    const [cars,people]=f.traffic
    check(Array.isArray(cars)&&cars.length<=48&&Array.isArray(people)&&people.length<=64)
    const seen=new Set()
    for(const row of cars){
      check(Array.isArray(row)&&!seen.has(row[0])&&(row.length===18||validGetaway(row)))
      seen.add(row[0])
    }
    for(const row of people)check(Array.isArray(row)&&row.length===9)
  }
  if(f.transport!==undefined)vehicleTransition(f.transport,f.dead)
  if(f.mountBursts!==undefined)check(Array.isArray(f.mountBursts)&&f.mountBursts.length<=16&&
    f.mountBursts.every(row=>validBurst(row,f.time)))
  if(f.mountNotice!==undefined){
    const n=f.mountNotice
    check(Array.isArray(n)&&n.length===3&&id(n[0])&&typeof n[1]==='string'&&n[1].length<=160&&finite(n[2]))
  }
  if(f.flight!=null){
    const t=f.transport??g
    check(record(f.flight)&&point(f.flight.origin)&&finite(f.flight.y)&&finite(f.flight.clock)&&
      finite(f.flight.scale)&&f.flight.scale>=.125&&f.flight.scale<=4&&
      !t?.driving&&!t?.passenger&&!t?.pilot&&!t?.board&&!t?.rideBoard)
  }
  if(f.stock!==undefined)check(Array.isArray(f.stock)&&f.stock.every(row=>Array.isArray(row)&&id(row[0])&&
    (row[2]==null||expiries(row[2],row[1]))&&
    (row[4]?.station===undefined||finite(row[4].checked)&&row[4].checked>=0&&finite(row[4].station)&&
      row[4].station>=0&&row[4].station<=row[4].checked+stationMinutes+stationLead)&&
    (row[6]==null||id(row[0])&&validFabrics(row[6],row[1]))&&
    (row[7]===undefined||id(row[0])&&row[1]===null&&validDelivery(row[7]))))
  if(f.exchangePapers!==undefined){
    check(record(f.exchangePapers)&&Array.isArray(f.stock))
    const pending=new Set(Object.keys(f.exchangePapers))
    for(const [key,bag] of f.stock)if(key.endsWith('/exchange')){
      const names=f.exchangePapers[key]
      check(pending.delete(key)&&Array.isArray(names)&&new Set(names).size===names.length&&
        names.every(k=>id(k)&&Object.hasOwn(paperStories,k)&&Number.isSafeInteger(bag?.[k])&&bag[k]>0))
    }
    check(!pending.size)
  }
  if(f.pack!==undefined){
    const p=f.pack
    check(record(p)&&inventory(p.bag)&&inventory(p.loaded)&&inventory(p.equip,id)&&
      (p.fabrics===undefined||validFabrics(p.fabrics,p.bag))&&
      optional(p,['testKit'],flag)&&optional(p,['loanCount'],count)&&optional(p,['actionBar'],validBar)&&
      optional(p,['order'],v=>Array.isArray(v)&&v.every(k=>k===null||id(k)))&&
      optional(p,['heldItem'],v=>validHeld(v,p.bag,p.equip))&&
      optional(p,['perishable'],v=>expiries(v,p.bag))&&optional(p,['prepared'],v=>inventory(v)))
  }
}
