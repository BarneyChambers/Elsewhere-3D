import {dist} from './geo.js'
import {withinReach,reachRadius} from './vicinity.js'
import {standardRules} from './world-rules.js'

const day=1440
export const batteryMinutes=720,reserveBottles=3

// A setting of one full day cuts the supply at 00:00 on Day 2.
export function utilityCutoff(g,key){
  const days=g.rules?.[key]??standardRules[key]
  return g.mode==='survival'&&days>=0?days*day:Infinity
}

export function utilityReport(g){
  return [['power','Mains power'],['water','Mains water']].map(([key,name])=>{
    const end=utilityCutoff(g,key)
    return name+(g.clock>=end?' off':end===Infinity?' on':' until Day '+(1+end/day))
  }).join(' · ')
}

export function announceOutages(g,start){
  if(Math.floor(start/day)===Math.floor(g.clock/day))return
  for(const key of ['power','water']){
    const end=utilityCutoff(g,key)
    if(start>=end||g.clock<end)continue
    const note=key==='power'?'Mains power is off. Use a hearth for cooking and a battery for 12 hours of fridge cooling.':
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

export function fillBottle(g,source){
  const taps=g.space.nearby(g.p,'fixtures',3.61,g.room).filter(f=>
    f.type==='water'&&(!source||source===f)&&(!f.room||f.room===g.room?.id)&&(!f.site||g.canUseService(f))&&
    g.space.cast(g.p,g.y+1.2,f.p,f.y+.26,.025)>1-.71/Math.max(.8,dist(g.p,f.p)))
  const tap=taps.find(f=>remaining(g,f)>0)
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

function poweredUntil(g,key){
  return Math.max(utilityCutoff(g,'power'),g.fridges[key]?.backup||0)
}

// Dates stay in ordinary minutes so every transfer retains the actual
// freshness left. Apply only elapsed cooling, including on unloaded tiles.
// Check the old interval before starting a battery so gaps stay warm.
export function settleFridge(g,key){
  const unit=g.fridges[key]
  if(!unit||unit.checked>=g.clock)return
  const cold=Math.min(g.clock,poweredUntil(g,key))-unit.checked
  unit.checked=g.clock
  if(cold<=0)return
  const times=g.storedExpiry[key]
  for(const id in times)times[id]+=cold*.75
}

export function fridgeStatus(g,key){
  if(g.clock<utilityCutoff(g,'power'))return 'Mains power · Food ages at quarter speed'
  const left=poweredUntil(g,key)-g.clock
  return left>0?'Battery · '+Math.ceil(left/60)+' h of cooling left':'No power · Food spoils at normal speed'
}

export function freshnessHours(g,key,expiry){
  const left=Math.max(0,expiry-g.clock)
  const cold=key?Math.max(0,poweredUntil(g,key)-g.clock):0
  return Math.ceil((left+Math.min(left*3,cold*.75))/60)
}

export function needsBattery(g,key){
  return g.clock>=poweredUntil(g,key)
}

export function powerFridge(g,f){
  const unit=g.fridges[f?.id]
  if(f?.fitting!=='fridge'||!unit||!needsBattery(g,f.id)||!g.bag.cell)return false
  // A streamed room may have new objects by the time a panel is used.
  // Match the saved appliance by ID and check its current floor and reach.
  const room=g.space.room(g.p,g.y)
  const live=g.space.nearby(g.p,'containers',reachRadius,room).find(c=>c.id===f.id&&c.fitting==='fridge')
  if(!withinReach(g,live,room)||live!==f&&!withinReach(g,f,room))return false
  g.checkStorage(f.id)
  if(!g.give('cell',-1))return false
  unit.backup=g.clock+batteryMinutes
  g.checkMission()
  g.sound('light')
  g.message('Refrigerator running on battery · 12 hours')
  return true
}
