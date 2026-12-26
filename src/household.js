import {coolExpiry,firstExpiry} from './food/freshness.js'
import {dist2} from './geo.js'
import {campContact} from './camp-contact.js'
import {phrase} from './message-format.js'
import {withinReach,reachRadius} from './vicinity.js'
import {standardRules} from './world-rules.js'

const day=1440
export const batteryMinutes=720,reserveBottles=3
export const stationMinutes=day,stationLead=day/2
export const floorPower=(g,id)=>g.floorSupply?.[id]||0
export const floorHours=(g,id)=>Math.max(0,Math.ceil((floorPower(g,id)-g.clock)/60))

// A setting of one full day cuts the supply at 00:00 on Day 2.
export function utilityCutoff(g,key){
  const days=g.rules?.[key]??standardRules[key]
  return g.mode==='survival'&&days>=0?days*day:Infinity
}

export function utilityReport(g){
  return [['power','Mains power'],['water','Mains water']].map(([key,name])=>{
    const end=utilityCutoff(g,key)
    return name+(g.clock>=end?' off':end===Infinity?' on':' until Day '+(1+end/day))
  }).join(' · ')+floorReport(g)
}

function floorReport(g){
  const hours=floorHours(g,g.room?.id)
  if(!hours)return ''
  return g.clock<utilityCutoff(g,'power')?' · Station on standby':' · Station '+hours+' h left'
}

export function announceOutages(g,start){
  if(Math.floor(start/day)===Math.floor(g.clock/day))return
  for(const key of ['power','water']){
    const end=utilityCutoff(g,key)
    if(start>=end||g.clock<end)continue
    const note=key==='power'?'Mains power is off. Connect a battery station indoors for 24 hours, or use a hearth and a fridge battery.':
      'Mains water is off. Each sink has three bottles in reserve.'
    g.log(note)
    g.message(note,6)
  }
}

// Only indoor sinks use the household supply. Public fountains, yard
// taps, rain barrels and natural water keep their own collection rules.
function remaining(g,f){
  return f.room&&g.clock>=utilityCutoff(g,'water')?g.taps[f.id]??reserveBottles:Infinity
}

export function tapLabel(g,f){
  const n=remaining(g,f)
  return n===Infinity?f.name:n?'Fill bottle · '+n+' in reserve':'Sink empty'
}

// The pack, centre ray and nearby choices must all reach the same spout.
// Ignore the sink's own unit, never the last stretch of wall behind it.
export function tapReach(g,f,room=g.room){
  if(f.room!==room?.id||g.driving||g.passenger||g.board||g.flight||g.pilot||g.helm||g.trainTrip||
    g.support||g.vault||g.descent||g.air||g.seat||Math.abs(f.y-g.y-.85)>1.2||dist2(g.p,f.p)>3.61**2)return false
  return f.site?g.canUseService(f):g.space.cast(g.p,g.y+1.2,f.p,f.y+.26,.025,f.id)>.985
}

function fillBarrel(g,s){
  if(!g.structures.includes(s)||!campContact(g,s)||g.swimming||g.air||g.seat||g.vault||g.descent||g.support)return false
  if(s.litres<1)g.message(s.catchment==='covered'?
    phrase('camp.rain.move','Move the barrel out from under cover'):'Waiting for rain')
  else if(!g.bag.empty)g.message(g.water<100?
    phrase('camp.rain.noBottle','Bring an empty bottle or drink here at the camp workbench'):'Bring an empty bottle')
  else if(!g.exchange({empty:-1,water:1}))g.message('Backpack full')
  else{
    s.litres--
    g.gesture={name:'Interact',length:.76}
    g.message('Filled a water bottle')
    g.sound('pour')
    return true
  }
  return false
}

export function fillBottle(g,source){
  if(source?.type==='collector')return fillBarrel(g,source)
  if(!source&&g.prompt?.action==='build'&&g.prompt.item?.type==='collector')return fillBarrel(g,g.prompt.item)
  const room=g.space.room(g.p,g.y)
  const taps=g.space.nearby(g.p,'fixtures',3.61,room).filter(f=>
    f.type==='water'&&(!source||source===f)&&tapReach(g,f,room))
  const tap=taps.find(f=>remaining(g,f)>0)
  if(!source&&!tap){
    const barrel=g.structures.find(b=>b.type==='collector'&&b.litres>=1&&campContact(g,b))
    if(barrel)return fillBarrel(g,barrel)
  }
  if(!tap&&(source||!g.nearWater())){
    g.message(taps.length?'Sink empty · Try a rain barrel or another sink':'Move closer to water')
    return false
  }
  const kind=tap?'water':'dirty'
  if(!g.exchange({empty:-1,[kind]:1})){g.message('Backpack full');return false}
  const n=tap?remaining(g,tap):Infinity
  if(n!==Infinity)g.taps[tap.id]=n-1
  g.gesture={name:'Interact',length:.76}
  g.message(!tap?'Collected untreated water':n===Infinity?'Filled a bottle':'Filled a bottle · '+(n-1)+' in reserve')
  g.sound('pour')
  return true
}

