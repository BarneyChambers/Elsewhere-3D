import {receiveResolveRole} from './receive.js'
import {GENERATOR_ID} from '../../../../Elsewhere/src/revision.js'

// Retained inspectors can replay a self-contained packet. An attached World
// is authoritative even when the complete packet belongs to an older world.
function liveConflict(context) {
  if (!context || !Object.hasOwn(context, 'world')) return null
  const {world, pair, plan} = context
  if (world?.generatorId !== GENERATOR_ID || pair?.generator !== GENERATOR_ID)
    return 'context.world.generatorId'
  if (typeof world.seed !== 'string' || world.seed !== plan?.seed)
    return 'context.world.seed'
  if (Object.hasOwn(world, 'worldPlan') && world.worldPlan?.key !== plan.key)
    return 'context.world.worldPlan.key'
  return null
}

// A read-only tooling record. Availability means that the binding can be
// inspected. Progress permission remains with the owner of the progress key.
// The original service receipt stays separate from presentation metadata.
export function presentResolveRole(state, input, context) {
  const field = liveConflict(context)
  let result = field ? {
    ok: false, next: state, events: [], reason: 'version_conflict',
    receipt: Object.freeze({field, recovery: 'reload_matching_world', supportedSchema: 1,
      actualSchema: Number.isSafeInteger(input?.schema) && input.schema >= 0 ? input.schema : null})
  } : receiveResolveRole(state, input, context)
  if (result.ok && Object.hasOwn(context, 'world') && Object.hasOwn(context.world, 'worldPlan') &&
      context.world.worldPlan !== context.plan) {
    // Verify the saved answer against the attached manifest as well as its original request.
    result = receiveResolveRole(state, input, {...context, plan:context.world.worldPlan})
  }
  if (!result.ok) {
    const {reason, receipt} = result
    const text = reason === 'version_conflict'
      ? 'World version conflict at ' + receipt.field + '. Reload the matching world.'
      : 'Role unavailable at ' + receipt.field + ' (' + reason + ').'
    return {
      ...result,
      presentation: Object.freeze({status: reason, available: false, text})
    }
  }

  const {receipt} = result
  const {role, canonicalRole, siteId, at, level, slot} = receipt
  const target = role === canonicalRole ? role : role + ' → ' + canonicalRole
  const text = target + ' · ' + siteId + ' · [' + at.join(', ') +
    '] m (y up) · level ' + level + ' · slot ' + slot
  return {
    ...result,
    presentation: Object.freeze({
      status: 'resolved',
      available: true,
      units: 'm',
      axes: 'x east, y up, z south',
      alias: role !== canonicalRole,
      text
    })
  }
}
