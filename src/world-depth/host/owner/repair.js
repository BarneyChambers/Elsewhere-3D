import {allocationApplyCommand} from './allocation.js'

// A transport may lose the entire live event batch after the checkpoint
// has been saved. Reconstruct a single historical change for reconciliation
// from the admitted journal row. Never enqueue that event for delivery again.
// The current target values remain in record and next, even when a much
// older request is retried. A consumer must match the revision before using
// the delta and take current stock from the checkpoint on a version gap.
function transferDelta(result) {
  const receipt = result.receipt
  const row = result.next.committed[receipt.worldRevision - 1]
  const event = result.events.length === 1 ? result.events[0] : row.event
  return Object.freeze({
    id:event.cause,
    worldRevision:receipt.worldRevision,
    target:event.subjects[1],
    holder:event.subjects[0],
    revision:receipt.revision,
    version:event.version,
    source:event.detail.source,
    cargo:event.detail.cargo,
    count:event.detail.count,
    remaining:receipt.remaining
  })
}

// A missing trusted binding cannot be recovered from a client target or
// from the old event. Leave that refusal intact. The host must resolve the
// role again in this world and resubmit the original command. Admission
// validates the complete registry and current grant before either path can
// read a row. Only next is durable. The delta carries no mutable references.
export function repairApplyCommand(state,input,context) {
  const result = allocationApplyCommand(state,input,context)
  if (!result.ok || result.receipt.kind !== 'pack.take') return result
  return Object.freeze({...result,delta:transferDelta(result)})
}
