import {hash,random,dist2} from './geo.js'
import {regionalGoods,localDish} from './stock/regional-food.js'
import {merchantFor,canTrade,saleProduct} from './stock/merchants.js'
import {costOf,bidFor,floatRange} from './stock/prices.js'
import {withinReach} from './vicinity.js'
import {transcribe} from './finds.js'
import {companies} from './companies.js'
import {items} from './items.js'
import {storedCount,roomFor} from './packing.js'
import {dyeLots,dyeKey,withDye} from './wardrobe/fabric-stack.js'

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

// Only the copies in pocket cells may be traded. The first dye describes
// the worn copy. The exchange must never change it to reach a spare.
export function saleLots(g,k){
  if(!tradable(k))return []
  let count=spares(g,k)
  if(!count)return []
  const f=g.fabrics?.[k]
  if(!f)return [{count}]
  const rows=[]
  let worn=g.equip[items[k].slot]===k
  for(const dye of dyeLots(f,g.bag[k])){
    const n=Math.min(count,dye.n-Number(worn))
    if(n>0)rows.push({dye,key:dyeKey(dye),count:n})
    count-=n
    worn=false
    if(!count)break
  }
  return rows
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
  return {amount,delta,error:error||roomFor(g,delta),...lot?.key&&{key:lot.key}}
}
export function exchange(g,k,selling=false,dye){
  const counter=localCounter(g)
  if(!counter)return false
  const current=marketDay(g,counter),{delta,error,key}=quote(g,current,k,selling,dye)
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
  if(!withDye(g,k,key,()=>g.exchange(delta)))return false
  if(!selling)for(const [id,n] of Object.entries(delta)){
    if(id==='coins')continue
    current.shelf[id]-=n
    // Buying a letter from a counter earns the same lead as picking one up.
    transcribe(g,counter,id)
  }
  current.float-=delta.coins
  g.trades[counter.id]=current
  g.stats.traded=(g.stats.traded||0)+units
  g.sound(selling?'stow':'take',null,1,undefined,{item:k})
  const amount=Math.abs(delta.coins),name=units===1?items[k].name:units+' items'
  g.message((selling?'Sold ':'Bought ')+name+'  ·  '+amount+(amount===1?' coin':' coins'))
  g.checkMission()
  return true
}
