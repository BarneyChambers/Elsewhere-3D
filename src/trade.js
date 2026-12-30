import {hash,random,dist2} from './geo.js'
import {regionalGoods,localDish} from './stock/regional-food.js'
import {merchantFor,canTrade,saleProduct} from './stock/merchants.js'
import {costOf,bidFor,floatRange} from './stock/prices.js'
import {withinReach} from './vicinity.js'
import {transcribe} from './finds.js'
import {companies} from './companies.js'
import {items} from './items.js'
import {storedCount,roomFor} from './packing.js'
import {pocketLots} from './wardrobe/pocket-lots.js'
import {packAt} from './food/freshness.js'
import {withDye} from './wardrobe/fabric-stack.js'
import {boundCounter,settlingCounter,stageLocalPurchase,publishCounterPurchase,
  publishCounterExchange,purchaseKey,retryCounterPurchase} from './stock/counter-binding.js'
import {ledgerBuyer} from './world-depth/cash/client/bind.js'
export {lastCounterReceipt} from './stock/counter-binding.js'

// Neighbourhood exchanges have a fixed opening float, a request and a few
// lines of stock. The machine can't restock by unloading a tile or a save.
export const tradable=k=>Object.hasOwn(items,k)&&canTrade(items[k])
export {costOf,bidFor}

export function localCounter(g){
  if(g.room&&(!g.room.counter||g.room.level))return null
  return g.space.nearby(g.p,'containers',2.75,g.room).find(f=>f.counter&&(g.room||f.court)&&withinReach(g,f,g.room))||null
}
export function countersNearby(g){
  return g.space.nearby(g.p,'containers',580).filter(f=>f.counter).sort((a,b)=>dist2(g.p,a.p)-dist2(g.p,b.p)).slice(0,6)
}
export function marketDay(g,counter){
  const day=g.day,prior=g.trades[counter.id]
  if(prior?.day===day)return prior
  const r=random(hash(counter.id+'/exchange/'+day,g.seedInt))
  const shelf={}
  const draw=(pool,count)=>{
    const available=pool.filter(k=>saleProduct(items[k])&&!shelf[k])
    for(let i=0;i<count&&available.length;i++){
      const [key]=available.splice(Math.floor(r()*available.length),1)
      shelf[key]=costOf(key)>=7?1:r.int(2,4)
    }
  }
  const store=merchantFor(counter)
  const regional=counter.region&&regionalGoods(counter)
  if(regional)draw(regional.local,1)
  const menu=localDish(counter)
  if(menu)draw(menu,1)
  const shop=companies[counter.company]
  if(shop)draw(shop.products,1)
  const ordinary=shop?store.wares.filter(id=>!shop.products.includes(id)):store.wares
  draw(ordinary,6-Object.keys(shelf).length)
  const wanted=r.pick(store.wanted.filter(k=>!shelf[k]&&tradable(k)))
  const [low,high]=shop?floatRange.supplier:floatRange.shop
  return {day,wanted,shelf,float:r.int(low,high)}
}
const spares=(g,k)=>storedCount(k,g.bag,g.equip,g.testKit,g.loan,g.loanCount)
export function saleList(g){
  return Object.keys(g.bag).filter(k=>tradable(k)&&spares(g,k)>0)
}

export function saleLots(g,k){
  return tradable(k)?pocketLots(g,k):[]
}

