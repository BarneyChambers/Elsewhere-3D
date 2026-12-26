import {campContact} from '../camp-contact.js'
import {items} from '../items.js'
import {roomFor} from '../packing.js'
import {phrase} from '../message-format.js'
import {packAt} from '../food/freshness.js'
import {bracedHealth,builtHealth,campTag,campTarget,defence,impact,rating,salvagePart} from './state.js'
import {doHarvest,harvestOrders} from './harvest.js'
import {rackOrders,rackWork} from './rack.js'
import {feedHearth} from './rack-time.js'

export function workReach(g,s){
  if(g.benchmark||g.health<=0||g.seat||g.swimming||g.support||g.air||g.descent||g.vault||g.interaction)
    return 'Stand on solid ground with your hands free'
  if(!campContact(g,s))return 'Stand beside it on the same floor with a clear path'
  return ''
}

// Only the current, explicit camp offer gets a shortcut. An adjacent
// stash must never take over the journal while a door or pile is aimed.
export function campAtHand(g){
  const s=g?.prompt?.item
  if(g?.prompt?.action!=='build'||!s||!items[s.type]?.place||g.placement||g.benchmark||
    !g.structures.includes(s)||workReach(g,s))return
  return {group:g.mode==='survival'?'Shelter':'Camp',campView:'bench',campItem:s.id}
}

function defenceJob(s){
  if(!(s.hp>0)||s.hp>builtHealth)return
  if(s.hp>=rating(s))return {
    task:'brace',label:phrase('camp.work.rivet','Rivet to {hp} health · 1 scrap metal',{hp:bracedHealth}),
    delta:{scrap:-1},hp:bracedHealth
  }
  const mat=s.type==='snare',hp=Math.min(rating(s),s.hp+impact(s)*(mat?3:4))
  return {task:'mend',hp,delta:mat?{wire:-1}:{wood:-1},
    label:mat?phrase('camp.work.rewire','Rewire to {hp} health · 1 wire',{hp}):
      phrase('camp.work.reslat','Replace slats to {hp} health · 1 timber',{hp})}
}

function fireJobs(g,s,tag){
  const remaining=s.until-g.clock,jobs=[]
  if(remaining<=420)jobs.push({
    task:remaining>0?'feed':'light',icon:'fire',delta:{wood:-1},
    label:remaining>0?'Add 7 hours · 1 timber':'Rekindle for 7 hours · 1 timber'
  })
  if(remaining>0){
    const id=g.bag.dirty?'dirty':'water'
    jobs.push({task:'quench'+id,icon:'drop',delta:{[id]:-1,empty:1},
      label:phrase('camp.work.douse','Put out · 1 {water}',{water:items[id].name.toLowerCase()})})
  }
  return jobs.concat(rackOrders(g,s,tag))
}

function bottleJobs(g,s){
  // A complete exchange can free a slot for the filled bottles. Check
  // every amount from largest to smallest, including that discontinuity.
  const jobs=[]
  for(let n=Math.min(Math.floor(s.litres),g.bag.empty||0);n>=1;n--){
    const delta={empty:-n,water:n}
    if(n>1&&(jobs.length||roomFor(g,delta)))continue
    jobs.push({task:'draw'+n,icon:'drop',delta,
      label:n===1?'Fill 1 bottle':phrase('camp.work.draw','Fill {n} bottles',{n})})
  }
  if(s.litres>=1&&g.water<100)jobs.push({task:'sip',icon:'drop',
    label:phrase('camp.work.sip','Drink 1 L here · No bottle needed')})
  return jobs
}

export function workOrders(g,s){
  const tag=campTag(g,s)
  if(!tag||workReach(g,s))return []
  g=packAt(g)
  if(s.type==='plot')return harvestOrders(g,s,tag)
  const jobs=defence(s)?[defenceJob(s)]:s.type==='fire'?fireJobs(g,s,tag):
    s.type==='collector'?bottleJobs(g,s):[]
  const part=salvagePart(s)
  if(part)jobs.push({task:'strip',icon:'trash',label:phrase('camp.work.strip','Dismantle for 1 {part}',
    {part:items[part].name.toLowerCase()})})
  else if(defence(s)&&roomFor(g,{[s.type]:1}))jobs.push({task:'ground',icon:'box',label:'Clear and set kit at feet'})
  return jobs.filter(Boolean).map(job=>{
    if(job.key)return job
    if(!job.delta)return {...job,key:job.task+'~'+tag}
    const missing=Object.keys(job.delta).find(id=>job.delta[id]<0&&!(g.bag[id]>0))
    const reason=missing?phrase('camp.work.missing','Bring {item}',{item:items[missing].name.toLowerCase()}):
      roomFor(g,job.delta)
    return {...job,key:job.task+'~'+tag,reason}
  })
}

export function campWork(g,key){
  if(typeof key!=='string'||key.length>256||g.serverReplica)return false
  const s=campTarget(g,key.split('~')[1])
  const order=s&&workOrders(g,s).find(job=>job.key===key)
  if(order&&!order.reason&&s.type==='plot')return doHarvest(g,s,order)
  if(order?.task==='sip'){
    s.litres--
    g.water=Math.min(100,g.water+items.water.water)
    g.gesture={name:'Interact',length:.76}
    g.sound('drink')
    g.message(phrase('camp.work.drank','Drank 1 L of rainwater'))
    return true
  }
  if(!order?.reason&&(order?.task==='dry'||order?.task==='rack'))return rackWork(g,s,order)
  if(order?.task==='strip')return g.removeBuild(s)
  if(order?.task==='ground')return g.removeBuild(s,'ground')
  if(!order||order.reason||!g.exchange(order.delta)){
    g.message(order?.reason||'The job changed. Check your camp again.')
    return false
  }
  let result
  if(order.hp){
    s.hp=order.hp
    result=phrase('camp.work.strength','{item} · {hp} health',{item:items[s.type].name,hp:s.hp})
  }else if(s.type==='collector'){
    s.litres-=order.delta.water
    result=phrase('camp.work.bottles','Spring water × {n}',{n:order.delta.water})
  }else if(order.delta.wood){
    feedHearth(g,s)
    result=phrase('camp.work.fuel','Campfire · {minutes} min left',{minutes:Math.ceil(s.until-g.clock)})
  }else{
    s.until=g.clock
    result=s.rack?'Campfire out · Check the drying rack':'Campfire out · Safe to move'
  }
  g.sound(order.hp?'build':order.delta.wood?'kindle':'pour',s.p)
  g.gesture={name:'Fixing_Kneeling',length:1.07}
  g.message(result)
  return true
}
