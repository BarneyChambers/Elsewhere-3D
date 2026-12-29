import { eligibleRestoreLedger } from './eligible.js'

// A commit accepts one envelope. A batch is a selection operation owned by
// eligibleRestoreLedger and must never be interpreted as one transaction.
function batchRequested(policy) {
  if (policy === null || typeof policy !== 'object') return false
  const descriptor = Object.getOwnPropertyDescriptor(policy, 'batch')
  return descriptor?.enumerable && Object.hasOwn(descriptor, 'value') && descriptor.value === true
}

function refuse(state, reason, field) {
  return {
    ok: false,
    next: state,
    events: [],
    reason,
    receipt: Object.freeze({field, recovery: 'preserve_original'})
  }
}

// This is a pure publication boundary. The host persists the inactive slot
// before the marker. Until that marker changes, inspection reads the old slot.
// The contract owns sequence arithmetic, reference checks and receipt identity.
export function commitRestoreLedger(state, input, context, policy = undefined) {
  if (batchRequested(policy)) return refuse(state, 'invalid_input', 'input')
  const proposal = eligibleRestoreLedger(state, input, context, policy)
  if (!proposal.ok || proposal.next === state) return proposal

  const previous = state.active
  const destination = 1 - previous
  const {next} = proposal
  if (next.active !== destination) return refuse(state, 'invalid_stage', 'state.active')

  // Only the already validated, immutable proposal crosses the JSON boundary.
  // Reopen the inactive write with the old marker to check that publication
  // can resume against precisely this checkpoint, including its migration log.
  const staged = JSON.parse(JSON.stringify({
    active: previous,
    slots: next.slots,
    migrations: next.migrations
  }))
  const resumed = eligibleRestoreLedger(staged, input, context, policy)
  if (!resumed.ok || resumed.next === staged || resumed.next.active !== destination) {
    return refuse(state, 'invalid_stage', 'state.slots.' + destination)
  }

  // Inspect the complete published ledger, including every retained receipt.
  // A retry of an earlier slice must still return its original receipt. The
  // unchanged-state route above deliberately leaves that result untouched.
  const published = resumed.next
  const slot = published.slots[destination]
  const inspection = eligibleRestoreLedger(published, {
    world: slot.world,
    schema: slot.schema,
    seq: slot.seq,
    baseDigest: slot.baseDigest,
    receipts: [],
    changes: [],
    lead: slot.lead
  }, context, {permitted: true, mode: 'inspect'})
  if (!inspection.ok || inspection.next !== published ||
      JSON.stringify(inspection.receipt) !== JSON.stringify(proposal.receipt) ||
      JSON.stringify(published) !== JSON.stringify(next)) {
    return refuse(state, 'invalid_stage', 'state.slots.' + destination)
  }
  return resumed
}