// Copy the floor deadline onto the appliance. A refrigerator on an
// unloaded tile still owes its old cooling interval, even after its
// station has expired and the entry on the lighting map is gone.
export function connectFridge(g,f){
  const unit=g.fridges[f.id]??={checked:g.clock}
  const until=floorPower(g,f.room)
  if(until>g.clock&&unit.station!==until){
    settleFridge(g,f.id)
    unit.station=until
  }
}

export function connectFloor(g){
  if(!g.bag.powerStation||g.driving||g.flight||g.trainTrip||g.passenger||g.helm||g.pilot)return false
  const end=utilityCutoff(g,'power')
  if(g.clock+stationLead<end){
    g.message(end===Infinity?'The mains will stay on':'Wait until the last 12 hours of mains power')
    return false
  }
  const room=g.space.room(g.p,g.y)
  if(!room?.zones||!room.id||!room.box){
    g.message('Connect inside a building with wired lighting')
    return false
  }
  if(floorPower(g,room.id)>g.clock){
    g.message('A battery station is already connected here')
    return false
  }
  if(!g.give('powerStation',-1))return false
  const floors=g.floorSupply??={}
  for(const key of Object.keys(floors))if(floors[key]<=g.clock)delete floors[key]
  floors[room.id]=Math.max(g.clock,end)+stationMinutes
  // Do not roll hidden shelves to power them. A first search after
  // installation picks up the remaining interval in connectFridge.
  const [x,z,right,back]=room.box
  const reach=Math.hypot(right-x,back-z)+1
  for(const f of g.space.nearby(g.p,'containers',reach,room)){
    if(f.fitting==='fridge'&&f.room===room.id&&Object.hasOwn(g.fridges,f.id))connectFridge(g,f)
  }
  g.sound('light')
  const status=end>g.clock?'On standby · 24 hours when the mains fail':'24 hours of power on this floor'
  g.log('Battery station · '+status)
  g.message(status,4)
  return true
}

function poweredUntil(g,key){
  const unit=g.fridges[key]
  return Math.max(utilityCutoff(g,'power'),unit?.backup||0,unit?.station||0)
}

// Read-only preview for provisions in a known fridge. Only elapsed
// cooling counts, never future hours on a battery or a new station.
export function coolingCredit(g,key){
  const unit=g.fridges?.[key]
  return unit?Math.max(0,Math.min(g.clock,poweredUntil(g,key))-unit.checked)*.75:0
}

// Dates stay in ordinary minutes so every transfer retains the actual
// freshness left. Apply only elapsed cooling, including on unloaded tiles.
// Check the old interval before starting a battery so gaps stay warm.
export function settleFridge(g,key){
  const unit=g.fridges[key]
  if(!unit||unit.checked>=g.clock)return
  const credit=coolingCredit(g,key)
  unit.checked=g.clock
  if(!credit)return
  const times=g.storedExpiry[key]
  for(const id in times)times[id]=coolExpiry(times[id],credit)
}

export function fridgeStatus(g,key){
  if(g.clock<utilityCutoff(g,'power'))return 'Mains power · Food ages at quarter speed'
  const left=poweredUntil(g,key)-g.clock
  const label=g.fridges[key]?.station>g.clock?'Battery station':'Battery'
  return left>0?label+' · '+Math.ceil(left/60)+' h of cooling left':'No power · Food spoils at normal speed'
}

export function freshnessHours(g,key,expiry){
  const left=Math.max(0,firstExpiry(expiry)+(key?coolingCredit(g,key):0)-g.clock)
  const cold=key?Math.max(0,poweredUntil(g,key)-g.clock):0
  return Math.ceil((left+Math.min(left*3,cold*.75))/60)
}

export function needsBattery(g,key){
  return g.clock>=poweredUntil(g,key)
}

export function powerFridge(g,f,source){
  const unit=g.fridges[f?.id]
  if(f?.fitting!=='fridge'||!unit||!needsBattery(g,f.id))return false
  if(source!=null&&source!=='powerStation'||!g.bag[source??'cell'])return false
  // A streamed room may have new objects by the time a panel is used.
  // Match the saved appliance by ID and check its current floor and reach.
  const room=g.space.room(g.p,g.y)
  const live=g.space.nearby(g.p,'containers',reachRadius,room).find(c=>c.id===f.id&&c.fitting==='fridge')
  if(!withinReach(g,live,room)||live!==f&&!withinReach(g,f,room))return false
  if(source==='powerStation')return !!room&&room.id===live.room&&connectFloor(g)
  g.checkStorage(f.id)
  if(!g.give('cell',-1))return false
  unit.backup=g.clock+batteryMinutes
  g.checkMission()
  g.sound('light')
  g.message('Refrigerator running on battery · 12 hours')
  return true
}
