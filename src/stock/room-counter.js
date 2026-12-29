import {action} from '../server-actions.js'
import {localCounter,marketDay} from '../trade.js'
import {counterSeat} from '../world-depth/cash/client/bind.js'
import {lastCounterReceipt,purchaseKey,seatCounterBook} from './counter-binding.js'

const allowed=new Set(['cmd','k','dye','source','camYaw','pitch','counterRead'])

// Only the requesting seat sees its own receipt. A reconnect never requires
// the customer to be at the cabinet or the old stock to remain on sale.
function acknowledged(g,key,item){
  for(const book of seatCounterBook(g)?.books??[])for(const receipt of book.receipts){
    if(item!==undefined&&item!==receipt.item)continue
    const opening=JSON.parse(receipt.request)[4]
    const shelf={[receipt.item]:opening}
    const token=purchaseKey(g,{id:book.sink},{day:book.day,shelf},receipt.item,receipt.quantity)
    if(token===key)return receipt
  }
}

// Called on the authenticated worker after socket and seat checks. A single
// line goes through the usual commerce action, live quote and CASH commit.
// Never fall through to a second inventory action after a failed purchase.
export function roomCounterAction(room,role,data){
  if(!data||typeof data!=='object')return null
  const g=room.games.get(role),read=Object.hasOwn(data,'counterRead')
  const direct=data.cmd==='buy',list=data.cmd==='buyList'
  const key=direct?data.dye:data.k
  const marked=(direct||list)&&typeof key==='string'&&key.startsWith('room.')
  const deny=reason=>({ok:false,reason})
  if(!marked&&!read){
    if(direct&&counterSeat(g))return deny('missing_offer')
    return null
  }
  if(!g||counterSeat(g)!==role||!marked||read&&data.counterRead!==true||
     Object.keys(data).some(k=>!allowed.has(k))||list&&data.dye!==undefined||
     direct&&typeof data.k!=='string'||key.length>256)return deny('request_conflict')
  const old=acknowledged(g,key,direct?data.k:undefined)
  if(old)return {ok:true,receipt:old,replayed:true}
  if(read)return deny('unconfirmed')
  const counter=localCounter(g)
  if(!counter||data.source!==undefined&&data.source!==counter.id)return deny('access_denied')
  const ticket=marketDay(g,counter)
  if(direct&&(!Object.hasOwn(ticket.shelf,data.k)||ticket.shelf[data.k]<1||
    key!==purchaseKey(g,counter,ticket,data.k)))return deny('offer_changed')
  const prior=lastCounterReceipt(g)
  if(!action(g,data))return deny('purchase_refused')
  const receipt=lastCounterReceipt(g)
  if(!receipt||receipt===prior||receipt.sink!==counter.id||
     acknowledged(g,key,direct?data.k:undefined)!==receipt)
    throw Error('Unconfirmed room purchase')
  return {ok:true,receipt,replayed:false}
}
