import {clamp,dist} from './geo.js'
import {isBike} from './cycles/catalogue.js'
import {coachPlan} from './coach/plan.js'
import {driveControls} from './drive-input.js'
import {paceWindow} from './pace-window.js'
import {approachPin,samePin,scanArrival,setPin} from './pace-arrival.js'
import {petrolSpec,rangeKm,remainingLitres} from './petrol.js'
import {keyName} from './control-labels.js'

// A local accelerator stop. The vehicle still sees ordinary driver inputs,
// including in prediction and on the dedicated host. No new command, speed
// override, braking force, fuel credit or field on a saved vehicle.
const seats=new WeakMap()
export const paces=[
  {id:'town',name:'Town',kph:32,accel:1.94},
  {id:'eco',name:'Eco',kph:64,accel:2.89},
  {id:'open',name:'Open',kph:80,accel:4.1}
]
export function canPace(g,v){
  return !!v&&g.driving===v.id&&!g.dead&&!g.flight&&!g.board&&!g.passenger&&!g.benchmark&&
    !v.tumble&&v.hp>0&&v.fuel>0&&!(isBike(v)&&coachPlan(v).pedal)
}
export function paceState(g){
  const s=seats.get(g)
  if(!s)return
  if(s.id!==g.driving||!canPace(g,g.vehicles[g.driving])){
    seats.delete(g)
    return
  }
  return s
}

// Use the navigator only for the complete, current driving route to
// this pin. A walking leg, missed turn or stale plan is a direct estimate.
function remainingDrive(g,direct){
  const {route,routePlan:plan,navigator:nav,directions}=g
  if(!route?.length||plan?.mode!=='drive'||plan.p!==route||nav?.path!==route||
    nav.lastDistance>8||nav.missedTurn||directions?.bearing||!Number.isFinite(directions?.remaining))return
  const end=dist(route.at(-1),g.marker)
  if(end>7)return
  return Math.max(direct,directions.remaining+end)
}

