import {postLedger} from '../contract.js'

// The caller supplies its saved snapshot, original command and trusted host
// context. The wire packet contains the producing pair, the resolved target
// identity and the complete postLedger result. Never adopt a binding from it.
const pairFields=['game','atlas','pin','generator']
const identityFields=['planKey','schema','role','entity','slot']
const resultFields=['ok','next','events','reason','receipt']
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)
const own=(value,key)=>Object.hasOwn(value,key)

function shape(value,fields) {
  return record(value)&&Object.keys(value).length===fields.length&&fields.every(key=>own(value,key))
}

// Inspect data descriptors before reading packet values. Reject sparse arrays,
// accessors and anything that could disappear or change on a JSON reopen.
function portable(value,path=[]) {
  if (value===null||typeof value==='string'||typeof value==='boolean') return true
  if (typeof value==='number') return Number.isFinite(value)
  if (typeof value!=='object'||path.includes(value)||path.length>128) return false
  const array=Array.isArray(value)
  const keys=Reflect.ownKeys(value)
  if (array&&keys.length!==value.length+1) return false
  path.push(value)
  for (let i=0;i<keys.length;i++) {
    const key=keys[i]
    if (array&&key==='length') continue
    if (typeof key!=='string'||(array&&key!==String(i))) return false
    const descriptor=Object.getOwnPropertyDescriptor(value,key)
    if (!descriptor.enumerable||!own(descriptor,'value')||!portable(descriptor.value,path)) return false
  }
  path.pop()
  return true
}

// Field order is immaterial for records. Journal, stock and event order is not.
function same(left,right) {
  if (left===right) return true
  if (!left||!right||typeof left!=='object'||typeof right!=='object') return false
  if (Array.isArray(left)!==Array.isArray(right)) return false
  const keys=Object.keys(left)
  return keys.length===Object.keys(right).length&&keys.every(key=>own(right,key)&&same(left[key],right[key]))
}

function binding(packet,context,section,fields,fail) {
  const value=packet[section]
  const expected=context[section]
  const path='packet.'+section
  if (!shape(value,fields)) return fail('version_conflict',path)
  for (const field of fields) {
    if (value[field]!==expected[field]) return fail('version_conflict',path+'.'+field)
  }
  return null
}

// A delayed original acknowledgement may arrive after publication. Only the
// exact event for the current, already recorded revision may be consumed this
// way. An inspection, a later restock or a compensation cannot replay it.
function acknowledged(local,remote,state,input,context) {
  if (!local.ok||local.events.length||context.phase==='inspect'||local.next!==state) return false
  if (local.receipt.revision!==state.revision||context.expectedRevision+1!==state.revision) return false
  const saved=input.state==='reserve'?state.pending:state.receipts
  if (!saved.some(row=>row.request===input.request&&row.state===input.state&&
    row.expectedRevision===context.expectedRevision)) return false
  return same(remote.events,[{type:'ledger.'+input.state,request:input.request,revision:state.revision}])
}

/**
 * Decode a CASH reply without publishing it. On recovery the caller keeps its
 * original snapshot and can request a fresh reply. The owner alone calculates
 * credit, stock, hold and receipt changes, including cancellation and reversal.
 * A successful return contains the locally rebuilt result, never packet data.
 */
export function receivePostLedger(state,input,context,packet) {
  const fail=(reason,field)=>({ok:false,next:state,events:[],reason,receipt:{field}})
  if (!portable(packet)||!shape(packet,['pair','identity','result'])) return fail('invalid_packet','packet')
  if (!record(context)) return fail('invalid_context','context')
  if (!record(context.pair)) return fail('version_conflict','context.pair')
  if (!record(context.identity)) return fail('version_conflict','context.identity.planKey')
  if (context.identity.schema!==1) return fail('version_conflict','context.identity.schema')
  const mismatch=binding(packet,context,'pair',pairFields,fail)||
    binding(packet,context,'identity',identityFields,fail)
  if (mismatch) return mismatch
  const remote=packet.result
  if (!shape(remote,resultFields)) return fail('invalid_packet','packet.result')
  const local=postLedger(state,input,context)
  for (const field of resultFields) {
    if (same(local[field],remote[field])) continue
    if (field==='events'&&acknowledged(local,remote,state,input,context)) continue
    return fail('result_conflict','packet.result.'+field)
  }
  return local
}
