import {readSetResidency} from './read.js'

// The contract owns validation order, command identity and handle ownership.
// Recovery describes the caller's next option. It never schedules an effect.
function recoveryFor(reason, field) {
  switch (reason) {
    case 'missing_field':
      return 'supply_field'
    case 'invalid_input':
      return 'supply_input'
    case 'invalid_context':
      return 'supply_context'
    case 'unknown_field':
    case 'unexpected_field':
      return 'remove_field'
    case 'stale_epoch':
    case 'retired_epoch':
      return 'discard_reply'
    case 'generation_conflict':
      return 'refresh_generation'
    case 'revision_conflict':
      return 'refresh_revision'
    case 'command_conflict':
      return 'restore_original_command'
    case 'handle_conflict':
      return 'supply_fresh_handle'
    case 'sector_in_use':
      return 'retain_near'
    case 'near_required':
      return 'request_near'
    case 'missing_consumer':
      return 'supply_consumer_or_release'
    case 'view_unavailable':
      return 'rebuild_view'
    case 'version_conflict':
      return 'restore_matching_world'
    case 'target_conflict':
      return 'restore_sector_target'
    case 'invalid_state':
      return 'restore_accepted_save'
    case 'revision_overflow':
    case 'counter_overflow':
      return 'preserve_save_for_migration'
    case 'binding_conflict':
    case 'invalid_binding':
    case 'outside_bounds':
    case 'invalid_position':
    case 'invalid_level':
    case 'invalid_slot':
      return 'resolve_role_again'
    case 'duplicate_consumer':
      return 'remove_duplicate'
    case 'invalid_counter':
      return 'supply_measured_delta'
    case 'invalid_revision':
      return field === 'state.revision' ? 'restore_accepted_save' : 'refresh_revision'
    default:
      // Preserve specialised atlas refusal codes and paths without translating
      // them into an unrelated stream error.
      if (field.startsWith('state.')) return 'restore_accepted_save'
      if (field.startsWith('context.binding') || field.startsWith('context.plan')) {
        return 'resolve_role_again'
      }
      return 'correct_field'
  }
}

function absent(reason, field, input, context) {
  if (reason === 'missing_field') return true
  if (field === 'input') return input === undefined || input === null
  if (field === 'context') return context === undefined || context === null
  // ready and present validate required phase-specific fields with their
  // ordinary value errors. An omitted flag differs from a supplied false.
  if (field === 'context.handle' || field === 'context.frame' || field === 'context.ground') {
    return context != null && !Object.hasOwn(context, field.slice(8))
  }
  return false
}

// Read-only decision. A successful preview includes accepted and proposed
// visit counters, even when the command is a replay from an older visit.
// Only setResidency publishes a transition. A refusal returns the exact
// accepted state and identifies only sender-owned handles for cleanup.
export function refuseSetResidency(state, input, context) {
  const result = readSetResidency(state, input, context)
  if (result.ok) return result

  const {reason} = result
  const {field} = result.receipt
  const missing = absent(reason, field, input, context)
  const receipt = {
    ...result.receipt,
    kind: missing ? 'absent' : 'denied',
    recovery: missing && field !== 'input' && field !== 'context'
      ? 'supply_field'
      : recoveryFor(reason, field)
  }
  return {ok: false, next: state, events: [], reason, receipt}
}
