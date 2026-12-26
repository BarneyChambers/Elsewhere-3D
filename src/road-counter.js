import {dist2} from './geo.js'
import {packingAfter} from './packing.js'
import {recoveryNeeds} from './road-needs.js'
import {confirmedStock,pumpsIn,pumpStock} from './forecourt/stock.js'
import {orders,amountText} from './forecourt/orders.js'
import {estimate} from './garage.js'

// One station visit may cover several jobs. A can is collected last, so
// materials traded away can free up a pocket. No boot contents change here.
function price(g,car,stock,steps){
  if(steps.length&&!(stock.repairs>=steps.length))return
  const shopper=Object.create(g),labels=[]
  let peak=g.load
  const add=delta=>{
    const q=packingAfter(shopper,delta)
    if(q.reason)return false
    shopper.bag=q.bag
    peak=Math.max(peak,q.load)
    return true
  }
  for(const key of steps){
    const {cost:pay,take}=orders[key],delta={...take}
    for(const [id,n] of Object.entries(pay))delta[id]=-n
    if(!add(delta))return
    labels.push(amountText(pay)+' → '+amountText(take))
  }
  const needs=recoveryNeeds(shopper,car),can=needs.draw
  if(can){
    if(estimate(shopper,{stock},'can').error||!add({fuel:1}))return
    labels.push('Take a fuel can')
  }
  const after=recoveryNeeds(shopper,car)
  if(!labels.length||after.charge||after.draw||after.strip||after.take)return
  return {items:(can?[...steps,'can']:steps).join('.'),repairs:steps.length,labels,after,peak,capacity:g.capacity}
}

export function counterOrder(g,car,pump){
  if(!car||!confirmedStock(g,pump.station))return
  const stock=pumpStock(g,pump),need=recoveryNeeds(g,car)
  if(!need.charge&&!need.strip&&!need.draw)return
  const baskets=need.charge?[['cell'],['lash','cell'],['cell','lash'],['kit','cell']]:[[],['lash'],['kit']]
  for(const items of baskets){
    const order=price(g,car,stock,items)
    if(order)return order
  }
}

export function* nearbyCounters(g,car,which){
  const candidates=[]
  for(const d of g.space.sectors.values())for(const f of pumpsIn(d)){
    if(which&&f.id!==which||dist2(f.p,g.p)>=180**2||Math.abs(f.y-1-g.y)>18||!g.space.get(f.p))continue
    candidates.push(f)
  }
  candidates.sort((a,b)=>dist2(g.p,a.p)-dist2(g.p,b.p))
  for(const pump of candidates.slice(0,6)){
    const order=counterOrder(g,car,pump)
    if(!order)continue
    const {id,p,y}=pump
    const valid=(point,h)=>Math.abs(h+1-y)<1.72&&dist2(point,p)<2.35**2&&!g.space.room(point,h)&&
      !g.space.water(point,h)&&g.space.cast(point,h+1.17,p,y,.05)>.83
    yield {p,job:'counter',id,y:y-1,valid,order,name:pump.name}
  }
}