export function quote(g,ticket,k,selling=false,dye){
  if(!tradable(k))return {error:'Unavailable'}
  const amount=selling?bidFor(ticket,k):costOf(k)
  const delta=selling?{[k]:-1,coins:amount}:{coins:-amount,[k]:1}
  let error='',lot
  if(selling){
    const lots=saleLots(g,k)
    lot=dye===undefined?lots[0]:lots.find(row=>row.key===dye)
    if(!lot)error=dye===undefined?'Not in pack':'Fabric no longer available'
    else if(amount>ticket.float)error='Till empty'
  }else if(dye!==undefined||!saleProduct(items[k]))error='Unavailable'
  else if(!(ticket.shelf[k]>0))error='Sold out'
  else if(!(g.bag.coins>=amount))error='Need '+(amount-(g.bag.coins||0))+' more'
  return {amount,delta,error:error||roomFor(selling?g:packAt(g),delta),...lot?.key&&{key:lot.key}}
}
export function exchange(g,k,selling=false,dye){
  const counter=localCounter(g)
  if(!counter)return false
  const current=marketDay(g,counter)
  // A solo buy button carries the observed offer in the same optional
  // action segment used by sales for dye. Untagged direct buys remain
  // separate intentions and every sale retains its original dye semantics.
  if(!selling&&ledgerBuyer(g)&&dye!==undefined){
    if(dye!==purchaseKey(g,counter,current,k)){
      if(!retryCounterPurchase(g,counter,current,dye))g.message('List or offer changed')
      return false
    }
    dye=undefined
  }
  const {delta,error,key}=quote(g,current,k,selling,dye)
  if(error){g.message(error);return false}
  return settle(g,counter,current,delta,k,1,selling,key)
}

export function buyOrder(g,counter,lines){
  const f=localCounter(g)
  if(!f||f.id!==counter.id||!lines.length)return false
  const current=marketDay(g,f),delta={coins:0}
  let units=0
  for(const {id,n,price} of lines){
    if(!tradable(id)||!saleProduct(items[id])||price!==costOf(id)||delta[id]||
      !Number.isSafeInteger(n)||n<1||!(current.shelf[id]>=n))return false
    delta.coins-=price*n
    delta[id]=n
    units+=n
  }
  return settle(g,f,current,delta,lines[0].id,units,false)
}

function settle(g,counter,current,delta,k,units,selling,key){
  // Check both sides before the first mutation, including the counter
  // used by a returning shopper to detect stale list buttons.
  const float=current.float-delta.coins,traded=(g.stats.traded??0)+units
  const coins=(g.bag.coins??0)+delta.coins
  if(!Number.isSafeInteger(float)||float<0||!Number.isSafeInteger(traded)||traded<units||
    !Number.isSafeInteger(coins)||coins<0)return false
  // A sale or mixed basket must not interleave a snapshot of a solo
  // purchase with the corresponding inventory exchange.
  if(settlingCounter(g)||!selling&&g.serverReplica&&g.counterVersion===1)return false
  // A previous day may be inspected after rewinding Exploration time.
  // Never replace a more recent ticket, including on sales and mixed orders.
  if(g.trades[counter.id]?.day>current.day){
    g.message('Return to the latest trading day')
    return false
  }
  let purchase
  if(!selling&&delta[k]===units&&ledgerBuyer(g)&&boundCounter(g)){
    const error=roomFor(packAt(g),delta)
    if(error){g.message(error);return false}
    purchase=stageLocalPurchase(g,counter,current,k,units,-delta.coins)
    if(!purchase.ok){
      g.message(purchase.reason==='balance_overflow'?'Till full':'Purchase unavailable')
      return false
    }
    delta=purchase.delta
    if(!publishCounterPurchase(g,purchase,()=>g.exchange(delta),()=>transcribe(g,counter,k)))return false
  }else{
    const move=run=>withDye(g,k,key,run)
    // Buying a letter earns the same lead as picking one up.
    if(!publishCounterExchange(g,counter,current,delta,units,move,ids=>{
      for(const id of ids)transcribe(g,counter,id)
    }))return false
  }
  g.sound(selling?'stow':'take',null,1,undefined,{item:k})
  const amount=Math.abs(delta.coins),name=units===1?items[k].name:units+' items'
  g.message((selling?'Sold ':'Bought ')+name+'  ·  '+amount+(amount===1?' coin':' coins'))
  g.checkMission()
  return true
}
