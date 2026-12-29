import {readDescribeAction} from './read.js'
import {scopedActionRequest} from './eligible.js'

// Recovery IDs are presentation keys. They never dispatch a command or
// replace the contract's reason, field, proposed focus or edge history.
function recovery(reason, field, input) {
  switch (reason) {
    case 'invalid_input':
      return input == null ? 'supply_input' : 'replace_input'
    case 'missing_field':
      return 'supply_field'
    case 'unknown_field':
      return 'remove_field'
    case 'invalid_id':
      return 'correct_id'
    case 'invalid_cost':
      return 'correct_cost'
    case 'invalid_code':
      return 'correct_permission'
    case 'invalid_state':
    case 'invalid_history':
      return 'restore_snapshot'
    case 'invalid_world':
    case 'world_conflict':
      return 'reopen_world'
    case 'invalid_mode':
      return 'choose_mode'
    case 'invalid_phase':
      return 'choose_phase'
    case 'invalid_remap':
      return 'reset_remap'
    case 'invalid_layer':
    case 'hidden_layer':
      return 'show_world'
    case 'invalid_capture':
    case 'captured_input':
      return 'release_capture'
    case 'invalid_edge':
    case 'edge_conflict':
      return 'use_new_edge'
    case 'invalid_time':
      return 'correct_timing'
    case 'invalid_focus':
    case 'focus_changed':
    case 'no_focus':
      return 'refresh_focus'
    case 'prompt_conflict':
      return 'restore_prompt'
    case 'remap_cancelled':
      return 'keep_binding'
    case 'binding_conflict':
      if (field === 'context.remap') return 'keep_binding'
      if (field === 'input.cancel') return 'choose_distinct_cancel'
      if (field === 'context.binding') return 'use_prompt_cancel'
      return 'refresh_bindings'
    case 'invalid_binding':
      return 'refresh_bindings'
    case 'busy':
      return 'retry_when_free'
    case 'unavailable':
      return 'choose_available_action'
    case 'locked':
      return 'check_permission'
    case 'insufficient':
      return 'check_cost'
    default:
      return 'refresh_prompt'
  }
}

// The accepted reader owns validation and immutable successful action data.
// Filter versioned host references before ranking, including on inspection.
// A matching fresh denial may propose a return to prior UI focus. Preserve
// that proposal separately from the untouched host snapshot and its history.
export function refuseDescribeAction(state, input, context) {
  const request = scopedActionRequest(input, context)
  const result = readDescribeAction(state, input, request)
  if (result.ok) return result
  const {reason, receipt} = result
  return {
    ...result,
    receipt: Object.freeze({
      ...receipt,
      recovery: recovery(reason, receipt.field, input)
    })
  }
}
