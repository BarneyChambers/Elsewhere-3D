import {settleJourney} from '../contract.js'

/**
 * @typedef {string} JourneyId Nonempty opaque ID, compared exactly in the saved world.
 * @typedef {'reserved'|'locked'|'moving'|'landed'|'released'|'cancelled'} JourneyPhase
 * @typedef {object} JourneyInput
 * @property {JourneyId} trip Unique leg ID retained through settlement and retry.
 * @property {JourneyId} carrier Manifest vehicle, distinct from the driver, passengers and loads.
 * @property {JourneyId[]} party Dense nonempty manifest order, actor first, then dependents.
 * @property {JourneyId[]} loads Dense manifest cargo order, possibly empty.
 * @property {JourneyId} from Safe stop at reservation, fixed throughout the leg.
 * @property {JourneyId} to Distinct destination on the directed offer.
 * @property {JourneyId} hold Unique fare and clearance reservation for this leg.
 * @property {JourneyPhase} phase Requested transition. Cancellation closes at lock.
 */

/**
 * All eight keys must be own enumerable data properties, with no extras.
 * Passenger and cargo IDs are unique across both lists and the carrier.
 * Forward the original values synchronously so missing keys, accessors and
 * sparse lists reach the contract without coercion or an observable read.
 *
 * The contract recovers the journal before validating the entire request.
 * It checks seats, kg, landing and fare together. Reservation holds funds at
 * the source. Only lock charges the payer and moves the group into the
 * carrier frame. Landing selects the destination or its reserved alternate.
 * A missed unlocked departure releases at the source without a charge.
 *
 * Publish next and events together. On interruption reopen the last saved
 * manifest and retry the original command, including its original revision.
 * An accepted command returns its saved receipt with no further events.
 * @param {object} state Version 1 manifest and immutable command journal.
 * @param {JourneyInput} input Complete leg and phase to inspect or commit.
 * @param {object} context Host command, role binding, clearance and admitted clock.
 * @returns {ReturnType<typeof settleJourney>} Contract result including the original refusal field.
 */
export function schemaSettleJourney(state, input, context) {
  return settleJourney(state, input, context)
}
