import { refuseRestoreLedger } from './refuse.js'

// Refine the generic context refusal only for an invalid capacity value.
// Inspect the data descriptor so a rejected accessor is never evaluated.
function capacityRefusal(result, context) {
  if (result.reason !== 'invalid_context' || result.receipt.field !== 'context' ||
      context === null || typeof context !== 'object' || Array.isArray(context)) return result
  const available = Object.getOwnPropertyDescriptor(context, 'available')
  if (!available?.enumerable || !Object.hasOwn(available, 'value')) return result
  const value = available.value
  if (Number.isInteger(value) && value >= 0 && value <= 4294967295) return result
  const receipt = Object.freeze({...result.receipt, field: 'context.available'})
  return {...result, receipt}
}

// Keep the contract's integer representations intact. In particular a u64
// above the safe integer range must stay a decimal string through reopening.
// The refusal owner checks the original record before any serialization.
export function limitsRestoreLedger(state, input, context) {
  const proposal = refuseRestoreLedger(state, input, context)
  if (!proposal.ok) return capacityRefusal(proposal, context)
  if (proposal.next === state) return proposal

  // Reopen the independently encoded checkpoint before handing the marker
  // to the caller. Replay the supplied slice as an already accepted request.
  // This checks the stored projections, sequence, IDs and payloads together.
  const reopened = JSON.parse(JSON.stringify(proposal.next))
  const replay = refuseRestoreLedger(reopened, input, context)
  if (replay.ok && replay.next === reopened &&
      replay.receipt.seq === proposal.receipt.seq &&
      replay.receipt.count === proposal.receipt.count &&
      replay.receipt.last === proposal.receipt.last) return proposal

  // A failed readback must never expose the staged checkpoint as accepted.
  if (!replay.ok) {
    return {ok: false, next: state, events: [], reason: replay.reason, receipt: replay.receipt}
  }
  const receipt = Object.freeze({field: 'input.changes', recovery: 'preserve_original'})
  return {ok: false, next: state, events: [], reason: 'invalid_stage', receipt}
}
