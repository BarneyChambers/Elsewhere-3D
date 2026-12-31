import {allocationSettleJourney} from './allocation.js'
import {eligibleSettleJourney} from './eligible.js'
import {overlapSettleJourney} from './overlap.js'
import {resumeSettleJourney} from './resume.js'

/**
 * The host publishes a successful new manifest, receipt and events together.
 * A retry uses the original command and revision. Optional offers are ranked
 * only after eligibility. No competing offer replaces the submitted payload.
 *
 * read returns occupancy, fare and recovery options without publishing.
 * eligible inspects competing offers and returns their admitted indices.
 * checkpoint captures one unpublished command for restore against the
 * live state and grant. pair orders two simultaneous carrier reservations.
 */
export function publicSettleJourney(state, input, context, candidates = undefined) {
  return overlapSettleJourney(state, input, context, candidates)
}

Object.assign(publicSettleJourney, {
  read: allocationSettleJourney,
  eligible: (state, input, context, candidates = []) =>
    eligibleSettleJourney(state, input, context, candidates),
  checkpoint: resumeSettleJourney.checkpoint,
  restore: resumeSettleJourney.restore,
  pair: overlapSettleJourney.pair
})
Object.freeze(publicSettleJourney)
