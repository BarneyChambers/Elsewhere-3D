import {readCaptureRun} from './read.js'

// Keep the owner's reason and field even when the grant is incomplete. A
// missing credential calls for evidence, a supplied mismatch for grant review.
// Inspect descriptors only. An accessor is never a source of authority.
function absentGrant(context, field) {
  if (!field.startsWith('context.')) return false
  let value = context
  for (const key of field.split('.').slice(1)) {
    if (value == null) return true
    if (typeof value !== 'object') return false
    const property = Object.getOwnPropertyDescriptor(value, key)
    if (!property) return true
    if (!Object.hasOwn(property, 'value')) return false
    value = property.value
  }
  return value == null
}

function recoveryFor(reason, field, input, context) {
  if (field.startsWith('state.runs.')) return 'restore_checkpoint'
  if (reason === 'missing_field' || (field === 'input' && input == null)) return 'supply_input'
  switch (reason) {
    case 'invalid_state':
    case 'invalid_history':
    case 'invalid_receipt':
      return 'restore_checkpoint'
    case 'wrong_actor':
    case 'wrong_payer':
    case 'wrong_owner':
    case 'wrong_epoch':
      return absentGrant(context, field) ? 'supply_input' : 'verify_grant'
    case 'missing_manifest':
    case 'invalid_pair':
    case 'config_drift':
    case 'wrong_world':
    case 'invalid_seed':
    case 'invalid_tier':
    case 'invalid_settings':
      return 'load_matching_manifest'
    case 'missing_counter':
    case 'invalid_sample':
    case 'window_drift':
    case 'trace_drift':
    case 'clock_drift':
    case 'overflow':
    case 'run_failed':
    case 'invalid_result':
      return 'retain_attempt_and_rerun'
    case 'payload_mismatch':
    case 'wrong_kind':
    case 'wrong_target':
    case 'invalid_command':
      return 'restore_original_command'
    case 'id_conflict':
      return 'request_new_id'
    case 'stale_revision':
      return 'refresh_version'
    case 'capacity':
      return 'check_capacity'
    case 'invalid_context':
      return context == null ? 'supply_input' : 'refresh_context'
    case 'unknown_field':
      return 'remove_unsupported_field'
    default:
      return 'check_input'
  }
}

// Inspection cannot publish a command. Preserve the original projected bundle,
// verified previous receipt and state identity. Recovery is advisory only.
export function refuseCaptureRun(state, input, context) {
  const result = readCaptureRun(state, input, context)
  if (result.ok) return result
  const recovery = recoveryFor(result.reason, result.receipt.field, input, context)
  return Object.freeze({...result, events: Object.freeze(result.events), recovery})
}
