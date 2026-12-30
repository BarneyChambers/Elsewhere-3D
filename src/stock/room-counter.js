import {action} from '../server-actions.js'
import {localCounter,marketDay} from '../trade.js'
import {counterSeat} from '../world-depth/cash/client/bind.js'
import {lastCounterReceipt,purchaseKey,seatCounterBook,basketReceipt} from './counter-binding.js'

const allowed=new Set(['cmd','k','dye','source','camYaw','pitch','counterRead','offer'])

// Only the requesting seat sees its own receipt. A reconnect never requires
// the customer to be at the cabinet or the old stock to remain on sale.
function acknowledged(g,key,item){
  const books=seatCounterBook(g)?.books??[]
  if(key.startsWith('room.list.')){
    if(item!==undefined)return
    for(const book of books){
      const answer=basketReceipt(book,key)
      if(answer)return answer
    }
    return
  }
  for(const book of books)for(const receipt of book.receipts){
    if(JSON.parse(receipt.request).length!==5)continue
    if(item!==undefined&&item!==receipt.item)continue
    const opening=JSON.parse(receipt.request)[4]
    const shelf={[receipt.item]:opening}
    const token=purchaseKey(g,{id:book.sink},{day:book.day,shelf},receipt.item,receipt.quantity)
    if(token===key)return receipt
  }
}

// Both direct purchases and shopping lists repeat the live host quote.
// Never fall through to a second inventory action after a failed purchase.
export function roomCounterAction(room,role,data){
  if(!data||typeof data!=='object')return null
  const g=room.games.get(role),read=Object.hasOwn(data,'counterRead')
  const direct=data.cmd==='buy',list=data.cmd==='buyList'
  const key=direct?data.dye:data.k
  const marked=(direct||list)&&typeof key==='string'&&key.startsWith('room.')
  const deny=reason=>({ok:false,reason})
  if(!marked&&!read){
    if((direct||list)&&counterSeat(g))return deny('missing_offer')
    return null
  }
  if(!g||counterSeat(g)!==role||!marked||read&&data.counterRead!==true||
     Object.keys(data).some(k=>!allowed.has(k))||list&&data.dye!==undefined||
     direct&&(typeof data.k!=='string'||key.startsWith('room.list.'))||key.length>256)return deny('request_conflict')
  const old=acknowledged(g,key,direct?data.k:undefined)
  if(old&&data.source!==undefined&&data.source!==old.sink)return deny('request_conflict')
  if(old)return {ok:true,receipt:old,replayed:true}
  if(read)return deny('unconfirmed')
  const counter=localCounter(g)
  if(!counter||data.source!==undefined&&data.source!==counter.id)return deny('access_denied')
  const ticket=marketDay(g,counter)
  if(direct&&(!Object.hasOwn(ticket.shelf,data.k)||ticket.shelf[data.k]<1||
    key!==purchaseKey(g,counter,ticket,data.k)))return deny('offer_changed')
  const prior=lastCounterReceipt(g)
  if(!action(g,data))return deny('purchase_refused')
  const last=lastCounterReceipt(g),receipt=acknowledged(g,key,direct?data.k:undefined)
  if(!last||last===prior||last.sink!==counter.id||(receipt?.order?.at(-1)??receipt)!==last)
    throw Error('Unconfirmed room purchase')
  return {ok:true,receipt,replayed:false}
}
