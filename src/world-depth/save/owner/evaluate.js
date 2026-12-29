import { schemaRestoreLedger } from './schema.js'

// Calculate a checkpoint proposal only. The storage owner retains the old
// marker until it has written and reopened the proposed inactive slot.
export function evaluateRestoreLedger(state, input, context) {
  const proposal = schemaRestoreLedger(state, input, context)
  // Refusals and inspections preserve the caller's exact state and receipt.
  // In particular, an old receipt must not move the marker backwards.
  if (!proposal.ok || proposal.next === state) return proposal

  // The contract has validated the envelope, reconstructed the projections
  // and made a detached, deeply frozen pair of slots. Reopen that pair with
  // the original marker still in force. This follows the same path as a
  // retry after an interrupted inactive-slot write, including prefix checks.
  const staged = Object.freeze({
    active: state.active,
    slots: proposal.next.slots,
    migrations: proposal.next.migrations
  })
  const checked = schemaRestoreLedger(staged, input, context)
  if (!checked.ok) return {...checked, next: state}
  return checked
}
