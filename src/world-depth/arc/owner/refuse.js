import {readMoveChapter} from './read.js'

// Guidance is separate from the contract receipt. In particular, never amend
// a previous acknowledgement or substitute a new command for a retry.
const recovery=Object.freeze({
  invalid_state:'restore_checkpoint',
  invalid_context:'restore_host_context',
  wrong_world:'reopen_matching_world',
  invalid_route:'reload_campaign_route',
  wrong_campaign:'reload_campaign_route',
  wrong_base:'refresh_home',
  wrong_return:'restore_public_return',
  invalid_history:'restore_checkpoint',
  invalid_input:'supply_input',
  missing_field:'supply_field',
  unknown_field:'remove_unknown_field',
  invalid_id:'correct_identifier',
  invalid_chapter:'select_valid_chapter',
  invalid_ids:'refresh_ordered_snapshot',
  invalid_action:'select_available_action',
  guest:'request_host_decision',
  invalid_authority:'restore_host_context',
  invalid_phase:'select_inspect_or_commit',
  wrong_actor:'restore_actor',
  wrong_payer:'restore_payer',
  wrong_owner:'restore_owner',
  wrong_epoch:'refresh_host_grant',
  invalid_command:'restore_command',
  wrong_kind:'restore_chapter_command',
  wrong_target:'restore_household_target',
  payload_mismatch:'restore_original_payload',
  id_conflict:'reopen_original_command',
  stale_revision:'refresh_checkpoint',
  invalid_clock:'reload_settled_clock',
  clock_pending:'resolve_clock_interruption',
  wrong_household:'select_saved_household',
  unknown_lead:'select_household_lead',
  facts_conflict:'refresh_facts',
  contacts_conflict:'refresh_paused_contacts',
  locked:'recover_visit',
  visit_closed:'resume_campaign',
  no_lock:'resume_campaign',
  invalid_transition:'select_available_transition',
  wrong_lead:'select_eligible_lead',
  missing_predecessor:'complete_campaign_predecessors',
  missing_destination:'restore_binding_and_retry',
  invalid_binding:'resolve_home_role',
  wrong_role:'resolve_selected_home',
  binding_conflict:'restore_saved_binding',
  invalid_position:'resolve_home_position',
  inaccessible_destination:'restore_access_and_retry',
  overflow:'retain_checkpoint'
})

// This boundary is read-only, including for a commit envelope. A successful
// inspection can be submitted to moveChapter by the existing host. A denial
// keeps the state by identity, the exact field, and all prior receipt data.
export function refuseMoveChapter(state,input,context) {
  const result=readMoveChapter(state,input,context)
  if(result.ok)return result
  const {reason}=result
  const absent=reason==='missing_field'||reason==='invalid_input'&&input===undefined
  return Object.freeze({...result,category:absent?'absent':'denied',
    recovery:Object.hasOwn(recovery,reason)?recovery[reason]:'retain_checkpoint'})
}

Object.defineProperty(refuseMoveChapter,'graph',{value:readMoveChapter.graph,enumerable:true})
