import {readCaptureRun} from './read.js'

// Recovery hints belong to the reviewer, never the saved state. A missing
// observation is a request for evidence. It is not an authority denial and
// must never be filled from another attempt.
function hint(reason,field,absent) {
  if(absent||reason==='missing_field')return 'supply_input'
  if(field.startsWith('state.runs.')||['invalid_state','invalid_history','invalid_receipt'].includes(reason))
    return 'restore_checkpoint'
  switch(reason){
    case 'wrong_actor':case 'wrong_payer':case 'wrong_owner':case 'wrong_epoch':
      return 'verify_grant'
    case 'missing_manifest':case 'invalid_pair':case 'config_drift':case 'wrong_world':
    case 'invalid_seed':case 'invalid_tier':case 'invalid_settings':
      return 'load_matching_manifest'
    case 'missing_counter':case 'invalid_sample':case 'window_drift':case 'trace_drift':
    case 'clock_drift':case 'overflow':case 'run_failed':case 'invalid_result':
      return 'retain_attempt_and_rerun'
    case 'payload_mismatch':case 'wrong_kind':case 'wrong_target':case 'invalid_command':
      return 'restore_original_command'
    case 'id_conflict':return 'request_new_id'
    case 'stale_revision':return 'refresh_version'
    case 'capacity':return 'check_capacity'
    case 'invalid_context':return 'refresh_context'
    case 'unknown_field':return 'remove_unsupported_field'
    default:return 'check_input'
  }
}

export function refuseCaptureRun(state,input,context) {
  const result=readCaptureRun(state,input,context)
  if(result.ok)return result
  const {reason,receipt}=result
  const absent=input==null&&receipt.field==='input'
  const recovery=hint(reason,receipt.field,absent)
  // Keep the accepted, projected failure bundle and previous receipt intact.
  return Object.freeze({...result,events:Object.freeze(result.events),recovery})
}
