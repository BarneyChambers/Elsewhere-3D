import {readSettleJourney} from './read.js'

// Keep the contract's reason and receipt intact. Recovery is advice for the
// host, never a second command, clock advance, refund or change of authority.
const recoveryGroups = [
  ['restore_save', ['invalid_state', 'invalid_history', 'invalid_counter', 'invalid_mode',
    'invalid_party', 'invalid_load', 'duplicate_serial', 'invalid_route', 'ambiguous_route']],
  ['restore_world', ['wrong_world']],
  ['request_host', ['invalid_authority', 'wrong_actor', 'wrong_payer', 'wrong_owner', 'wrong_epoch']],
  ['resolve_role', ['wrong_role']],
  ['refresh_clearance', ['invalid_clearance']],
  ['refresh_clock', ['invalid_clock', 'mode_conflict', 'clock_regression']],
  ['finish_clock', ['pending_clock']],
  ['restore_command', ['invalid_command', 'wrong_kind', 'wrong_target', 'payload_mismatch', 'id_conflict']],
  ['reload_revision', ['stale_revision']],
  ['checkpoint_journal', ['overflow']],
  ['correct_input', ['invalid_input', 'unknown_field', 'invalid_id', 'invalid_phase',
    'same_stop', 'invalid_list', 'duplicate_entity']],
  ['refresh_context', ['invalid_context']],
  ['restore_manifest', ['wrong_carrier', 'party_conflict', 'load_conflict']],
  ['resume_itinerary', ['busy', 'itinerary_conflict', 'invalid_transition']],
  ['select_new_trip', ['trip_used']],
  ['select_new_hold', ['hold_used']],
  ['return_to_safe_stop', ['wrong_source']],
  ['select_route', ['unknown_route']],
  ['wait_for_clearance', ['landing_unavailable']],
  ['select_larger_carrier', ['seat_capacity', 'load_capacity']],
  ['fund_payer', ['insufficient_fare']],
  ['reserve_trip', ['no_reservation']],
  ['resume_committed_leg', ['committed_leg']],
  ['wait', ['waiting']]
]

const contextKeys = ['actor', 'payer', 'owner', 'epoch', 'authority', 'phase',
  'binding', 'clock', 'clear', 'command']
const commandKeys = ['id', 'world', 'actor', 'payer', 'kind', 'target', 'revision', 'payload']
const clockKeys = ['mode', 'gameMs', 'tick', 'pending']
const bindingKeys = ['schema', 'planKey', 'role', 'entity']

// Only inspect absence after the owner has chosen the failing boundary.
// Never read an accessor or turn an explicit false clearance into missing data.
function missingKeys(value, keys) {
  return value != null && typeof value === 'object' && !Array.isArray(value) &&
    keys.some(key => !Object.hasOwn(value, key))
}

function absentSource(state, input, context, reason, field) {
  if (reason === 'missing_field') return 'input'
  if (field === 'state' && state == null) return 'state'
  if (field === 'input' && input == null) return 'input'
  if (field === 'context' && (context == null || missingKeys(context, contextKeys))) return 'context'
  // A nested context error means the contract already checked the outer
  // enumerable data properties. Do not descend into unrelated fields.
  if (field === 'context.command' && missingKeys(context.command, commandKeys)) return 'context'
  if (field === 'context.clock' && missingKeys(context.clock, clockKeys)) return 'context'
  if (field === 'context.binding' && missingKeys(context.binding, bindingKeys)) return 'context'
  return null
}

function recoveryFor(reason, field, previous, input) {
  if (reason === 'departure_missed') {
    return input.phase === 'locked' ? 'release_missed_hold' : 'select_later_departure'
  }
  if (reason === 'committed_leg' && previous?.phase === 'reserved') {
    return 'reconcile_departure'
  }
  if (reason === 'landing_unavailable' && input.phase === 'locked') {
    return 'reconcile_departure'
  }
  if (reason === 'invalid_phase' && field === 'context.phase') return 'refresh_context'
  if ((reason === 'invalid_id' || reason === 'duplicate_entity') && field.startsWith('state')) {
    return 'restore_save'
  }
  for (const [recovery, codes] of recoveryGroups) {
    if (codes.includes(reason)) return recovery
  }
  return 'review_request'
}

/**
 * Read-only admission for a TRIP command. Accepted input and the proposed
 * receipt are detached by the existing reader. A failed read retains the
 * exact owner code, field and last recoverable receipt. No event or proposed
 * manifest crosses this boundary, including for a commit or an old retry.
 *
 * The host may submit accepted input to settleJourney at the checked revision.
 * Before lock, cancelled releases the hold. At the deadline reconcile the
 * reservation with the admitted clock. After a missed departure use released.
 * Once charged, reopen the accepted leg and continue to its stop or alternate.
 */
export function refuseSettleJourney(state, input, context) {
  const result = readSettleJourney(state, input, context)
  if (result.ok) return {...result, category: null, recovery: null}
  const {reason, receipt} = result
  const source = absentSource(state, input, context, reason, receipt.field)
  const category = source ? 'absent' : 'denied'
  const recovery = source ? 'supply_' + source : recoveryFor(reason, receipt.field, receipt.previous, input)
  return {...result, category, recovery}
}