// Up to 24 checkpoints. Use the vehicle's own distance and petrol meter,
// or net pack charge including regeneration. Do not quote a range for an
// electric bike before measuring it, or extrapolate a charging descent.
function meter(g,v,s){
  const metres=v.metres||0
  const spent=s.electric?100-v.fuel:v.fuelLog?.litres||0
  const samples=s.samples
  // An authoritative correction can retract the latest predicted tick.
  while(samples.length&&(metres<samples.at(-1).metres||spent<samples.at(-1).spent-(s.electric?2:0)))samples.pop()
  if(!samples.length||metres-samples.at(-1).metres>=10)samples.push({metres,spent})
  if(samples.length>24)samples.shift()
  const first=samples[0]
  const distance=metres-first.metres,cost=spent-first.spent
  const rated=s.electric?null:rangeKm(v)*1000
  const left=s.electric?v.fuel:remainingLitres(v)
  // A long closed-throttle descent can be almost free. Don't claim a
  // tankful will last thousands of kilometres on the next stretch.
  const coasting=distance>=100&&cost>0&&cost/distance<(s.electric?.00005:petrolSpec(v).perMetre*.17)
  const measured=distance>=100&&cost>0&&!coasting
  const range=measured?left*distance/cost:coasting?null:rated
  const direct=g.marker?dist(v.p,g.marker):null
  const route=direct!=null?remainingDrive(g,direct):null
  const pin=route??direct
  const reserve=measured&&pin>10?left-pin*cost/distance:null
  s.trip={distance,measured,range,rated,pin,left,reserve,coasting,routed:route!=null,rate:measured?cost*(s.electric?1000:100000)/distance:null,
    charging:s.electric&&distance>=100&&cost<0,short:range!=null&&pin!=null&&pin>10&&pin>range}
}
function scan(g,v,s){
  s.window=paceWindow(g,v,s.profile)
  s.sameDeck=scanArrival(g,v,s)
  s.at=g.time;s.metres=v.metres||0;s.next=g.time+(g.speed>.5?.198:.73)
  meter(g,v,s)
}
function advise(g,v,s){
  const {limits,slope}=s.window
  const speed=Math.max(0,v.v||0)
  const moved=Math.max(0,(v.metres||0)-s.metres)
  const coast=Math.max(.15,(s.bike?1.04:1.73)+9.81*slope)
  let target=Infinity
  for(const road of limits){
    const ahead=Math.max(0,road.distance-moved)
    const room=Math.max(0,ahead-.32*speed)
    const allowed=Math.sqrt((road.cap/3.6)**2+2*coast*room)
    if(allowed>=target)continue
    s.ahead=ahead
    s.road=road
    target=allowed
  }
  s.target=target
  s.cue=speed>target+(s.cue==='Brake'?.74:1.12)?'Brake':speed>target+(s.cue?.18:.32)?'Lift':''
  s.close=false
  if(s.pin)approachPin(g,v,s,coast)
}
export function toggleArrival(g){
  const s=paceState(g)
  if(!s)return false
  const v=g.vehicles[g.driving]
  if(Math.hypot(v.v||0,v.lateral||0)>.35)return false
  const armed=samePin(g,s)
  if(!armed&&(!g.marker||dist(v.p,g.marker)<4)){
    g.message('Choose a map pin at least 4 m away.',3,'road-pace')
    return false
  }
  setPin(g,s,armed?null:g.marker)
  s.release=false
  scan(g,v,s);advise(g,v,s)
  g.message(s.pin?'Ease near pin on · You control the brakes.':'Ease near pin off',3,'road-pace')
  return true
}
export function selectPace(g,id,settings){
  const old=paceState(g)
  if(id==='off'){
    seats.delete(g)
    if(old)g.message('Road pace off · Full throttle available',2.5,'road-pace')
    return !!old
  }
  const v=g.vehicles[g.driving],profile=paces.find(p=>p.id===id)
  if(!profile)return false
  if(!canPace(g,v)){
    g.message('Road pace needs a working motor and the driver’s seat',3,'road-pace')
    return false
  }
  if(old?.profile===profile)return true
  const bike=isBike(v)&&coachPlan(v)
  const previous=old?.trip.measured?{name:old.profile.name,trip:old.trip}:old?.previous
  const toggle=!!settings?.toggleForward
  const s={id:v.id,profile,bike:!!bike,electric:!!bike.electric,pedal:0,samples:[],previous,toggle}
  if(old&&samePin(g,old))setPin(g,s,old.pin)
  scan(g,v,s);advise(g,v,s)
  seats.set(g,s)
  const drive=(toggle?'Tap ':'Hold ')+keyName('gas')+(toggle?' or hold RT.':' or RT.')
  const ease=toggle?'Lift means tap again or release RT.':'Lift means release the throttle.'
  g.message(profile.name+' · '+drive+' '+ease+' You control the brakes. '+keyName('pace')+' turns it off.',6,'road-pace')
  return true
}
export const togglePace=(g,settings)=>selectPace(g,paceState(g)?'off':'eco',settings)

// A held keyboard accelerator can only become a smaller trigger pull.
// Never oppose the player's brake, handbrake, reversing, creep or burnout.
// Integrate the acceleration error so a hill or a heavy trailer can call
// for more power, but never more than the driver is asking for.
export function paceInput(g,input,dt,settings){
  const s=paceState(g)
  if(!s)return
  if(settings)s.toggle=!!settings.toggleForward
  const v=g.vehicles[s.id]
  if(s.pin&&!samePin(g,s)){
    // The game clears a reached waypoint three metres out. Never surge
    // back to the road speed if the driver is still pressing the pedal.
    s.release=s.close&&(!g.marker&&dist(v.p,s.pin)<4||!!s.returnId)
    setPin(g,s,null)
    s.next=g.time
  }
  if(g.time>=s.next||g.time<s.at||Math.abs((v.metres||0)-s.metres)>5)scan(g,v,s)
  advise(g,v,s)
  const {gas,opposed,lock,slow}=driveControls(input)
  s.override=lock||opposed?'Brake held':v.v<-.019?'Reverse':gas<0?'Braking':slow?'Creep':''
  if(!gas&&s.cue==='Lift')s.cue=''
  if(s.override||gas<=0){
    s.pedal=0
    s.release=false
    return
  }
  const space=s.target-(v.v||0)
  const desire=clamp(space*1.27,-1.2,s.profile.accel)
  const step=clamp(dt,0,.065)
  if(s.release||s.cue||space<-.32)s.pedal=0
  else if(v.nextGear||v.shift>0)s.pedal=Math.min(s.pedal,.37,gas)
  else s.pedal=clamp(s.pedal+step*.36*(desire-clamp(v.accel||0,-4,8)),0,gas)
  if(s.pedal>=gas)return
  if(s.release)s.override='Lift to resume'
  input.w=false
  input.pad={...input.pad,gas:s.pedal,opposed:false}
}
