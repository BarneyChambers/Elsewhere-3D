// Read a versioned atlas answer without publishing state or touching the UI.
// The caller supplies the original resolveRole input, accepted state, pair, plan,
// the trusted atlas resolveRole service and its pure lookup(plan, role).
// Only context.reply is transport data.
// One client request ID belongs to one worker generation. Restarting the worker
// invalidates old replies, including those for a reused ID and the same world.
const record = value => value !== null && typeof value === 'object' &&
  [Object.prototype, null].includes(Object.getPrototypeOf(value))
const natural = value => Number.isSafeInteger(value) && value >= 0
const own = (value, key) => Object.hasOwn(value, key)

// Compare finite JSON values independent of record field order. A worker clone
// must not add effects, alter the prior receipt or replace the accepted snapshot.
// Compare iteratively so a deeply nested save cannot overflow the call stack.
function sameValue(actual, expected) {
  const pending = [[actual, expected]]
  while (pending.length) {
    const [a, b] = pending.pop()
    if (b === null || typeof b !== 'object') {
      if (a !== b || !(b === null || typeof b === 'string' || typeof b === 'boolean' || Number.isFinite(b)))
        return false
      continue
    }
    if (Array.isArray(b)) {
      if (!Array.isArray(a) || a.length !== b.length) return false
    } else if (!record(a) || !record(b)) return false
    const fields = Object.keys(b)
    if (Object.keys(a).length !== fields.length) return false
    for (const key of fields) {
      if (!own(a, key)) return false
      pending.push([a[key], b[key]])
    }
  }
  return true
}

export function receiveResolveRole(state, input, context) {
  const refuse = (reason, field, actualSchema) => ({
    ok: false, next: state, events: [], reason,
    receipt: Object.freeze(reason === 'version_conflict'
      ? {field, recovery: 'reload_matching_world', supportedSchema: 1,
        actualSchema: natural(actualSchema) ? actualSchema : null}
      : {field})
  })
  if (!record(context) || !record(context.reply)) return refuse('invalid_reply', 'context.reply')
  const {reply, requestId, generation, pair, plan, resolveRole, lookup} = context
  if (!natural(requestId) || reply.id !== requestId) return refuse('stale_reply', 'reply.id')
  if (!natural(generation) || reply.generation !== generation) return refuse('stale_reply', 'reply.generation')
  if (own(reply, 'error') || !record(reply.data)) return refuse('invalid_reply', 'reply.data')
  if (own(reply, 'cost') && (!Array.isArray(reply.cost) || reply.cost.length !== 2 ||
      ![0, 1].every(i => Number.isFinite(reply.cost[i]) && reply.cost[i] >= 0)))
    return refuse('invalid_reply', 'reply.cost')
  if (!record(input)) return refuse('invalid_input', 'input')
  if (input.schema !== 1) return refuse('version_conflict', 'input.schema', input.schema)
  if (!record(plan) || plan.version !== 1)
    return refuse('version_conflict', 'context.plan.version', plan?.version)
  if (!record(pair) || typeof pair.generator !== 'string' || !pair.generator || pair.atlas !== pair.pin)
    return refuse('version_conflict', 'context.pair', input.schema)
  if (typeof plan.seed !== 'string' || plan.key !== JSON.stringify([pair.generator, plan.seed, 'world', 1]))
    return refuse('version_conflict', 'context.plan.key', input.schema)
  if (!record(state) || state.planKey !== plan.key) return refuse('version_conflict', 'state.planKey', input.schema)
  if (input.planKey !== plan.key) return refuse('version_conflict', 'input.planKey', input.schema)

  const data = reply.data
  if (typeof data.ok !== 'boolean' || !record(data.receipt)) return refuse('invalid_reply', 'reply.data.receipt')
  const {receipt} = data
  if ((data.ok || own(receipt, 'schema')) && receipt.schema !== 1)
    return refuse('version_conflict', 'reply.data.receipt.schema', receipt.schema)
  if ((data.ok || own(receipt, 'planKey')) && receipt.planKey !== plan.key)
    return refuse('version_conflict', 'reply.data.receipt.planKey', receipt.schema)
  if (typeof resolveRole !== 'function') return refuse('missing_provider', 'context.resolveRole')
  if (typeof lookup !== 'function') return refuse('invalid_lookup', 'context.lookup')

  // The pinned owner alone resolves aliases and detects duplicate bindings.
  // Supply its pure lookup, with no cache or presentation callbacks. Expose
  // the owner's immutable result only after the complete worker reply agrees.
  const expected = resolveRole(state, input, {pair, plan, lookup})
  if (!expected.ok) {
    if (expected.reason === 'version_conflict')
      return refuse('version_conflict', expected.receipt.field, input.schema)
    return expected
  }
  if (data.ok) {
    for (const key of ['role', 'canonicalRole', 'entity', 'siteId', 'at', 'level', 'slot', 'progressKey']) {
      if (!sameValue(receipt[key], expected.receipt[key]))
        return refuse('binding_conflict', 'reply.data.receipt.' + key)
    }
  }
  if (!sameValue(data, expected)) return refuse('invalid_reply', 'reply.data')
  return expected
}
