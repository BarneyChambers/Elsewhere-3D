import {schemaSettleJourney} from './schema.js'

/**
 * Read a host-selected leg from the authenticated TRIP exchange. The
 * manifest and its journal own occupancy, offers and previous receipts.
 * Map records, gate labels and cached paths are presentation data. They
 * cannot select another stop, passenger, load or fare.
 *
 * Validate the original request before reading any of its fields. In
 * particular, copying through JSON first could hide missing data, sparse
 * lists, extra keys or accessors. The schema delegates to the pure owner,
 * including its existing command replay and historical receipt rules.
 *
 * Only the eight checked fields cross the input boundary. The receipt is
 * already detached by settleJourney. Neither a proposed next manifest nor
 * a publishable event escapes this read, even for a commit request. A
 * caller that elects to proceed submits the value with its original host
 * context to settleJourney, which checks the current revision again.
 *
 * @param {object} state Saved carrier manifest and accepted journal.
 * @param {object} input Requested leg, ordered passengers, loads and phase.
 * @param {object} context Original host command, binding, clock and clearance.
 * @returns {object} Detached input and receipt, or the owner's refusal.
 */
export function readSettleJourney(state, input, context) {
  const {ok, reason, receipt} = schemaSettleJourney(state, input, context)
  if (!ok) return {ok, input: null, events: [], reason, receipt}

  // The owner checked the entire payload against input, including order.
  // Keep the original command identity on retry, even at a later stop.
  const {trip, carrier, party, loads, from, to, hold, phase} = context.command.payload
  const value = {trip, carrier, party: [...party], loads: [...loads], from, to, hold, phase}
  return {ok, input: value, events: [], reason, receipt}
}
