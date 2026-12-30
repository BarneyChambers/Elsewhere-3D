import {refuseSettleJourney} from './refuse.js'

/**
 * Read an admitted journey's occupancy and fare in the manifest's own units.
 * Seats exclude the driver. Cargo is counted by serialised item, in whole kg.
 * The accepted receipt describes this command, even on replay at a later stop.
 * Legacy receipts may predate pinned terms. Their original fare is available
 * from the validated offer, without adding terms to the saved receipt.
 *
 * Admission owns the order of validation and the exact failing field. Never
 * decode, trim, round or truncate a candidate before that check. In particular
 * a missing list, an empty party and a zero-seat carrier have distinct errors.
 * This read proposes no state or event. The host submits the original command
 * to settleJourney for a fresh revision check and atomic publication.
 *
 * @param {object} state Version 1 manifest and accepted command journal.
 * @param {object} input Complete eight-field journey request.
 * @param {object} context Host binding, command, clock and clearance.
 * @returns {object} Admission with remaining seats, remaining kg and fare,
 * or the unchanged refusal details and null limits.
 */
export function limitsSettleJourney(state, input, context) {
  const admission = refuseSettleJourney(state, input, context)
  if (!admission.ok) return {...admission, limits: null}

  const {receipt, input: leg} = admission
  const offer = receipt.terms ?? state.routes.find(route =>
    route.from === leg.from && route.to === leg.to)

  // The contract checks each item against the remaining capacity before
  // subtraction. Use the same direction so even a full safe-integer load
  // never needs a potentially overflowing sum or a bitwise conversion.
  let freeKg = state.capacity
  for (const item of receipt.cargo) freeKg -= item.kg

  const limits = {
    seats: state.seats,
    passengers: receipt.party.length,
    freeSeats: state.seats - receipt.party.length,
    capacityKg: state.capacity,
    loadedKg: state.capacity - freeKg,
    freeKg,
    fare: offer.fare
  }
  return {...admission, limits}
}
