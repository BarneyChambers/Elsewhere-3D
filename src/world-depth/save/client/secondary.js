import { intentRestoreLedger } from './intent.js'

// A second profile owns its journal, including the inactive slot. Never
// share mutable checkpoint data with the first profile or the transport.
// Reject non-data properties before reading a reopened journal. The depth
// limit exceeds every level of the closed SAVE and intent record shapes.
function portable(value, ancestors = []) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true
  if (typeof value === 'number') return Number.isFinite(value)
  if (typeof value !== 'object' || ancestors.length >= 16 || ancestors.includes(value)) return false
  const array = Array.isArray(value)
  if (Object.getPrototypeOf(value) !== Object.getPrototypeOf(array ? [] : {})) return false
  const keys = Reflect.ownKeys(value)
  if (array && keys.length !== value.length + 1) return false
  const path = [...ancestors,value]
  for (const key of keys) {
    if (array && key === 'length') continue
    if (typeof key !== 'string') return false
    if (array && (!/^(0|[1-9][0-9]*)$/.test(key) || Number(key) >= value.length)) return false
    const field = Object.getOwnPropertyDescriptor(value,key)
    if (!field?.enumerable || !Object.hasOwn(field,'value') || !portable(field.value,path)) return false
  }
  return true
}

function capture(value) {
  if (value === null || typeof value !== 'object') return value
  if (Array.isArray(value)) return Object.freeze(value.map(capture))
  return Object.freeze(Object.fromEntries(Object.entries(value).map(([key,member]) => [key,capture(member)])))
}

function refusal(state,reason,field) {
  return {ok:false,next:state,events:[],reason,
    receipt:Object.freeze({field,recovery:'preserve_original'}),send:false}
}

// The storage owner supplies the destination's verified context, never a
// generator or identity selected by an imported document. The same intent
// interface handles local requests, explicit retries and live host replies.
// Return the owner's typed receipt even for a historical transaction. The
// current active slot may already be newer than the requested receipt.
export function secondaryRestoreLedger(state, input, context, response) {
  if (!portable(state)) return refusal(state,'invalid_journal','state')
  const checked = intentRestoreLedger(state,input,context,response)
  if (!checked.ok) return checked

  // Reading an older receipt can bypass the pending branch in intent.
  // Reopen the outstanding operation without sending or settling it.
  if (state.pending && state.pending.id !== input.id) {
    const {id,input:operation} = state.pending
    const waiting = intentRestoreLedger(state,{id,input:operation},context)
    if (!waiting.ok) {
      // Insufficient space and a torn inactive slot can prevent a future
      // write without invalidating the old marker. Never publish on read.
      if (!['storage_full','slot_conflict'].includes(waiting.reason) ||
          state.pending.expectedRevision !== state.ledger.slots[state.ledger.active].seq) return waiting
    } else if (waiting.send || waiting.next !== state || waiting.receipt !== null) {
      return refusal(state,'invalid_journal','pending')
    }
  }

  // A profile can reopen with many completed requests. The intent owner
  // checks a specific receipt when it is replayed. Audit the other retained
  // receipts too before allowing a new send or publishing an acknowledgement.
  // No replay may create a pending request or advance the active marker.
  for (const row of state.completed) {
    if (row.id === input.id) continue
    const replay = intentRestoreLedger(state,{id:row.id,input:row.input},context)
    if (!replay.ok) return replay
    if (replay.send || replay.next !== state || !replay.receipt) {
      return refusal(state,'invalid_journal','completed')
    }
  }

  // Preserve both slots, the migration chain and all correlation records.
  // The caller persists this detached value as one checkpoint. A refusal
  // above leaves the original checkpoint and unsupported export untouched.
  return capture(checked)
}

// The importer has reopened the marker and verified the host's native
// digest. If publication outlived this profile, match that exact reply
// against the pending operation on the old slot. No resend, local preview
// or historical lookup may authorise a replacement.
export function recoverSecondaryLedger(state, input, context, published) {
  const current = secondaryRestoreLedger(state,input,context)
  if (!current.ok || current.send || current.receipt || !published) return current
  if (!portable(published)) return refusal(state,'invalid_checkpoint','published')
  const {ok,next,events,reason,receipt,staged,nativeDigest} = published
  const prior = current.next
  // A pending host copy can outlive several newer room saves. Settle it
  // only from an explicit publication on the other native slot. A retry
  // without a proved cargo movement is still owned by the previous journal.
  const slot = published.published
  if (ok !== true || staged !== false || typeof nativeDigest !== 'string' || !/^[0-9a-f]{64}$/.test(nativeDigest) ||
      !prior.pending?.input.changes.length || slot !== 1-prior.ledger.active ||
      next?.active !== slot || !Array.isArray(next.slots) || next.slots.length !== 2 ||
      next.slots[slot]?.shared?.role !== 'crew-pack')
    return refusal(state,'checkpoint_conflict','published')

  // Intent verifies the complete transition, including the retained slot,
  // the migration log, the expected revision and the full typed receipt.
  const reply = {id:input.id,result:{ok,next,events,reason,receipt}}
  const settled = secondaryRestoreLedger(prior,input,context,reply)
  if (!settled.ok) return {...settled,next:state}
  return Object.freeze({...settled,replace:prior})
}
