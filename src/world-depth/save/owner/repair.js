import { allocationRestoreLedger } from './allocation.js'

// The shared reader is an optional allocation optimisation. Its release
// clears the cached change and permanently retires that reader. The declared
// alternate is the allocation owner's ordinary, independently scoped call.
// Both routes retain exactly the same validation and publication boundary.
function acquire() {
  const reader = allocationRestoreLedger.acquire()

  function restore(state, input, context) {
    const candidate = reader.restore(state, input, context)
    // Only the retired reader's explicit absence sentinel permits fallback.
    // A SAVE refusal is a complete result, including its recovery receipt.
    if (candidate !== null) return candidate
    return repairRestoreLedger(state, input, context)
  }

  return Object.freeze({restore, usage: reader.usage, release: reader.release})
}

// A missing ID binding cannot be reconstructed from the untrusted export.
// Return the owner's missing_required_role receipt with the original marker.
// The caller may resubmit with a fresh same-world ID exchange. The contract
// checks its version, plan key, role, entity and site against the verified
// base before accepting even an already committed slice. Never substitute a
// checkpoint from another world or drop a change to make a restore fit.
export function repairRestoreLedger(state, input, context) {
  return allocationRestoreLedger(state, input, context)
}

Object.defineProperty(repairRestoreLedger, 'acquire', {value: acquire})
