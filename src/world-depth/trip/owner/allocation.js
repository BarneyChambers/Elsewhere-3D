import {limitsSettleJourney} from './limits.js'

// A scope borrows one checked list at a time. The ledger counts references
// to lists, their ID records and the UTF-16 payload bytes of those IDs. It
// excludes the durable manifest, the owner's journal and JS engine overhead.
// There is no module cache or saved callback. A read owns its entire scope.
function selectionScope() {
  let borrowed = null
  let bytes = 0
  let acquired = 0
  let released = 0
  const peak = {handles: 0, records: 0, bytes: 0}

  function release() {
    if (borrowed === null) return
    borrowed = null
    bytes = 0
    released++
  }

  // Admission has already verified every ID and the exact manifest order.
  // A frozen list of strings is safe to retain. For mutable sources the
  // reader has already made a detached copy, so no extra slice is needed.
  function select(source, detached) {
    borrowed = source
    acquired++
    try {
      for (const value of borrowed) bytes += value.length * 2
      peak.handles = 1
      peak.records = Math.max(peak.records, borrowed.length)
      peak.bytes = Math.max(peak.bytes, bytes)
      return Object.isFrozen(borrowed) ? borrowed : Object.freeze(detached)
    } finally {
      release()
    }
  }

  function ledger() {
    const after = {handles: borrowed === null ? 0 : 1, records: borrowed?.length ?? 0, bytes}
    return {acquired, released, peak, after}
  }

  return {select, ledger}
}

// Cargo records have only ID, serial and whole kg. A frozen outer array
// alone cannot protect the serial or mass against edits after a save.
function durableCargo(source, detached) {
  if (Object.isFrozen(source) && source.every(item => Object.isFrozen(item))) return source
  for (let i = 0; i < detached.length; i++) {
    const item = source[i]
    detached[i] = Object.isFrozen(item) ? item : Object.freeze(detached[i])
  }
  return Object.freeze(detached)
}

/**
 * Prepare one immutable boarding or transfer read. This is a read adapter
 * for the existing host transaction. Settle the original command through
 * settleJourney to publish its next manifest and event together. A retry
 * reads the saved command's receipt, including its original frame and stop.
 * The host can cancel before lock or resume a committed leg after reload.
 *
 * Only admission may examine an unchecked request. Refusal allocates no
 * selection scope and preserves the exact previous receipt and recovery.
 * No caller-owned mutable value is frozen, edited or retained on success.
 */
export function allocationSettleJourney(state, input, context) {
  const admission = limitsSettleJourney(state, input, context)
  if (!admission.ok) return {...admission, allocation: null}

  const scope = selectionScope()
  const {input: leg, receipt, limits} = admission
  // Both lists are known to match the accepted leg, including on a retry.
  // Reuse the immutable manifest across reads and the same passenger list
  // in the command and receipt. Keep scratch references out of the result.
  leg.party = scope.select(state.people, leg.party)
  leg.loads = scope.select(input.loads, leg.loads)
  receipt.party = leg.party
  receipt.cargo = durableCargo(state.cargo, receipt.cargo)
  if (receipt.terms) Object.freeze(receipt.terms)
  Object.freeze(leg)
  Object.freeze(receipt)
  Object.freeze(limits)
  return {...admission, allocation: scope.ledger()}
}
