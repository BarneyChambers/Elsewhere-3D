import {schemaSettleJourney} from './schema.js'

// Only traverse fresh, validated contract output. Invalid data, inspections
// and retries can retain the caller's state by identity. Never freeze those
// references or read unvalidated request fields to prepare a snapshot.
function freezeProposal(value) {
  if (value !== null && typeof value === 'object') {
    for (const child of Object.values(value)) freezeProposal(child)
    Object.freeze(value)
  }
  return value
}

/**
 * Evaluate one host command without publishing a manifest or an event.
 * The schema owner delegates journal recovery and admission to the contract.
 * Its detached next state is the complete proposal, including the original
 * itinerary, serialised cargo, driver, party and accepted command receipt.
 *
 * A reservation retains the source frame and holds the fare. Cancellation
 * before lock releases it. Lock charges once and moves the whole manifest
 * into the carrier frame. An interrupted committed trip resumes from its
 * journal and lands at the reserved destination or guaranteed alternate.
 * Release retains that actual safe stop for the next leg.
 *
 * The host can discard a proposal before publication. After publication,
 * retry the original command against the restored journal. The contract
 * returns the original receipt without another event or balance change.
 * @param {object} state Immutable version 1 manifest and command history.
 * @param {object} input Complete leg identity, ordered entities and phase.
 * @param {object} context Host binding, clearance, admitted clock and command.
 * @returns {ReturnType<typeof schemaSettleJourney>} Atomic transition proposal.
 */
export function evaluateSettleJourney(state, input, context) {
  const result = schemaSettleJourney(state, input, context)
  if (!result.ok || result.next === state) return result

  // Keep the proposed journal, receipt and event consistent until the host
  // publishes all three or discards them. No simulation state is written.
  return freezeProposal(result)
}
