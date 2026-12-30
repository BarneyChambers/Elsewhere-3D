import {dist,hash} from '../geo.js'
import {packAt} from '../food/freshness.js'
import {shoppingPlan} from '../shopping.js'
import {roomFor} from '../packing.js'
import {marketDay,localCounter,costOf,buyOrder} from '../trade.js'
import {nearbyOffers} from './offers.js'
import {soloCounter} from '../world-depth/cash/client/bind.js'
import {boundCounter,purchaseKey,retryCounterPurchase,roomMarket,basketKey} from './counter-binding.js'

// A target for coins is a reserve. Purchases never assume the player
// will sell something else along the way to finance the next stop.
function budget(g,plan){
  const cash=g.bag.coins||0
  const reserve=Math.min(cash,plan.need.get('coins')?.wanted||0)
  return {reserve,available:cash-reserve}
}
function requested(plan){
  return new Map([...plan.need.values()].filter(r=>r.left).map(r=>[r.id,r.left]))
}
const byUnit=(a,b)=>a.price-b.price||(a.id<b.id?-1:a.id>b.id?1:0)

// Finish as many lines as possible at this stop, then fill remaining
// space in the budget with the cheapest units. The order only depends
// on the quantities, never the order in which shelves loaded.
function select(offers,needs,cash){
  const lines=[],rest=[]
  let units=0,complete=0,total=0
  function add({id,price},n){
    lines.push({id,n,price})
    units+=n
    total+=n*price
    if(n===needs.get(id))complete++
  }
  const cover=a=>needs.get(a.id)*a.price
  const choices=offers.filter(o=>needs.get(o.id)&&o.count)
  choices.sort((a,b)=>cover(a)-cover(b)||byUnit(a,b))
  for(const o of choices){
    if(o.count>=needs.get(o.id)&&cover(o)<=cash-total)add(o,needs.get(o.id))
    else rest.push(o)
  }
  for(const o of rest.sort(byUnit)){
    const n=Math.min(o.count,needs.get(o.id),Math.floor((cash-total)/o.price))
    if(n)add(o,n)
  }
  return {lines,units,total,complete}
}

function receipt(day,key,lines){
  // Used only to detect a stale button. The host builds every line again
  // from its own shopping list, position, purse and shelf.
  return [day,hash(key,0).toString(36),...lines.map(r=>r.id+'~'+r.n+'~'+r.price)].join('.')
}

export function counterOrder(g,counter,ticket=marketDay(g,counter)){
  if(!g.shopping?.length)return
  const pack=packAt(g),plan=shoppingPlan(pack),needs=requested(plan)
  const offers=Object.entries(ticket.shelf).map(([id,count])=>({id,count,price:costOf(id)}))
  const {reserve,available}=budget(g,plan)
  const order=select(offers,needs,available)
  if(!order.units)return
  const change={coins:-order.total}
  for(const {id,n} of order.lines)change[id]=n
  const seat=roomMarket(g),tracked=seat||soloCounter(g)&&boundCounter(g)
  let key
  if(tracked&&order.lines.length===1){
    const {id,n}=order.lines[0]
    key=purchaseKey(g,counter,ticket,id,n)
  }else if(seat){
    key=basketKey(g,counter,ticket,order.lines)
  }else{
    // Dropping the purchases can recreate the same list after rejoining.
    key=receipt(ticket.day,counter.id,order.lines)
    if(!tracked&&g.stats?.traded)key+='.r'+g.stats.traded.toString(36)
    if(tracked)key+='.'+order.lines.map(({id})=>ticket.shelf[id]).join('~')
  }
  return {...order,reserve,available,change,error:roomFor(pack,change),key}
}

// Preserve the action's boolean contract. A recovered acknowledgement is a
// successful receipt read, but it must not trigger a second save or sound.
export function checkoutReceipt(g,key){
  const f=localCounter(g)
  if(f&&typeof key==='string')return retryCounterPurchase(g,f,marketDay(g,f),key)
}

export function checkout(g,key){
  if(g.serverReplica&&g.counterVersion===1)return false
  const f=localCounter(g)
  if(!f||typeof key!=='string')return false
  const ticket=marketDay(g,f),proposal=counterOrder(g,f,ticket)
  if(!proposal||proposal.key!==key||proposal.error){
    if(retryCounterPurchase(g,f,ticket,key))return false
    g.message(proposal?.error||'List or offer changed')
    return false
  }
  return buyOrder(g,f,proposal.lines)
}

function better(a,b){
  return !b||a.complete>b.complete||a.complete===b.complete&&(
    a.units>b.units||a.units===b.units&&(a.total<b.total||
      a.total===b.total&&(a.walk<b.walk||a.walk===b.walk&&a.key<b.key)))
}

// Up to three stops. Compare one counter at a time, then deduct its
// quantities and cost before looking for the next one.
export function shopRun(g,plan=shoppingPlan(g)){
  const needs=requested(plan),{reserve,available}=budget(g,plan)
  const run={available,reserve,total:0,stops:[],listed:0,missing:needs.size}
  if(!needs.size)return run
  const stores=new Map(),listed=new Set()
  nearbyOffers(g,offer=>{
    if(!needs.has(offer.id))return
    listed.add(offer.id)
    const {key,day,p,name,distance}=offer
    if(!stores.has(key))stores.set(key,{key,day,p,name,distance,offers:[]})
    stores.get(key).offers.push(offer)
  })
  run.listed=listed.size
  let start=g.p
  while(run.stops.length<3&&needs.size&&run.total<available){
    let best
    for(const {key,day,p,name,distance,offers} of stores.values()){
      const order=select(offers,needs,available-run.total)
      if(!order.units)continue
      const stop={key,day,p,name,distance,walk:dist(start,p),...order}
      if(better(stop,best))best=stop
    }
    if(!best)break
    run.stops.push(best)
    run.total+=best.total
    stores.delete(best.key)
    start=best.p
    for(const {id,n} of best.lines){
      const left=needs.get(id)-n
      if(left)needs.set(id,left)
      else needs.delete(id)
    }
  }
  run.missing=needs.size
  return run
}

export function markShop(g,shown){
  if(!shown)return false
  const current=shopRun(g).stops.find(stop=>stop.key===shown.key)
  if(!current||current.day!==shown.day||current.p.some((x,i)=>x!==shown.p[i])||
    receipt(current.day,current.key,current.lines)!==receipt(shown.day,shown.key,shown.lines))return false
  g.marker=current.p.slice()
  g.route=g.directions=null
  return true
}
