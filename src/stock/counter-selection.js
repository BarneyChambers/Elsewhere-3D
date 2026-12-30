import {localCounter,countersNearby,marketDay,quote,saleLots} from '../trade.js'
import {boundCounter,purchaseKey,roomMarket} from './counter-binding.js'
import {soloCounter} from '../world-depth/cash/client/bind.js'
import {counterOrder} from './checkout.js'

// Encode parts separately from the colon-delimited menu command. JSON also
// preserves isolated UTF-16 units in a user seed before URI encoding.
const key=values=>encodeURIComponent(JSON.stringify(values))
function place(g,f){
  // A local copy gets a distinct slot. A co-op buyer is identified by the
  // room seat shared with the host, even without a corresponding local save.
  const seat=g.roadSeat??g.seatId??null
  return [g.seed,g.nonce,g.mode,seat,seat===null?g.slot:null,f.id]
}
export const counterKey=(g,f)=>key(place(g,f))

export function markCounter(g,selection){
  if(!selection||localCounter(g))return false
  const matches=countersNearby(g).filter(f=>counterKey(g,f)===selection)
  if(matches.length!==1)return false
  const {p}=matches[0]
  if(!Array.isArray(p)||p.length!==2||!Number.isFinite(p[0])||!Number.isFinite(p[1]))return false
  g.marker=p.slice()
  g.route=g.directions=null
  return true
}

// The button names what was shown. Inventory and money always come from
// the current game, including on the host. Another buyer can change the
// shared till without changing this order. Recheck funds in the live quote.
export function counterOffer(g,f,ticket,cmd,k,dye,amount,detail){
  return key([...place(g,f),ticket.day,g.stats?.traded??0,
    cmd,k,dye??null,amount,detail])
}

export function currentOffer(g,message){
  const {cmd,k,source,offer}=message
  let {dye}=message
  if(typeof offer!=='string'||!offer||typeof k!=='string'||!k)return false
  const f=localCounter(g)
  if(!f||f.id!==source)return false
  const ticket=marketDay(g,f)
  const terms=(amount,units,delta)=>{
    const after=Object.fromEntries(Object.entries(delta).map(([id,n])=>[id,(g.bag[id]??0)+n]))
    return {counter:counterKey(g,f),source,day:ticket.day,amount,units,after,
      selling:cmd==='sell',traded:(g.stats?.traded??0)+units}
  }
  if(cmd==='buyList'){
    if(dye!==undefined)return false
    const order=counterOrder(g,f,ticket)
    return !!order&&!order.error&&order.key===k&&offer===counterOffer(g,f,ticket,cmd,k,dye,order.total,order.reserve)&&
      terms(order.total,order.units,order.change)
  }
  if(cmd==='buy'&&dye!==undefined){
    if(!(soloCounter(g)&&boundCounter(g)||roomMarket(g))||dye!==purchaseKey(g,f,ticket,k))return false
    dye=undefined
  }
  if(cmd!=='buy'&&cmd!=='sell'||cmd==='buy'&&dye!==undefined)return false
  const line=quote(g,ticket,k,cmd==='sell',dye)
  if(line.error||line.key!==dye)return false
  const count=cmd==='buy'?ticket.shelf[k]:saleLots(g,k).find(row=>row.key===dye)?.count
  return count>0&&offer===counterOffer(g,f,ticket,cmd,k,dye,line.amount,count)&&terms(line.amount,1,line.delta)
}
