import {bindSetResidency} from './bind.js'

function recover(reason) {
  switch (reason) {
    case 'unsupported_revision': return 'open_pinned_build'
    case 'world_conflict':
    case 'version_conflict':
    case 'invalid_seed': return 'reload_matching_world'
    case 'permission_denied':
    case 'illegal_reference':
    case 'mode_conflict':
    case 'invalid_access': return 'rejoin'
    case 'sector_in_use': return 'retain'
    case 'near_required': return 'request_near'
    case 'view_unavailable':
    case 'handle_conflict': return 'rebuild_view'
    case 'stale_epoch':
    case 'retired_epoch':
    case 'revision_conflict':
    case 'generation_conflict':
    case 'command_conflict': return 'inspect'
    case 'invalid_state':
    case 'counter_overflow':
    case 'revision_overflow': return 'restore_save'
    case 'invalid_reply':
    case 'stale_reply':
    case 'result_mismatch': return 'request_fresh_reply'
    default: return 'review_request'
  }
}

// Only the transient preview is replaced. The host keeps the save, its
// collision owner and the original discard instructions. Releasing a UI
// lock cannot grant movement before the renderer has frame and ground.
export function unavailableSetResidency(state, input, context) {
  const result = bindSetResidency(state, input, context)
  const fresh = result.ok && result.next.revision > state.revision
  const status = result.ok ? result.next.stream?.status : null
  const success = fresh && (status === 'released' || (status === 'resident' && result.bindings.control))
  const view = {
    locked:false, preview:null, success,
    action:result.ok ? null : recover(result.reason)
  }
  return {...result, view}
}
