import {unavailableResolveRole} from './unavailable.js'
import {resolveRole} from '../../../../Elsewhere/src/world-depth/id/contract.js'

// This projection runs on the trusted side of the reader boundary. The caller
// owns the request, accepted save, plan and provider. Only the public cursor
// and projected result can cross that boundary. A viewer flag grants nothing.
const own = (value,key) => Object.hasOwn(value,key)
const text = value => typeof value === 'string' && value.length > 0
const slotNumber = value => Number.isInteger(value) && value >= 0 && value <= 65535

function cursorKey(state) {
  if (!state || typeof state !== 'object' || Array.isArray(state) ||
      Reflect.ownKeys(state).length !== 1 || !own(state,'planKey')) return null
  const key = state.planKey
  if (!text(key)) return null
  return key
}

// Provider diagnostics and manifest paths can contain private names. Only
// fixed public fields and recovery actions belong in a reader's refusal.
function publicFailure(reason,field) {
  switch (reason) {
    case 'version_conflict': {
      const known = ['input.schema','input.planKey','state.planKey','context.pair',
        'context.plan.version','context.plan.key','world.planKey','world.generatorId',
        'reply.data.receipt.schema','reply.data.receipt.planKey']
      return [reason,known.includes(field) ? field : 'world.planKey','reload_matching_world']
    }
    case 'missing_required_role':
    case 'duplicate_binding':
    case 'alias_cycle':
    case 'invalid_manifest':
      return [reason,'context.plan.bindings','reload_manifest']
    case 'missing_provider':
    case 'invalid_lookup':
      return [reason,'context.provider','reconnect_provider']
    case 'invalid_pair':
    case 'invalid_seed':
      return [reason,'world.planKey','reload_matching_world']
    case 'stale_reply':
    case 'invalid_reply':
      return [reason,'reply','request_fresh_reply']
    case 'binding_conflict':
      return [reason,'input.role','refresh_selection']
    case 'invalid_slot':
    case 'invalid_level':
    case 'invalid_schema':
    case 'invalid_id':
    case 'invalid_role':
    case 'invalid_position':
    case 'missing_field':
    case 'unknown_field':
    case 'invalid_input':
      if (typeof field === 'string' && field.startsWith('context.plan.bindings'))
        return [reason,'context.plan.bindings','reload_manifest']
      return [reason,'input','review_request']
    default:
      return ['invalid_reply','reply','request_fresh_reply']
  }
}

function localView(success,action) {
  return {preview:null,locked:false,success,action}
}

// The public cursor has one field. The private B05 snapshot in acceptedState
// retains its prior receipt. The owner keeps the complete progress identity.
export function visibilityResolveRole(state,input,context) {
  const key = cursorKey(state)
  const next = key === null ? null : {planKey:key}
  function denied(reason,field,action) {
    return {
      ok:false,next,events:[],reason,receipt:{field},view:localView(false,action)
    }
  }
  if (key === null) return denied('invalid_input','state','review_request')
  if (!context || typeof context !== 'object' || !own(context,'acceptedState'))
    return denied('missing_provider','context.provider','reconnect_provider')
  const accepted = context.acceptedState
  if (!accepted || accepted.planKey !== key)
    return denied('version_conflict','state.planKey','reload_matching_world')
  if (!input || typeof input !== 'object' || Array.isArray(input))
    return denied('invalid_input','input','review_request')
  if (input.planKey !== key)
    return denied('version_conflict','input.planKey','reload_matching_world')
  if (input.schema !== 1)
    return denied('version_conflict','input.schema','reload_matching_world')

  let result
  try {
    // A detached inspector can use the pinned contract with its trusted pure
    // lookup. B05 still requires a live role source for an attached World.
    const packet = own(context,'resolveRole') ? context : {...context,resolveRole}
    result = unavailableResolveRole(accepted,input,packet)
  } catch {
    return denied('invalid_reply','reply','request_fresh_reply')
  }
  if (!result.ok) return denied(...publicFailure(result.reason,result.receipt.field))
  const receipt = result.receipt
  if (result.next !== accepted || result.events.length !== 0 || result.reason !== null ||
      receipt?.planKey !== key || receipt.schema !== 1 || !text(receipt.role) ||
      receipt.role !== input.role || !slotNumber(receipt.slot) || receipt.slot !== input.slot)
    return denied('invalid_reply','reply','request_fresh_reply')

  // Site and entity IDs can encode a location. Share only the requested
  // logical selection. Placement, canonical names, source, progress,
  // inventory and diagnostics remain on the trusted side.
  return {
    ok:true,next,events:[],reason:null,
    receipt:{planKey:key,schema:1,role:receipt.role,slot:receipt.slot},
    view:localView(true,null)
  }
}
