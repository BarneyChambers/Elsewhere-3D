import {GENERATOR_ID} from '../../../../Elsewhere/src/revision.js'
import {bindResolveRole} from './bind.js'
import {presentResolveRole} from './present.js'

const record = value => value !== null && typeof value === 'object' &&
  !Array.isArray(value)
const natural = value => Number.isSafeInteger(value) && value >= 0
const own = (value, key) => Object.hasOwn(value, key)

// A checkpoint belongs to one inspection and is stored separately from the
// accepted world. A null receipt means acknowledgement did not survive.
function sameRequest(saved, input) {
  if (!record(saved) || !record(input)) return false
  const fields = Object.keys(saved)
  return fields.length === Object.keys(input).length &&
    fields.every(key => own(input, key) && saved[key] === input[key])
}

// The requested role can be an alias without its own source field. Use
// the physical entity selected by the immutable request for this comparison.
// The owner still validates the complete graph and the exact coordinates.
function placement(plan, entity) {
  const rows = plan?.bindings
  if (typeof entity !== 'string' || !rows || typeof rows !== 'object') return
  return Object.values(rows).find(row => record(row) && !own(row, 'aliasOf') && row.id === entity)
}

function refuse(state, reason, field, schema) {
  const conflict = reason === 'version_conflict'
  const receipt = conflict
    ? {field, recovery: 'reload_matching_world', supportedSchema: 1,
      actualSchema: natural(schema) ? schema : null}
    : {field}
  const text = conflict
    ? 'World version conflict at ' + field + '. Reload the matching world.'
    : 'Role unavailable at ' + field + ' (' + reason + ').'
  return {ok: false, next: state, events: [], reason, receipt: Object.freeze(receipt),
    presentation: Object.freeze({status: reason, available: false, text})}
}

