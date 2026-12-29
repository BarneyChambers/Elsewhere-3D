import { receiveRestoreLedger } from './receive.js'

// A refusal can refer to an unreadable checkpoint or a different generator.
// Expose the owner's recovery instructions without inspecting either slot.
function unavailable(reason, receipt) {
  const view = {
    status: 'unavailable',
    available: false,
    reason,
    field: receipt.field,
    recovery: receipt.recovery
  }
  for (const key of ['alternative', 'resume', 'accepted', 'slot']) {
    if (Object.hasOwn(receipt, key)) view[key] = receipt[key]
  }
  return Object.freeze(view)
}

// The supplied marker belongs to the published checkpoint. A new marker in
// next belongs to the storage owner until it has been written and reopened.
// In particular the request receipt may describe an older transaction than
// the published slot. Derive the current totals and last ID from the slot.
function checkpointView(state, pending) {
  const slot = state.slots[state.active]
  const count = slot.receipts.length
  return Object.freeze({
    status: pending ? 'pending' : 'committed',
    available: !pending,
    active: state.active,
    world: slot.world,
    schema: slot.schema,
    seq: slot.seq,
    baseDigest: slot.baseDigest,
    lead: slot.lead,
    last: count ? slot.receipts[count - 1] : null,
    receiptCount: count,
    shared: Object.freeze({ ...slot.shared, unit: 'items' }),
    progress: Object.freeze({ ...slot.progress, unit: 'visits' }),
    migrationCount: state.migrations.length
  })
}

// Omit reply when reading a local backup. An explicitly supplied absent
// host reply still requires reconciliation. The view is transient tooling data.
export function presentRestoreLedger(state, input, context, reply) {
  const result = arguments.length < 4
    ? receiveRestoreLedger(state, input, context)
    : receiveRestoreLedger(state, input, context, reply)
  const view = result.ok
    ? checkpointView(state, result.next !== state)
    : unavailable(result.reason, result.receipt)
  return { ...result, view }
}
