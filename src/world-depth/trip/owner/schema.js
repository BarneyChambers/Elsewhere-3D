import {settleJourney} from '../contract.js'

/**
 * @typedef {string} JourneyId Nonempty, opaque, exact ID in the saved world.
 * @typedef {object} JourneyInput
 * @property {JourneyId} trip A fresh ID for one leg, retained through release.
 * @property {JourneyId} carrier The manifest's vehicle, distinct from all riders and loads.
 * @property {JourneyId[]} party Dense, unique passenger IDs, actor first, then all dependents.
 * @property {JourneyId[]} loads Dense, unique cargo IDs in manifest order, possibly empty.
 * @property {JourneyId} from Current safe stop for this leg.
 * @property {JourneyId} to Distinct destination on the reserved directed route.
 * @property {JourneyId} hold A unique fare and landing hold retained for this leg.
 * @property {'reserved'|'locked'|'moving'|'landed'|'released'|'cancelled'} phase
 */

/**
 * All eight keys are required own enumerable data properties. Forward the
 * original record synchronously. A spread or JSON copy could invoke a getter
 * or lose evidence of an invalid key. The contract validates the recovered
 * manifest and complete request together, including the separate driver,
 * seat and kg limits, landing, balance and the mode's absolute lock time.
 * Publish its next checkpoint and events together. The command ID in the
 * journal makes a retry of a paid lock safe even after a later transfer.
 * @param {object} state Version 1 manifest and saved command journal.
 * @param {JourneyInput} input Exact leg and phase to inspect or commit.
 * @param {object} context Host command, binding, clearance and admitted clock.
 */
export function schemaSettleJourney(state, input, context) {
  return settleJourney(state, input, context)
}
