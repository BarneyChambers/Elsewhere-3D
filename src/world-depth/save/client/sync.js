import { presentRestoreLedger } from './present.js'

// A saved operation receipt identifies the request, even when a newer
// checkpoint is already published. Never use it as a replacement marker.
function sameReceipt(saved, checked) {
  if (saved === null || typeof saved !== 'object' || Array.isArray(saved) ||
      Object.getPrototypeOf(saved) !== Object.getPrototypeOf(checked)) return false
  const keys = Object.keys(checked)
  if (Reflect.ownKeys(saved).length !== keys.length) return false
  return keys.every(key => {
    const field = Object.getOwnPropertyDescriptor(saved, key)
    return field?.enumerable && Object.hasOwn(field, 'value') && Object.is(field.value, checked[key])
  })
}

function refusal(state, reason, field) {
  const receipt = Object.freeze({field, recovery: 'preserve_original'})
  const view = Object.freeze({status: 'unavailable', available: false, reason, ...receipt})
  return {ok: false, next: state, events: [], reason, receipt, view}
}

// state is a freshly opened durable checkpoint. Omit reply for a local
// read. On reconnect supply the complete host result for this checkpoint
// and, when resuming an operation, its saved request receipt. A missing
// explicit reply must never turn a reconnect into an offline restore.
//
// Only the storage owner may write the proposed slot and publish its marker.
// Reopen after publication and call again to acknowledge. To abandon a
// private proposal, reopen the old marker with an empty slice at its seq.
export function syncRestoreLedger(state, input, context, reply, lastReceipt) {
  const result = arguments.length < 4
    ? presentRestoreLedger(state, input, context)
    : presentRestoreLedger(state, input, context, reply)
  if (!result.ok) return result
  if (arguments.length >= 5 && !sameReceipt(lastReceipt, result.receipt)) {
    return refusal(state, 'receipt_mismatch', 'lastReceipt')
  }

  const pending = result.next !== state
  if (pending) {
    // Validate the complete proposed checkpoint as a fresh consumer would.
    // Its view is private until the caller reopens the published marker.
    const reopened = presentRestoreLedger(result.next, input, context)
    if (!reopened.ok || reopened.next !== result.next ||
        !sameReceipt(reopened.receipt, result.receipt) ||
        reopened.view.seq !== result.receipt.seq || reopened.view.last !== result.receipt.last ||
        reopened.view.receiptCount !== result.receipt.count) {
      return refusal(state, 'invalid_stage', 'next')
    }
  }

  // A historical acknowledgement can coexist with a later published head.
  // Keep the published sequence and last receipt separate from the request.
  const {active, seq, last, receiptCount} = result.view
  const sync = Object.freeze({
    action: pending ? 'stage' : 'acknowledge',
    active,
    seq,
    last,
    count: receiptCount
  })
  return {...result, sync}
}
