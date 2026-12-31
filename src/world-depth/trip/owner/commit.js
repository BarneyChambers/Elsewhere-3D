import {eventsSettleJourney} from './events.js'

/**
 * Publish this immutable result in one host transaction at the supplied
 * revision. Until that swap the old manifest still owns the fare and party.
 * Afterwards, a retry reads the same accepted row without emitting again.
 * Inspections, refusals and acknowledged commands have no row to publish.
 */
export function commitSettleJourney(state, input, context, candidates = undefined) {
  const proposal = eventsSettleJourney(state, input, context, candidates)
  if (!proposal.ok || proposal.next === state) return proposal
  const {next, events} = proposal
  return Object.freeze({ok: true, next, events, reason: null, receipt: next.history.at(-1).receipt})
}
