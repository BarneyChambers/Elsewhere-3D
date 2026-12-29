import {receivePostLedger} from './receive.js'

// Stock belongs to the account holding it. Outgoing orders reserve space
// for delivery. Incoming orders reserve the counterparty's existing stock.
function accountView(account,pending,item) {
  const ownedUnits=account.stock.find(row=>row.item===item)?.quantity??0
  let availableUnits=ownedUnits
  let freeSpace=account.capacity-account.stock.reduce((sum,row)=>sum+row.quantity,0)
  for (const hold of pending) {
    if (hold.source===account.owner) freeSpace-=hold.quantity
    if (hold.sink===account.owner&&hold.item===item) availableUnits-=hold.quantity
  }
  return {
    wallet:account.id,owner:account.owner,posted:account.posted,available:account.available,
    capacity:account.capacity,freeSpace,ownedUnits,availableUnits
  }
}

function currentStatus(pending,terminal) {
  if (pending) return 'pending'
  if (!terminal) return 'unrecorded'
  if (terminal.state==='reverse') return 'reversed'
  return terminal.state==='cancel'?'cancelled':'settled'
}

// A retry can acknowledge an earlier phase after a later action. Keep the
// requested receipt intact and derive current status from the whole journal.
// An inspection can describe a possible receipt without recording that phase.
function history(next,receipt) {
  const pending=next.pending.find(row=>row.request===receipt.request)
  let terminal=null
  let recorded=false
  for (const row of next.receipts) {
    if (row.request!==receipt.request) continue
    terminal=row
    if (row.state===receipt.state&&row.revision===receipt.revision) recorded=true
  }
  if (receipt.state==='reserve') {
    const reservedAt=pending?.expectedRevision??terminal?.reservedAt
    recorded=reservedAt!==undefined&&reservedAt+1===receipt.revision
  }
  return {pending,terminal,recorded,status:currentStatus(pending,terminal)}
}

/**
 * Read-only tooling record for a host CASH packet. The caller retains the
 * original snapshot, command and trusted context. Only the host publishes
 * ledger events. A refused packet returns the decoder's unchanged snapshot.
 * Credits are whole credits. Stock and free space are counts of units.
 */
export function presentPostLedger(state,input,context,packet) {
  const result=receivePostLedger(state,input,context,packet)
  if (!result.ok) return result
  const {next,receipt}=result
  const {pending,terminal,recorded,status}=history(next,receipt)
  const order=pending??terminal??input
  const payer=next.accounts.find(account=>account.id===order.wallet)
  const counterparty=next.accounts.find(account=>account.owner===order.sink)
  const {planKey,schema,role,entity,slot}=context.identity
  const view={
    identity:{planKey,schema,role,entity,slot},revision:next.revision,
    request:receipt.request,status,recorded,reason:order.reason??context.reason,
    item:order.item??null,quantity:order.quantity,amount:order.amount,
    reward:order.amount===0&&order.quantity>0,
    payer:accountView(payer,next.pending,order.item),
    counterparty:accountView(counterparty,next.pending,order.item)
  }
  return {ok:true,events:[],reason:null,receipt,view}
}
