import {orderSettleJourney} from './order.js'

// The new journal row is the durable source of the fact. In particular,
// clearance on a later retry cannot change a previously chosen landing.
// Keep the contract event identity so existing consumers can deduplicate
// publication across a lost reply without another mutable delivery ledger.
function committedFact(next) {
  const {id, receipt} = next.history.at(-1)
  const {trip, phase, carrier, revision, stop, charged, outcome} = receipt
  const fact = {
    id: JSON.stringify([next.planKey, 'trip', trip, phase]),
    cause: id,
    owner: next.owner,
    kind: phase,
    trip,
    carrier,
    revision,
    stop,
    charged
  }
  if (outcome !== undefined) fact.outcome = outcome
  return Object.freeze(fact)
}

/**
 * Project one ordered host decision into the settleJourney change feed.
 * The order owner checks the authenticated itinerary and all alternatives
 * before any publication. Only a new journal row advances the feed. An
 * inspection may predict a higher receipt revision without appending it.
 * An old command may return an earlier receipt than the current position.
 * Neither is a new fact. Preserve the original refusal and retry receipts.
 *
 * The host publishes next and events together or discards both. The receipt
 * retains the driver, party, serialised loads, frame and pinned fare terms.
 * Cancellation frees the hold before lock. After lock the same journal
 * resumes through movement, actual landing and release at the safe stop.
 * @param {object} state Saved travel manifest and command journal.
 * @param {object} input Complete ordered leg and requested phase.
 * @param {object} context Authenticated host command and clock position.
 * @param {object[]} [candidates] Optional independent offers for the order owner.
 * @returns {ReturnType<typeof orderSettleJourney>} One atomic proposal.
 */
export function eventsSettleJourney(state, input, context, candidates) {
  const result = orderSettleJourney(state, input, context, candidates)
  // Invalid inputs can contain unreadable fields. Leave them untouched.
  if (!result.ok || result.next === state) return result

  // A successful transition appends exactly one row. Project only this
  // delta, never the historical rows recovered while validating the save.
  const events = Object.freeze([committedFact(result.next)])
  return Object.freeze({...result, events})
}
