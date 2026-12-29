import {GENERATOR_ID} from '../../Elsewhere/src/revision.js'
import {localCounter,marketDay,costOf} from '../trade.js'
import {counterOrder} from './checkout.js'
import {packAt} from '../food/freshness.js'
import {purchaseKey} from './counter-binding.js'

// Keep the exact lines the customer saw. Only a host checkpoint and
// the corresponding inventory frame can confirm them.
export function counterRequest(session,data,seq){
  const g=session.game
  if(g.counterVersion!==1||data.cmd!=='buy'&&data.cmd!=='buyList')return
  const direct=data.cmd==='buy',key=direct?data.dye:data.k
  if(typeof key!=='string'||!key.startsWith('room.')||key.length>256||
    session.waitingCounter||g.roadSeat!==session.role)return false
  const f=localCounter(g)
  if(!f||data.source!==undefined&&data.source!==f.id)return false
  const t=marketDay(g,f),order=!direct&&counterOrder(g,f,t)
  if(!direct&&(order?.key!==key||order.error))return false
  const lines=direct?[{id:data.k,n:1}]:order.lines
  const plan=JSON.stringify([GENERATOR_ID,g.seed,'world',1])
  const source=JSON.stringify([plan,g.mode,g.nonce,session.role])
  const expected=[]
  for(const {id:item,n:quantity} of lines){
    if(!Object.hasOwn(t.shelf,item)||t.shelf[item]<quantity||
      lines.length===1&&key!==purchaseKey(g,f,t,item,quantity))return false
    const fields=[source,f.id,t.day,item,t.shelf[item]]
    if(lines.length>1)fields.push(key)
    expected.push({source,sink:f.id,item,quantity,amount:costOf(item)*quantity,request:JSON.stringify(fields)})
  }
  // A legacy reply can confirm only the exact net purchase. Do not
  // guess the contents of a later pack after use, resale or spoilage.
  const {bag}=packAt(g)
  const after=[(bag.coins??0)-expected.reduce((sum,row)=>sum+row.amount,0),
    ...expected.map(row=>(bag[row.item]??0)+row.quantity)]
  return {g,seq,data:{...data},room:session.room,seat:session.role,expected,after}
}

export function reconnectCounter(session){
  const g=session.game,prior=session.waitingCounter
  if(g)g.counterVersion=session.counterVersion
  if(!prior)return
  if(!g||g!==prior.g||g.counterVersion!==1||session.role!==prior.seat||session.room!==prior.room){
    session.waitingCounter=null
    return
  }
  // Rejoin is a read, including when the first message never arrived.
  // Never issue a new purchase because an acknowledgement went missing.
  prior.seq=++session.seq
  session.sendPacket({type:'action',seq:prior.seq,data:{...prior.data,counterRead:true}})
}

export function confirmCounter(session,reply){
  const wait=session.waitingCounter,g=session.game
  if(!wait||!reply||reply.seq!==wait.seq||wait.g!==g||
    wait.seat!==session.role||wait.room!==session.room)return
  const r=reply.receipt
  if(reply.ok){
    const mixed=wait.expected.length>1,rows=mixed?r?.order:[r]
    if(!Array.isArray(rows)||rows.length!==wait.expected.length||!mixed&&r?.order!==undefined)return
    const last=wait.expected.at(-1)
    if(mixed&&(last.source!==r.source||last.sink!==r.sink||last.request!==r.request||
       r.amount!==wait.expected.reduce((sum,line)=>sum+line.amount,0)))return
    for(const [i,line] of wait.expected.entries()){
      const row=rows[i]
      if(row?.state!=='commit'||row.reason!=='purchase'||row.wallet!=='purse'||
        row.role!=='counter'||row.slot!==0||!Number.isSafeInteger(row.revision)||row.revision<2||
        row.expectedRevision!==row.revision-1||row.reservedAt!==row.revision-2||
        i&&rows[i-1].revision!==row.reservedAt||
        !Object.keys(line).every(k=>line[k]===row[k])||
        row.lines?.length!==2||row.lines[0]?.wallet!=='purse'||row.lines[0].amount!==-row.amount||
        row.lines[1]?.wallet!=='till'||row.lines[1].amount!==row.amount)return
      // A later frame can already include use, another purchase or a restock.
      // Never reapply an older pack or till delta to the current survivor.
      const [,sink,day,item,opening]=JSON.parse(line.request),ticket=g.trades[sink]
      if(!ticket||ticket.day<day||ticket.day===day&&
         !(ticket.shelf[item]<=opening-row.quantity))return
    }
    // Stock is shared. The private pack channel can arrive later, and
    // a replay may already reflect eating or reselling the goods. Compare
    // the applied pack to the owner's reading without reapplying a debit.
    let inventory=wait.after
    if(reply.frame!==undefined||reply.inventory!==undefined){
      if(!Number.isSafeInteger(reply.frame)||reply.frame<1||!(session.replica?.last>=reply.frame))return
      inventory=reply.inventory
    }
    if(!Array.isArray(inventory)||inventory.length!==rows.length+1||
       inventory[0]!==(g.bag.coins??0)||rows.some((row,i)=>inventory[i+1]!==(g.bag[row.item]??0)))return
    session.counterReceipt=r
    if(reply.replayed)g.message('Purchase confirmed · '+r.amount+' coins')
  }else if(reply.ok===false){
    g.message(reply.reason==='unconfirmed'?'No confirmed purchase. Check your pack before buying again.':
      'Purchase unavailable. Check the shelf and your pack.')
  }else return
  session.waitingCounter=null
  session.sendPacket({type:'counterAck',seq:reply.seq})
  session.refresh?.('exchange')
}
