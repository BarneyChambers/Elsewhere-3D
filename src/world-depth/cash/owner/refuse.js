import { postLedger } from '../contract.js'
import { readPostLedger } from './read.js'

// Recovery is advice for the caller. It is never written into the journal,
// applied automatically, or used to replace the contract's reason or field.
function recoveryFor(reason, field) {
  switch (reason) {
    case 'invalid_input':
    case 'missing_field':
      return 'supply_input'
    case 'invalid_context':
    case 'invalid_access':
    case 'invalid_price':
    case 'invalid_phase':
      return 'refresh_context'
    case 'guest':
      return 'request_host'
    case 'access_denied':
      return 'obtain_access'
    case 'version_conflict':
      return 'reopen_matching_world'
    case 'invalid_seed':
      return 'restore_seed'
    case 'payer_conflict':
    case 'target_conflict':
    case 'binding_conflict':
    case 'wallet_conflict':
    case 'unknown_owner':
    case 'invalid_slot':
      return 'resolve_owners'
    case 'request_conflict':
      return 'retry_original_request'
    case 'request_closed':
      return 'read_receipt'
    case 'revision_conflict':
      return 'refresh_ledger'
    case 'revision_overflow':
      return 'reconcile_revisions'
    case 'missing_hold':
      return 'check_reservation'
    case 'missing_commit':
      return 'check_settlement'
    case 'price_conflict':
      return 'refresh_quote'
    case 'insufficient_funds':
      return 'check_balance'
    case 'insufficient_stock':
      return 'check_stock'
    case 'storage_full':
      return 'free_space'
    case 'balance_overflow':
      return 'check_credit_capacity'
    default:
      if (field.startsWith('state.')) return 'reconcile_snapshot'
      if (field.startsWith('context.')) return 'refresh_context'
      return 'correct_input'
  }
}

// Inspect through the accepted reader first. Refusal preserves the exact
// snapshot, including unrelated save data and outstanding reservations.
// Only the contract can stage a successful change or acknowledge a retry.
export function refusePostLedger(state, input, context) {
  const checked = readPostLedger(state, input, context)
  if (!checked.ok) {
    const recovery = recoveryFor(checked.reason, checked.receipt.field)
    return { ...checked, recovery }
  }
  return postLedger(state, input, context)
}
