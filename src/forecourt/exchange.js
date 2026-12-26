import {hash} from '../geo.js'
import {garageVisit} from '../garage.js'
import {amountText,orders} from './orders.js'
import {packingAfter} from '../packing.js'
import {phrase} from '../message-format.js'
import {publicPump,confirmedStock} from './stock.js'

function eligible(g,pump){
  if(!publicPump(pump)||g.dead||g.health<=0||g.passenger||g.rideBoard||g.flight||g.board||
    g.helm||g.pilot||g.evading||g.vault||g.seat||g.trainTrip||g.swimming||g.descent||g.roadWork||
    !g.driving&&g.air||g.driving&&!g.vehicles[g.driving])return
  const v=g.vehicles[g.driving]
  if(v&&(v.airborne||v.tumble||v.fall||v.rolling||v.burnout||Math.abs(v.spin||0)>.12))return
  return garageVisit(g,pump)
}

export function exchangeQuote(g,pump,key){
  if(!Object.hasOwn(orders,key))return
  const visit=eligible(g,pump)
  if(!visit)return
  const {stock}=visit,{cost,take,part}=orders[key]
  const delta={},missing={}
  for(const [id,n] of Object.entries(cost)){
    const owned=g.bag[id]||0
    if(owned<n)missing[id]=n-owned
    delta[id]=-n
  }
  Object.assign(delta,take)
  const after=packingAfter(g,delta)
  const available=Number.isInteger(stock.repairs)&&stock.repairs>0&&stock.repairs<=pump.limit
  const error=!confirmedStock(g,pump.station)?phrase('pit.unknown','Check pump stock'):
    !available?phrase('pit.empty','No repairs left'):
    Object.keys(missing).length?phrase('pit.need','Need {list}',{list:amountText(missing)}):after.reason
  // The stamp identifies a particular face, occupant and visible offer.
  // It is never a price or an authorisation. Reprice from live stock below.
  const row=[pump.id,g.driving||'',...Object.keys(delta).map(id=>g.bag[id]||0)]
  const token=error?null:[key,stock.repairs,hash(row.join('|')).toString(36)].join('.')
  return {key,cost,take,part,delta,after,missing,error,token,stock}
}

export function collectParts(g,source,token){
  if(g.serverReplica||typeof token!=='string'||typeof source!=='string')return false
  const key=token.split('.',1)[0]
  const pump=g.space.nearby(g.p,'fixtures',6.6).find(f=>f.id===source)
  const quote=exchangeQuote(g,pump,key)
  if(!quote||quote.error||quote.token!==token||!g.exchange(quote.delta))return false
  const left=quote.stock.repairs-1
  g.garages[pump.station]={...quote.stock,repairs:left}
  if(!g.driving)g.gesture={name:'Interact',length:.83}
  const report=phrase('pit.packed','Packed {items} · {left} repairs left',{items:amountText(quote.take),left})
  g.log(pump.name+' · '+report)
  g.message(report,4,'road')
  return true
}
