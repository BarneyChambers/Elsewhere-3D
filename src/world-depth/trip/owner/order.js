import {evaluateSettleJourney} from './evaluate.js'
import {eligibleSettleJourney} from './eligible.js'

// The caller declares one priority per complete leg. Larger values win.
// The trip is the candidate ID. No independent alias can change the tie.
// Keep the authenticated command separate from the alternatives. Only the
// original payload can be submitted, even if another offer ranks first.
function compareCandidates(a, b) {
  if (a.priority !== b.priority) return a.priority > b.priority ? -1 : 1
  if (a.id === b.id) return 0
  return a.id < b.id ? -1 : 1
}

function sameLeg(a, b) {
  for (const key of ['trip', 'carrier', 'from', 'to', 'hold', 'phase']) {
    if (a[key] !== b[key]) return false
  }
  return ['party', 'loads'].every(key => a[key].length === b[key].length &&
    a[key].every((value, index) => value === b[key][index]))
}

/**
 * Order alternatives against the same manifest, host scope, clearance and
 * admitted clock. Omit candidates for a single authenticated itinerary.
 * Each offer has id (input.trip), priority, input and optional host context.
 * Alternatives are inspection requests only. Contract refusals exclude an
 * offer. The highest eligible priority wins, then the least UTF-16 trip ID.
 * Unique IDs make the order total without consuming a random draw.
 *
 * The caller must already have bound the winning input to its command.
 * A different winner requires a fresh host decision. Never rewrite a
 * committing command or silently substitute a passenger, hold or load.
 * A saved command resolves from its journal before considering new offers.
 * The existing three-argument API and contract receipts remain unchanged.
 */
export function orderSettleJourney(state, input, context, candidates) {
  const requested = eligibleSettleJourney(state, input, context, candidates)
  if (!requested.eligible) return requested

  const refuse = (reason, field) => ({
    ok: false, next: state, events: [], reason,
    receipt: {field, previous: state.history.length
      ? JSON.parse(JSON.stringify(state.history.at(-1).receipt)) : null}
  })
  const [row] = requested.eligible.map(i => candidates[i]).sort(compareCandidates)
  if (row.id !== input.trip) return refuse('candidate_not_selected', 'input.trip')
  if (!sameLeg(row.input, input)) return refuse('candidate_conflict', 'candidates.input')
  return evaluateSettleJourney(state, input, context)
}
