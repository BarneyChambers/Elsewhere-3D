import {dist2} from '../geo.js'
import {marketDay,costOf,bidFor} from '../trade.js'
import {merchantFor} from './merchants.js'

// The counter's daily sign is public. No search, generation, cache
// inspection or buying action is needed to read it. Keep offers separate
// from possible sources, even when both point to the same shop door.
const radius=480
export function nearbyOffers(g,visit){
  const buy=new Map(),sell=new Map()
  if(!g.space?.nearby||!g.trades)return {buy,sell}
  const seen=new Set()
  function closest(map,id,row){
    const first=map.get(id)
    if(!first||row.distance<first.distance||row.distance===first.distance&&row.key<first.key)map.set(id,row)
  }
  for(const f of g.space.nearby(g.p,'containers',radius)){
    if(!f.counter||seen.has(f.id))continue
    seen.add(f.id)
    const room=f.room&&g.space.room(f.p)
    const door=room?.id===f.room&&room?.door?room:null
    const p=(door?.door??f.p).slice(),distance=dist2(g.p,p)
    if(distance>radius*radius)continue
    const ticket=marketDay(g,f)
    const stop={key:f.id,door:door?.id??f.id,p,distance,day:ticket.day,name:door?.name||f.name||merchantFor(f).label}
    for(const [id,count] of Object.entries(ticket.shelf)){
      if(!count)continue
      const item={...stop,id,kind:'buy',price:costOf(id),count}
      closest(buy,id,item)
      visit?.(item)
    }
    const id=ticket.wanted,price=bidFor(ticket,id)
    const count=Math.floor(ticket.float/price)
    if(count>0)closest(sell,id,{...stop,id,kind:'sell',price,count})
  }
  return {buy,sell}
}

// Re-read the sign at activation. A different day, sold unit, closed
// shop or depleted till invalidates the button. Never silently reroute.
export function markOffer(g,shown){
  if(!shown||!['buy','sell'].includes(shown.kind))return false
  const current=nearbyOffers(g)[shown.kind].get(shown.id)
  if(!current||current.day!==shown.day||current.key!==shown.key||
    current.count!==shown.count||current.price!==shown.price||current.p.some((v,i)=>v!==shown.p[i]))return false
  g.marker=current.p.slice()
  g.route=g.directions=null
  return true
}
