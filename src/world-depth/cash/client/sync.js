import {postLedger} from '../contract.js'
import {presentPostLedger} from './present.js'

const refuse=(state,reason,field)=>({ok:false,next:state,events:[],reason,receipt:{field}})

// A durable consumer stores the accepted ledger and the original command
// with its host binding. An absent reply can only reopen an existing phase.
// A hold is evidence of reservation alone, never evidence of settlement.
function recorded(state,receipt) {
  const {request,revision}=receipt
  if (receipt.state==='reserve') {
    return state.pending.some(row=>row.request===request&&row.expectedRevision+1===revision)||
      state.receipts.some(row=>row.request===request&&row.reservedAt+1===revision)
  }
  return state.receipts.some(row=>row.request===request&&row.state===receipt.state&&row.revision===revision)
}

// The contract reads adjacent journal entries while checking uniqueness.
// Reject broken rows before that traversal, including holes after unload.
function brokenRow(state) {
  for (const name of ['accounts','receipts','pending']) {
    const rows=state?.[name]
    if (!Array.isArray(rows)) continue
    for (let i=0;i<rows.length;i++) {
      const row=rows[i]
      if (!row||typeof row!=='object'||Array.isArray(row)) {
        return refuse(state,name==='accounts'?'invalid_account':'invalid_record','state.'+name+'['+i+']')
      }
      if (name==='accounts'&&Array.isArray(row.stock)) {
        for (let j=0;j<row.stock.length;j++) {
          if (row.stock[j]==null) return refuse(state,'invalid_id','state.accounts['+i+'].stock['+j+'].item')
        }
      }
    }
  }
  return null
}

// A host that already published the command returns its saved receipt and
// no events. The client may still have the preceding durable revision.
// Validate that reply against an independent reconstruction of the exact
// successor. The ordinary decoder must first have matched the whole next
// snapshot. Reopening the successor then checks the receipt and empty event
// list through the same public decoder used for ordinary acknowledgements.
function reconcile(state,input,context,packet,local) {
  const first=presentPostLedger(state,input,context,packet)
  if (first.ok||first.reason!=='result_conflict'||first.receipt.field!=='packet.result.events') return first
  if (!local.ok||local.next===state||local.events.length!==1||context.phase==='inspect') return first
  if (local.next.revision!==state.revision+1||!recorded(local.next,local.receipt)) return first
  // The first decoder has already checked portability and packet shape.
  if (!Array.isArray(packet.result.events)||packet.result.events.length!==0) return first
  const retry=presentPostLedger(local.next,input,context,packet)
  if (!retry.ok) return refuse(state,retry.reason,retry.receipt.field)
  return retry
}

/**
 * Rebuild the CASH view from a trusted durable snapshot and the original
 * input/context. Supply the host packet on acknowledgement. Omit it on
 * reload to read a recorded phase without advancing the ledger. A missing
 * acknowledgement leaves the command available for an unchanged host retry.
 *
 * A successful next is the locally reconstructed snapshot. Replace the
 * consumer snapshot as a unit. Only the host publishes transaction events.
 * Closing a recovered hold requires a separate commit or cancel packet.
 * Compensation likewise requires a reverse packet. A later restock belongs
 * to the durable source and must never be overwritten by a stale reply.
 */
export function syncPostLedger(state,input,context,packet) {
  const malformed=brokenRow(state)
  if (malformed) return malformed
  const local=postLedger(state,input,context)
  if (packet===undefined) {
    if (!local.ok) return local
    if (local.next!==state||!recorded(state,local.receipt)) {
      return refuse(state,'awaiting_ack','packet')
    }
    // A native counter holds the whole resolved site. Reconstruct the same
    // five-field CASH identity used on its wire. Never trim a received packet.
    const {planKey,schema,role,entity,slot}=context.identity
    packet={pair:context.pair,identity:{planKey,schema,role,entity,slot},result:local}
  }
  const presented=reconcile(state,input,context,packet,local)
  if (!presented.ok) return presented
  if (!local.ok) return local
  if (!presented.view.recorded||!recorded(local.next,local.receipt)) {
    return refuse(state,'unrecorded_phase','context.phase')
  }
  return {ok:true,next:local.next,events:[],reason:null,receipt:presented.receipt,view:presented.view}
}
