import {campContact} from '../camp-contact.js'
import {canIrrigate,finishHarvest,harvestPlan,harvestTime,tendPlot} from '../fieldwork.js'
import {items,change,weight} from '../items.js'
import {dist2} from '../geo.js'
import {relativePlace} from '../map-bearing.js'
import {mixExpiry,stockAt} from '../food/freshness.js'
import {phrase} from '../message-format.js'
import {campTag} from './state.js'

export const crateStock=(g,s)=>stockAt(g.cache[s.id],g.storedExpiry?.[s.id],g.clock)

// Different crates can share a rounded bearing. Prefer the permanent
// placement number, which survives sorting, moves and streamed room frames.
export function crateNumber(g,s){
  const serial=/^camp\/(\d+)$/.exec(s.id)
  if(serial)return '№ '+serial[1]
  const crates=g.structures.filter(b=>b.type===s.type)
  return crates.length>1?'№ '+(crates.indexOf(s)+1):''
}

const position=s=>[s.id,...s.p.map(v=>Math.round(v*100)),Math.round(s.y*100)].join('|')

// Inventory shortcuts still take compost first. The workbench lets
// the grower choose which reserve to spend without dropping anything.
function growingOrders(g,plot,tag,cycle,remaining){
  const jobs=[],minutes=Math.ceil(remaining)
  const compost='compost~'+tag+'~'+cycle
  if(g.bag.compost&&compost.length<=256)jobs.push({task:'compost',key:compost,icon:'craft',
    label:phrase('camp.plot.compost','1 compost · {minutes} min sooner',{minutes:Math.min(minutes,360)})})
  for(const b of g.structures){
    if(!canIrrigate(g,plot,b)||!campTag(g,b))continue
    const litres=Math.floor(b.litres)
    const key=['waterCrop',tag,cycle,position(b),litres].join('~')
    if(key.length>256)continue
    const source=crateNumber(g,b)||relativePlace(g.p,b.p)
    jobs.push({task:'waterCrop',key,barrel:b,icon:'drop',
      label:phrase('camp.plot.water','1 L from barrel {source} · {minutes} min sooner',{source,minutes:Math.min(minutes,180)})})
  }
  return jobs
}

// The workbench already checked the player against the bed. Both ends
// of a transfer must be in hand, even when the crate is a metre away on
// the other side of a wall. No network request supplies goods or dates.
export function harvestOrders(g,plot,tag){
  const left=harvestTime(plot)-g.clock
  const cycle=[plot.created,plot.pear?'pear':plot.crop||'greens',plot.greens??3].join('|')
  if(left>0)return growingOrders(g,plot,tag,cycle,left)
  const {crop,blocked}=harvestPlan(g,plot)
  const jobs=[{task:'pick',key:'pick~'+tag+'~'+cycle,label:'Harvest to pack',icon:'pack',reason:blocked}]
  const crates=[]
  for(const s of g.structures){
    if(s.type!=='stash'||!campContact(g,s)||!campTag(g,s))continue
    const where=[crateNumber(g,s),relativePlace(g.p,s.p)].filter(Boolean).join(' · ')
    const token=position(s)
    const key='storeCrop~'+tag+'~'+cycle+'~'+token
    if(key.length>256)continue
    const reason=s.capacity&&weight(crateStock(g,s).bag)+weight(crop)>s.capacity+.00001?'Crate full':''
    const label=phrase('camp.pick.crate','Harvest to crate · {where}',{where})
    crates.push({task:'storeCrop',key,label,icon:'box',crate:s,reason})
  }
  crates.sort((a,b)=>dist2(g.p,a.crate.p)-dist2(g.p,b.crate.p))
  return [...jobs,...crates]
}

// Called only with a newly matched order. Settle old produce first and
// preserve separate expiry batches instead of refreshing a whole stack.
export function doHarvest(g,plot,order){
  if(order.task!=='storeCrop')return tendPlot(g,plot,order.barrel)
  const id=order.crate.id
  g.checkStorage(id)
  const bag=g.cache[id],{crop,contents}=harvestPlan(g,plot)
  if(order.crate.capacity&&weight(bag)+weight(crop)>order.crate.capacity+.00001)return false
  for(const [item,n] of Object.entries(crop)){
    const life=items[item].perish
    if(life)g.storeUntil(id,item,mixExpiry(g.storedExpiry[id]?.[item],bag[item]||0,g.clock+life,n))
    change(bag,item,n)
  }
  finishHarvest(g,plot,phrase('camp.pick.stored','In the crate · {contents}',{contents}))
  return true
}
