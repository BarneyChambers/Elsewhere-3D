import {postLedger} from '../contract.js'
import {receivePostLedger} from './receive.js'

const own=Object.hasOwn
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)
const fields=['request','wallet','source','sink','item','quantity','amount','state']
const versions=['game','atlas','pin','generator']
const savedFields=['input','pair','planKey','role','slot','reason','expectedRevision','retried']

function closed(value,keys) {
  if (!record(value)||Reflect.ownKeys(value).length!==keys.length) return false
  return keys.every(key=>{
    const descriptor=Object.getOwnPropertyDescriptor(value,key)
    return descriptor?.enumerable&&own(descriptor,'value')
  })
}

function command(input) {
  const result={}
  for (const key of fields) {
    if (own(input,key)) result[key]=input[key]
  }
  return result
}

function save(input,context,retried) {
  const {pair,identity,reason,expectedRevision}=context
  const {game,atlas,pin,generator}=pair
  return {
    input:command(input),pair:{game,atlas,pin,generator},planKey:identity.planKey,
    role:identity.role,slot:identity.slot,reason,expectedRevision,retried
  }
}

// The host supplies fresh access and price. A refresh cannot change the
// original transaction, its world, its target role or its revision.
function compare(pending,input,context,fail) {
  if (!closed(pending,savedFields)||typeof pending.retried!=='boolean'||
    !closed(pending.pair,versions)||!record(pending.input)||
    !closed(pending.input,fields.filter(key=>key!=='item'||own(pending.input,key)))) {
    return fail('invalid_pending','pending')
  }
  if (pending.planKey!==context?.identity?.planKey) return fail('version_conflict','pending.planKey')
  for (const key of versions) {
    if (pending.pair[key]!==context?.pair?.[key]) return fail('version_conflict','pending.pair.'+key)
  }
  if (pending.input.request!==input.request) return fail('pending_request','input.request')
  for (const key of fields) {
    if (own(pending.input,key)!==own(input,key)||pending.input[key]!==input[key]) {
      return fail('request_conflict','input.'+key)
    }
  }
  for (const key of ['role','slot']) {
    if (pending[key]!==context.identity[key]) return fail('request_conflict','context.identity.'+key)
  }
  for (const key of ['reason','expectedRevision']) {
    if (pending[key]!==context[key]) return fail('request_conflict','context.'+key)
  }
  return null
}

/**
 * The interaction supplies a unique request ID and one CASH phase. Persist
 * pending separately from the ledger before dispatching send. On refresh or
 * import pass the saved pending record back with the original input. A null
 * send means wait. Only an explicit retry can resend it, once.
 *
 * A packet is an owner response for that pending phase. Publish only the
 * decoded result. Keep the caller's snapshot and pending record on transport
 * or binding failure. A matching host refusal ends the attempt without a
 * posting. A saved owner receipt is also an acknowledgement after reconnect.
 * A new interaction supplies a fresh ID. Commit, cancel and reverse reuse
 * the reservation ID with their own expected revision.
 */
export function intentPostLedger(state,input,context,options={}) {
  const fail=(reason,field)=>({ok:false,next:state,events:[],reason,receipt:{field}})
  if (!record(options)||Reflect.ownKeys(options).some(key=>!['pending','packet','retry'].includes(key))||
    !closed(options,Object.keys(options))) return fail('invalid_options','options')
  if (own(options,'retry')&&typeof options.retry!=='boolean') return fail('invalid_retry','options.retry')
  const pending=options.pending??null
  const reply=own(options,'packet')
  if ((reply||options.retry)&&pending===null) return fail('missing_pending','options.pending')
  if (reply&&options.retry) return fail('invalid_retry','options.retry')
  if (!record(input)||!closed(input,Object.keys(input))) return fail('invalid_input','input')
  if (pending!==null) {
    const mismatch=compare(pending,input,context,fail)
    if (mismatch) return mismatch
  }
  if (context?.phase==='inspect'&&pending!==null) return fail('invalid_phase','context.phase')
  if (reply) {
    const decoded=receivePostLedger(state,input,context,options.packet)
    // A lost first reply leaves the caller one revision behind. A retry
    // acknowledges the saved owner receipt without another posting event.
    // Rebuild that single transition locally, then check the entire reply
    // against the rebuilt state. Never use a snapshot supplied by the wire.
    if (!pending.retried||decoded.reason!=='result_conflict'||
      decoded.receipt.field!=='packet.result.events'||options.packet.result.events?.length!==0) return decoded
    const staged=postLedger(state,input,context)
    if (!staged.ok||staged.next===state) return decoded
    const ack=receivePostLedger(staged.next,input,context,options.packet)
    return ack.ok?ack:fail(ack.reason,ack.receipt.field)
  }

  // Inspection alone cannot distinguish an existing receipt from a new
  // reservation. Stage through the pure owner and discard unpublished work.
  const result=postLedger(state,input,context)
  if (!result.ok||result.next===state) return result
  const dispatch=pending===null||options.retry===true&&!pending.retried
  const retried=pending!==null&&(pending.retried||options.retry===true)
  return {
    ok:true,next:state,events:[],reason:null,receipt:null,
    pending:save(input,context,retried),send:dispatch?command(input):null
  }
}
