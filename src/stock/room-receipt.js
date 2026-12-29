import {GENERATOR_ID} from '../../Elsewhere/src/revision.js'
import {localCounter,marketDay,costOf} from '../trade.js'
import {counterOrder} from './checkout.js'
import {purchaseKey} from './counter-binding.js'

// Capture one displayed line, not a proposed balance or inventory. The
// server independently repeats the quote and placement check.
export function counterRequest(session,data,seq){
  const g=session.game
  if(g.counterVersion!==1||data.cmd!=='buy'&&data.cmd!=='buyList')return
  const direct=data.cmd==='buy',key=direct?data.dye:data.k
  if(!direct&&!key?.startsWith('room.'))return
  if(session.waitingCounter||g.roadSeat!==session.role)return false
  const f=localCounter(g)
  if(!f)return false
  const t=marketDay(g,f),order=!direct&&counterOrder(g,f,t)
  const line=direct?{id:data.k,n:1}:order?.lines[0]
  if(!line||!Object.hasOwn(t.shelf,line.id)||t.shelf[line.id]<line.n||
    !direct&&(order.lines.length!==1||order.key!==key)||
    key!==purchaseKey(g,f,t,line.id,line.n))return false
  const plan=JSON.stringify([GENERATOR_ID,g.seed,'world',1])
  const source=JSON.stringify([plan,g.mode,g.nonce,session.role])
  const request=JSON.stringify([source,f.id,t.day,line.id,t.shelf[line.id]])
  return {g,seq,data:{...data},room:session.room,seat:session.role,request,
    expected:{source,sink:f.id,amount:costOf(line.id)*line.n,item:line.id,quantity:line.n}}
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
    if(r?.request!==wait.request||r.state!=='commit'||r.reason!=='purchase'||r.wallet!=='purse'||
      r.role!=='counter'||r.slot!==0||!Number.isSafeInteger(r.revision)||r.revision<2||
      r.expectedRevision!==r.revision-1||r.reservedAt!==r.revision-2||
      !Object.keys(wait.expected).every(k=>wait.expected[k]===r[k])||
      r.lines?.length!==2||r.lines[0].wallet!=='purse'||r.lines[0].amount!==-r.amount||
      r.lines[1].wallet!=='till'||r.lines[1].amount!==r.amount)return
    // Do not apply older receipt deltas to today's stock or to a player
    // who already consumed the item. The ordinary frame owns both views.
    const [,sink,day,item,opening]=JSON.parse(wait.request),ticket=g.trades[sink]
    if(!ticket||ticket.day<day||ticket.day===day&&
       !(ticket.shelf[item]<=opening-r.quantity))return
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