export function syncResolveRole(state, input, context) {
  const fail = (reason, field, schema) => refuse(state, reason, field, schema)
  if (!record(context)) return fail('invalid_reply', 'context.reply')
  const {checkpoint, pair, plan, requestId, generation, resolveRole, lookup} = context
  if (!record(input)) return fail('invalid_input', 'input')
  if (input.schema !== 1) return fail('version_conflict', 'input.schema', input.schema)
  if (!record(plan) || plan.version !== 1)
    return fail('version_conflict', 'context.plan.version', plan?.version)
  if (!record(pair) || ![pair.generator, pair.game, pair.atlas].every(id => typeof id === 'string' && id.length > 0) ||
      pair.atlas !== pair.pin) return fail('version_conflict', 'context.pair', input.schema)
  if (typeof plan.seed !== 'string' || plan.key !== JSON.stringify([pair.generator, plan.seed, 'world', 1]))
    return fail('version_conflict', 'context.plan.key', input.schema)
  if (!record(state) || state.planKey !== plan.key)
    return fail('version_conflict', 'state.planKey', input.schema)
  if (input.planKey !== plan.key) return fail('version_conflict', 'input.planKey', input.schema)
  if (!record(checkpoint)) return fail('invalid_checkpoint', 'context.checkpoint')
  if (!natural(state.revision) || checkpoint.revision !== state.revision)
    return fail('stale_checkpoint', 'context.checkpoint.revision')
  if (!sameRequest(checkpoint.input, input)) return fail('stale_checkpoint', 'context.checkpoint.input')
  if (!natural(requestId) || checkpoint.requestId !== requestId)
    return fail('stale_checkpoint', 'context.checkpoint.requestId')
  if (!natural(generation) || !natural(checkpoint.generation) || generation < checkpoint.generation)
    return fail('stale_checkpoint', 'context.checkpoint.generation')
  if (!own(checkpoint, 'receipt') || (checkpoint.receipt !== null && !record(checkpoint.receipt)))
    return fail('invalid_checkpoint', 'context.checkpoint.receipt')
  if (typeof resolveRole !== 'function') return fail('invalid_lookup', 'context.resolveRole')
  if (typeof lookup !== 'function') return fail('invalid_lookup', 'context.lookup')

  // Reject a mismatched saved schema before consulting any placement lookup.
  // A live transport envelope still belongs to its original worker generation.
  if (checkpoint.receipt !== null && own(checkpoint.receipt, 'schema') && checkpoint.receipt.schema !== 1)
    return fail('version_conflict', 'reply.data.receipt.schema', checkpoint.receipt.schema)
  if (own(context, 'reply')) {
    const {reply} = context
    if (record(reply) && reply.id === requestId && reply.generation === generation &&
        !own(reply, 'error') && record(reply.data) && reply.data.ok === true &&
        record(reply.data.receipt) && own(reply.data.receipt, 'schema') && reply.data.receipt.schema !== 1)
      return fail('version_conflict', 'reply.data.receipt.schema', reply.data.receipt.schema)
  }

  const original = placement(plan, input.entity)
  if (original && own(original, 'source') && own(input, 'source') &&
      typeof input.source === 'string' && input.source && input.source !== original.source)
    return fail('binding_conflict', 'input.source')

  // A restored World can still be waiting for its owner. A generation or
  // request ID copied from a checkpoint does not establish a live connection.
  if (own(context, 'world')) {
    const {world, entry, featureId = entry?.id} = context
    if (world?.generatorId !== GENERATOR_ID || pair.generator !== GENERATOR_ID)
      return fail('version_conflict', 'context.world.generatorId', input.schema)
    if (world.seed !== plan.seed)
      return fail('version_conflict', 'context.world.seed', input.schema)
    if (own(world, 'worldPlan') && world.worldPlan?.key !== plan.key)
      return fail('version_conflict', 'context.world.worldPlan.key', input.schema)
    const source = own(world, 'roleSource') && world.roleSource
    // A legacy read may fill a cache before returning, even on a failed
    // request. Only accept a read-only preparation with an optional atomic
    // publish step. The publisher receives the verified owner receipt.
    if (typeof source?.prepare !== 'function') return fail('missing_provider', 'world.roleSource')
    if (!own(world, 'worldPlan')) return fail('missing_provider', 'world.worldPlan')
    if (typeof featureId !== 'string' || !featureId) return fail('missing_required_role', 'context.featureId')
    if (entry && entry.id !== featureId) return fail('binding_conflict', 'entry.id')
    if (entry && own(entry, 'worldRole') && entry.worldRole !== input.role)
      return fail('binding_conflict', 'entry.worldRole')

    const activePlan = world.worldPlan
    const changedSource = manifest => {
      const row = placement(manifest, input.entity)
      return original && row && original.source !== row.source
    }
    // Before any provider call, validate the entire graph in the durable
    // and attached manifests. Use the pinned pure service for both reads.
    const durable = resolveRole(state, input, {pair, plan, lookup})
    if (!durable.ok) return fail(durable.reason, durable.receipt.field, input.schema)
    if (changedSource(activePlan)) return fail('binding_conflict', 'context.plan.bindings.source')
    // Retained presenters do not inspect world.worldPlan themselves.
    // Compare the durable result to the active manifest explicitly.
    const activeRead = presentResolveRole(state, input, {pair, plan: activePlan, requestId,
      generation, resolveRole, lookup, reply: {id: requestId, generation, data: durable}})
    if (!activeRead.ok) return activeRead
    if (checkpoint.receipt !== null) {
      const data = {...durable, receipt: checkpoint.receipt}
      const prior = presentResolveRole(state, input, {...context, reply: {id: requestId, generation, data}})
      if (!prior.ok) return prior
    }
    if (own(context, 'reply')) {
      const delivered = presentResolveRole(state, input, context)
      if (!delivered.ok) return delivered
    }

    let staged
    try {
      staged = source.prepare(featureId)
    } catch {
      return fail('missing_provider', 'world.roleSource')
    }
    const request = staged?.request
    if (!request) return fail('missing_required_role', 'entry.id')
    if (own(staged, 'publish') && typeof staged.publish !== 'function')
      return fail('missing_provider', 'world.roleSource')
    const owner = request.context
    if (!owner) return fail('missing_provider', 'world.roleSource')
    if (owner.generation !== generation) return fail('stale_reply', 'reply.generation')
    if (owner.requestId !== requestId) return fail('stale_reply', 'reply.id')
    if (['game', 'atlas', 'pin', 'generator'].some(k => owner.pair?.[k] !== pair[k]))
      return fail('version_conflict', 'context.pair', input.schema)
    if (changedSource(owner.plan)) return fail('binding_conflict', 'context.plan.bindings.source')

    // Validate the returned request and reply with the caller's trusted
    // services. Never execute a replacement resolver supplied by a reply.
    const packet = {...request, context: {...owner, resolveRole, lookup}}
    const active = {seed: world.seed, generatorId: world.generatorId, worldPlan: activePlan,
      roleSource: {read: () => packet}}
    try {
      bindResolveRole(active, entry ?? {id: featureId})
    } catch (error) {
      if (!error?.code || !error.field) throw error
      // The binding adapter preserves the failing field but drops the
      // schema. Recover it from the failing boundary of the staged packet.
      const schema = error.field === 'context.plan.version' ? owner.plan?.version
        : error.field === 'input.schema' ? request.input?.schema
          : owner.reply?.data?.receipt?.schema
      return fail(error.code, error.field, schema)
    }
    const checked = presentResolveRole(state, input, {...context, reply: owner.reply})
    if (!checked.ok) return checked
    if (world.roleSource !== source || world.worldPlan !== activePlan)
      return fail('stale_reply', 'world.roleSource')
    // No cache write occurs until every checkpoint, caller envelope,
    // provider response and active version has passed. A provider must
    // atomically replace a cache entry or leave it alone on interruption.
    if (own(staged, 'publish')) {
      try {
        staged.publish(checked.receipt)
      } catch {
        return fail('missing_provider', 'world.roleSource')
      }
    }
    return checked
  }

  let live
  if (own(context, 'reply')) {
    live = presentResolveRole(state, input, context)
    if (!live.ok) return live
  }
  if (checkpoint.receipt !== null) {
    // Compare the untrusted saved receipt against a new atlas inspection.
    const data = {ok: true, next: state, events: [], reason: null, receipt: checkpoint.receipt}
    return presentResolveRole(state, input, {...context, reply: {id: requestId, generation, data}})
  }
  if (live) return live

  // Reissue an interrupted read from durable inputs. No previous presentation
  // or transport reply is needed, and no progress transaction is replayed.
  const data = resolveRole(state, input, {pair, plan, lookup})
  if (!data.ok) return fail(data.reason, data.receipt.field, input.schema)
  return presentResolveRole(state, input, {...context, reply: {id: requestId, generation, data}})
}
