import {campContact} from '../camp-contact.js'
import {change,items,recipeFor,weight} from '../items.js'
import {roomFor} from '../packing.js'
import {hash} from '../geo.js'
import {firstExpiry,splitExpiry} from '../food/freshness.js'
import {finishHarvest,harvestPlan,harvestTime} from '../fieldwork.js'
import {madeForList} from '../shopping.js'
import {craftXP} from '../craft-plan.js'
import {campTag} from './state.js'
import {crateNumber,crateStock} from './harvest.js'
import {rackDishes,rackLeft,rackMinutes} from './rack-time.js'

const cost=(r,n)=>Object.fromEntries(Object.entries(r.cost).map(([id,units])=>[id,units*n]))
const quantity=(id,n)=>items[id].name+(n>1?' × '+n:'')
const describe=bag=>Object.keys(bag).map(id=>quantity(id,bag[id])).join(' + ')
const mark=b=>[b.id,...b.p.map(x=>Math.round(x*100)),Math.round(b.y*100)].join('|')
const stores=(g,b)=>b.type==='stash'&&campContact(g,b)&&campTag(g,b)
const number=(g,b)=>crateNumber(g,b)||b.id

// Mixed trays can outlive a change to their second or third batch even
// if the first date and total count did not change. Include the portions
// actually used within the command's 256-character envelope.
function pricedBatch(count,dates,n){
  const taken=Array.isArray(dates)?splitExpiry(dates,count,n).taken:dates
  return count+'@'+(Array.isArray(taken)?'m'+hash(JSON.stringify(taken)).toString(36):taken??'')
}

// The menu only quotes. No expiry heaps are advanced by opening a page.
// A stale key cannot use a second crate, a new harvest or a younger batch.
function suggest(g,s,jobs,tag,{source,bag,dates,label,token}){
  const plot=source?.type==='plot'
  for(const id of rackDishes){
    const r=recipeFor(id)
    const inputs=Object.keys(r.cost)
    if(inputs.some(k=>!(bag[k]>=r.cost[k])))continue
    const earliest=inputs.map(k=>firstExpiry(dates?.[k]))
    if(earliest.some(t=>t!=null&&t<=g.clock))continue
    const expires=Math.min(...earliest.map(t=>t??Infinity))
    for(let n=1;n<=2;n++){
      const load=cost(r,n),minutes=rackMinutes(id,n)
      if(inputs.some(k=>bag[k]<load[k]))break
      // When harvesting in one pass, replace every unspent part of
      // the crop in the survivor's pack, including seeds and odd fruit.
      const left=plot?{...bag}:{}
      if(plot)for(const k of inputs)change(left,k,-load[k])
      const quote=plot?source.created:inputs.map(k=>pricedBatch(bag[k],dates?.[k],load[k])).join('|')
      const key=['dry',tag,id,n,token,quote].join('~')
      if(key.length>256)continue
      const reason=s.until-g.clock<minutes?'Add timber first':plot?roomFor(g,left):''
      const extra=plot?' · Pack '+describe(left):''
      jobs.push({task:'dry',key,icon:'fire',source,load,id,n,left,expires,minutes,reason,
        from:label,product:quantity(id,n),price:describe(load),packed:plot?describe(left):'',
        label:label+' · '+describe(load)+' → '+quantity(id,n)+' · '+minutes+' min'+extra})
    }
  }
}

function collect(g,s,tag){
  if(rackLeft(g,s)>0)return []
  const {id,n}=s.rack
  const key=['rack',tag].join('~')
  const gain={[id]:n},title='Collect '+quantity(id,n)
  const jobs=[{task:'rack',icon:'pack',label:title,key,reason:roomFor(g,gain)}]
  for(const b of g.structures){
    if(!stores(g,b))continue
    const to=key+'~'+mark(b)
    if(to.length>256)continue
    const full=b.capacity&&weight(crateStock(g,b).bag)+weight(gain)>b.capacity+.00001
    jobs.push({task:'rack',icon:'box',label:title+' to crate '+number(g,b),key:to,crate:b,reason:full?'Crate full':''})
  }
  return jobs
}

export function rackOrders(g,s,tag){
  if(s.rack)return collect(g,s,tag)
  if(s.until<=g.clock)return []
  const jobs=[]
  suggest(g,s,jobs,tag,{bag:g.bag,dates:g.perishable,label:'Pack',token:'pack'})
  for(const b of g.structures){
    if(stores(g,b)){
      suggest(g,s,jobs,tag,{source:b,...crateStock(g,b),
        label:'Crate '+number(g,b),token:mark(b)})
    }else if(b.type==='plot'&&harvestTime(b)<=g.clock&&campContact(g,b)&&campTag(g,b)){
      const {crop}=harvestPlan(g,b)
      suggest(g,s,jobs,tag,{source:b,bag:crop,label:'Harvest '+number(g,b),token:mark(b)})
    }
  }
  return jobs.sort((a,b)=>a.expires-b.expires||a.n-b.n)
}

function withdraw(g,b,load){
  const key=b.id
  g.checkStorage(key)
  const bag=g.cache[key],clock=g.storedExpiry[key]
  for(const [id,n] of Object.entries(load))if(!(bag[id]>=n))return false
  for(const [id,n] of Object.entries(load)){
    if(clock?.[id]!=null){
      const {left}=splitExpiry(clock[id],bag[id],n)
      if(left==null)delete clock[id]
      else g.storeUntil(key,id,left)
    }
    change(bag,id,-n)
  }
  if(clock&&!Object.keys(clock).length)delete g.storedExpiry[key]
  return true
}

// Called with the authority's own fresh order after rechecking reach,
// ignition, remaining fuel, price, identity, capacity and expiry.
export function rackWork(g,s,order){
  if(order.task==='dry'){
    const {source,load,id,n,minutes,left}=order
    if(source?.type==='plot'){
      if(!g.exchange(left))return false
      finishHarvest(g,source,'Packed '+describe(left))
    }else if(source){
      if(!withdraw(g,source,load))return false
    }else if(!g.exchange(Object.fromEntries(Object.entries(load).map(([k,x])=>[k,-x]))))return false
    s.rack={id,n,end:g.clock+minutes}
    g.message('Drying '+quantity(id,n)+' · '+minutes+' min on the fire')
  }else{
    const {id,n}=s.rack
    if(order.crate){
      const b=order.crate
      g.checkStorage(b.id)
      const bag=g.cache[b.id]
      if(b.capacity&&weight(bag)+items[id].weight*n>b.capacity+.00001)return false
      change(bag,id,n)
    }else if(!g.give(id,n))return false
    delete s.rack
    const r=recipeFor(id)
    g.prepared??={}
    g.prepared[id]=(g.prepared[id]||0)+n
    madeForList(g,r,n)
    g.stats.crafted+=n
    g.train(r.skill,craftXP(n))
    g.message((order.crate?'Stored ':'Packed ')+quantity(id,n))
  }
  g.checkMission()
  g.sound('craft',s.p)
  g.gesture={name:'Fixing_Kneeling',length:1.07}
  return true
}
