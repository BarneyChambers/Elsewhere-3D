import {readAdvanceCalendar} from './read.js'

// Recovery codes describe the caller's next safe action. They never grant
// permission, edit a command or advance a clock on the caller's behalf.
function recovery(reason,field) {
  switch(reason) {
    case 'invalid_state':
    case 'invalid_history':
    case 'invalid_schedule':
      return 'restore_checkpoint'
    case 'missing_field':
      return 'supply_required_field'
    case 'invalid_input':
      return 'supply_calendar_input'
    case 'unknown_field':
      return 'remove_unknown_field'
    case 'negative_delta':
      return 'use_forward_target'
    case 'invalid_counter':
      return 'supply_unsigned_counter'
    case 'invalid_phase':
      return 'select_calendar_phase'
    case 'invalid_mode':
    case 'mode_conflict':
      return 'use_saved_mode'
    case 'invalid_pause':
      return 'supply_pause_flag'
    case 'capacity':
    case 'invalid_events':
    case 'event_mismatch':
      return 'request_due_page'
    case 'invalid_context':
    case 'invalid_authority':
      return 'refresh_host_context'
    case 'guest':
      return 'request_host_advance'
    case 'wrong_actor':
    case 'wrong_payer':
    case 'wrong_owner':
    case 'wrong_epoch':
      return 'refresh_grant'
    case 'wrong_world':
      return 'reopen_saved_world'
    case 'wrong_role':
    case 'wrong_target':
      return 'resolve_saved_role'
    case 'invalid_command':
    case 'wrong_kind':
    case 'payload_mismatch':
      return 'rebuild_bound_command'
    case 'archive_required':
    case 'invalid_archive':
      return 'restore_receipt_index'
    case 'id_conflict':
      return 'recover_original_command'
    case 'stale_revision':
      return 'reload_current_revision'
    case 'unsafe_skip':
      return 'request_skip_clearance'
    case 'pending_target':
      return 'resume_saved_page'
    case 'paused':
      return 'resume_offline_session'
    case 'no_progress':
      return field==='input.tick'?'request_active_ticks':'select_later_target'
    case 'overflow':
      return field==='input.gameMs'?'reduce_tick_target':'restore_counter_capacity'
    case 'clock_drift':
      return field==='context.retainedMs'?'read_retained_clock':'derive_from_active_ticks'
    case 'skip_ticks':
      return 'keep_current_tick'
    case 'admission_mismatch':
      return 'read_admitted_ticks'
    default:
      return 'request_host_review'
  }
}

/**
 * Read-only refusal boundary. Use the accepted reader exactly once so a
 * retired command needs only one archive lookup. Preserve its success record
 * and the contract's entire refusal receipt, including any previous grant.
 * Recovery belongs to this adapter and is never inserted into saved history.
 */
export function refuseAdvanceCalendar(state,input,context) {
  const result=readAdvanceCalendar(state,input,context)
  if(result.ok)return result
  return {...result,recovery:recovery(result.reason,result.receipt.field)}
}
