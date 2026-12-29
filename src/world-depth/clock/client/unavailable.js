import {bindAdvanceCalendar} from './bind.js'

// A replacement view for the calendar controls. The caller keeps the saved
// checkpoint until it publishes a fresh host proposal. Never promote a
// preview, edit a command or manufacture authority to recover a refusal.
function alternative(reason,field) {
  switch(reason) {
    case 'paused':
      return ['resume','Resume solo play and request the next active step.']
    case 'guest':
    case 'invalid_authority':
    case 'read_only':
      return ['sync_host','Return to play and sync the clock with the host.']
    case 'negative_delta':
    case 'no_progress':
    case 'invalid_counter':
    case 'admission_mismatch':
    case 'skip_ticks':
      return ['request_step','Request a new forward step from the current clock.']
    case 'clock_drift':
      return field==='context.retainedMs'
        ?['sync_mode','Refresh the mode clock and request its next step.']
        :['sync_clock','Refresh the saved clock before requesting another step.']
    case 'mode_conflict':
    case 'invalid_mode':
      return ['sync_mode','Return to the saved mode and refresh its clock.']
    case 'wrong_world':
    case 'wrong_role':
    case 'wrong_target':
      return ['open_world','Reopen the matching world and its saved calendar.']
    case 'wrong_actor':
    case 'wrong_payer':
    case 'wrong_owner':
    case 'wrong_epoch':
      return ['sync_host','Refresh the host session before requesting a step.']
    case 'missing_checkpoint':
    case 'invalid_checkpoint':
    case 'invalid_state':
    case 'invalid_schedule':
    case 'invalid_history':
    case 'display_range':
    case 'overflow':
      return ['restore_checkpoint','Open a verified calendar checkpoint. Keep the current save.']
    case 'archive_required':
    case 'invalid_archive':
      return ['restore_receipt','Request the original command receipt from the host.']
    case 'pending_target':
      return ['resume_page','Continue the saved settlement with its resume command.']
    case 'capacity':
    case 'event_mismatch':
    case 'invalid_events':
    case 'catch_up_required':
      return ['request_page','Request the next bounded deadline page from the host.']
    case 'non_step':
      return ['open_skip','Use the matching rest, travel or unload action.']
    case 'unsafe_skip':
    case 'inactive':
      return ['return_to_play','Return to active play before requesting another step.']
    case 'id_conflict':
    case 'stale_revision':
      return ['refresh_revision','Refresh the latest receipt and request a new command.']
    case 'uncommitted':
    case 'missing_provider':
    case 'invalid_frame':
    case 'invalid_packet':
    case 'unknown_version':
    case 'result_mismatch':
      return ['request_frame','Request a verified calendar update from the host.']
    default:
      return ['request_frame','Refresh the host command and try again.']
  }
}

// The owner has verified the checkpoint and reconstructed the receipt.
// A historical receipt may still contain a resume command after completion
// or after a later page. Only the current pending revision can offer it.
function currentPage(next,receipt) {
  const resume=receipt.resume
  return next.pending!=null&&resume!=null&&
    receipt.revision===next.revision&&resume.revision===next.revision&&
    receipt.cursor===next.cursor&&receipt.sequence===next.sequence&&
    receipt.commandId===next.history[next.history.length-1]?.command.id
}

// Replace the entire optimistic view, including stale success messages.
// A duplicate never publishes a second delta or a second deadline event.
export function unavailableAdvanceCalendar(game) {
  const result=bindAdvanceCalendar(game)
  const reset={preview:null,inputLocked:false}
  if(!result.ok) {
    const [action,message]=alternative(result.reason,result.receipt.field)
    return {...result,fresh:false,deltaMs:0,
      ui:{...reset,status:'refused',action,message}}
  }
  if(currentPage(result.next,result.receipt)) {
    return {...result,ui:{...reset,status:'settling',action:'resume_page',
      message:'Continue the saved deadline settlement.'}}
  }
  if(!result.fresh&&result.next.pending!=null) {
    // Another page is now current. Refresh it from the host before
    // offering a continuation. This receipt acknowledges an older page.
    return {...result,ui:{...reset,status:'replayed',action:'refresh_revision',
      message:'Refresh the current deadline page with the host.'}}
  }
  if(!result.fresh) {
    return {...result,ui:{...reset,status:'replayed',action:null,message:''}}
  }
  return {...result,ui:{...reset,status:'ready',action:null,message:''}}
}
