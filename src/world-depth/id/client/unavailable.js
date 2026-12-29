import {bindResolveRole} from './bind.js'
import {receiveResolveRole} from './receive.js'
import {GENERATOR_ID} from '../../../../Elsewhere/src/revision.js'

function recovery(reason,field) {
  switch (reason) {
    case 'version_conflict':
    case 'invalid_pair':
    case 'invalid_seed':
      return 'reload_matching_world'
    case 'missing_provider':
    case 'invalid_lookup':
      return 'reconnect_provider'
    case 'missing_required_role':
    case 'duplicate_binding':
    case 'alias_cycle':
    case 'invalid_manifest':
      return 'reload_manifest'
    case 'binding_conflict':
      return 'refresh_selection'
    case 'stale_reply':
    case 'invalid_reply':
      return 'request_fresh_reply'
    default:
      if (field.startsWith('context.plan.')) return 'reload_manifest'
      if (field.startsWith('reply.') || field === 'reply') return 'request_fresh_reply'
      return 'review_request'
  }
}

const natural = value => Number.isSafeInteger(value) && value >= 0
const own = (value,key) => Object.hasOwn(value,key)

// An explicit retry carries the reopened plan and fresh correlation IDs.
// Leave the incompatible reply untouched, even on a second interruption.
function retry(state,input,packet,denied) {
  const {reload,world,pair,resolveRole,lookup,generation,action} = packet
  if (!reload || typeof reload !== 'object') return denied('missing_provider','context.reload')
  const fresh = action === 'request_fresh_reply' && reload.generation === generation
  if (!natural(generation) || !natural(reload.generation) || (!fresh && reload.generation <= generation))
    return denied('stale_reply','context.reload.generation')
  if (!natural(reload.requestId) || (fresh && (!natural(packet.requestId) || reload.requestId <= packet.requestId)))
    return denied('stale_reply','context.reload.requestId')
  const plan = reload.plan
  if (!plan || plan.version !== 1) return denied('version_conflict','context.plan.version')
  if (pair?.generator !== world.generatorId || plan.seed !== world.seed ||
      plan.key !== JSON.stringify([world.generatorId,world.seed,'world',1]))
    return denied('version_conflict','world.planKey')
  if (state?.planKey !== plan.key) return denied('version_conflict','state.planKey')
  if (input?.planKey !== plan.key) return denied('version_conflict','input.planKey')
  if (typeof resolveRole !== 'function') return denied('missing_provider','context.resolveRole')
  if (typeof lookup !== 'function') return denied('invalid_lookup','context.lookup')
  const data = resolveRole(state,input,{pair,plan,lookup})
  if (!data?.ok) {
    if (typeof data?.reason !== 'string' || typeof data.receipt?.field !== 'string')
      return denied('invalid_reply','reply.data')
    return denied(data.reason,data.receipt.field)
  }
  const reply = {id:reload.requestId,generation:reload.generation,data}
  return {packet:{...packet,plan,requestId:reply.id,generation:reply.generation,reply}}
}

// The caller swaps only the transient view. No acknowledgement, input lock,
// cache write or saved-state mutation is performed by this adapter.
export function unavailableResolveRole(state,input,context) {
  function denied(reason,field) {
    return {
      ok:false,next:state,events:[],reason,receipt:Object.freeze({field}),
      view:{preview:null,locked:false,success:false,action:recovery(reason,field)}
    }
  }
  const world = context?.world
  if (!world || typeof world !== 'object') return denied('missing_provider','context.world')
  const {entry,featureId,action,view} = context
  if (typeof featureId !== 'string' || !featureId) return denied('missing_required_role','context.featureId')
  if (!entry?.id) return denied('missing_required_role','entry.id')
  if (entry.id !== featureId) return denied('binding_conflict','entry.id')
  if (action != null && (view?.action !== action || view.success !== false || view.locked !== false || view.preview !== null))
    return denied('invalid_input','context.action')

  // Only the exact two-field JSON projection belongs to an offline inspector.
  // restoreWorld returns a real World before the role source has reattached.
  // A valid archived reply alone cannot establish live availability.
  if (world.generatorId !== GENERATOR_ID) return denied('version_conflict','world.generatorId')
  const detached = [Object.prototype,null].includes(Object.getPrototypeOf(world)) &&
    own(world,'seed') && own(world,'generatorId') && Reflect.ownKeys(world).length === 2
  let packet = context
  let owner
  if (!detached || action === 'reconnect_provider') {
    if (!own(world,'roleSource') || typeof world.roleSource?.read !== 'function') {
      // Preserve version diagnostics before reconnecting. Never ask a cached
      // resolver to service this call while the live provider is absent.
      if (action == null) {
        if (context.pair?.generator !== world.generatorId || context.plan?.seed !== world.seed)
          return denied('version_conflict','world.planKey')
        const checked = receiveResolveRole(state,input,{...context,resolveRole:null,lookup:null})
        if (checked.reason === 'version_conflict') return denied(checked.reason,checked.receipt.field)
      }
      return denied('missing_provider','world.roleSource')
    }
    try {
      owner = world.roleSource.read(featureId)
    } catch {
      return denied('missing_provider','world.roleSource')
    }
    if (!owner) return denied('missing_required_role','entry.id')
    if (owner.featureId !== featureId) return denied('binding_conflict','entry.id')
    const trusted = owner.context
    if (!trusted) return denied('missing_provider','world.roleSource')
    if (['game','atlas','pin','generator'].some(key => trusted.pair?.[key] !== context.pair?.[key]))
      return denied('version_conflict','context.pair')
    packet = {...context,resolveRole:trusted.resolveRole,lookup:trusted.lookup}
  }
  if (action === 'reload_matching_world' || action === 'request_fresh_reply' || action === 'reload_manifest') {
    const reopened = retry(state,input,packet,denied)
    if (!reopened.packet) return reopened
    packet = reopened.packet
  } else if (action != null && action !== 'reconnect_provider' && action !== 'refresh_selection' && action !== 'review_request') {
    return denied('invalid_input','context.action')
  }
  if (owner) {
    const trusted = owner.context
    if (trusted.generation !== packet.generation) return denied('stale_reply','reply.generation')
    if (trusted.requestId !== packet.requestId) return denied('stale_reply','reply.id')
    // Require the live acknowledgement to agree with the exact requested
    // role, state and prior receipt before validating the incoming packet.
    const checked = receiveResolveRole(state,input,trusted)
    if (!checked.ok) return denied(checked.reason,checked.receipt.field)
  }
  const active = {
    seed:world.seed,generatorId:world.generatorId,
    worldPlan:own(world,'worldPlan') ? world.worldPlan : owner?.context.plan ?? packet.plan,
    roleSource:{read:id => id === featureId ? {featureId,state,input,context:packet} : null}
  }
  let binding
  try {
    if (owner) bindResolveRole({...active,roleSource:{read:() => owner}},entry)
    binding = bindResolveRole(active,entry)
  } catch (error) {
    if (typeof error?.code !== 'string' || typeof error.field !== 'string') throw error
    return denied(error.code,error.field)
  }
  return {
    ok:true,next:state,events:[],reason:null,receipt:binding.receipt,
    view:{preview:null,locked:false,success:true,action:null}
  }
}
