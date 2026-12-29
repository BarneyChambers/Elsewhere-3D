import { schemaRestoreLedger } from './schema.js'

// The three-argument route retains the contract's host lead and binding checks.
// A host with separate access controls supplies a trusted fourth argument.
// Never read permission or mode from an imported save. Inspection can reopen
// an existing receipt but cannot publish a marker or append a change.
const property = (record, key) => {
  if (record === null || typeof record !== 'object') return undefined
  const descriptor = Object.getOwnPropertyDescriptor(record, key)
  return descriptor?.enumerable && Object.hasOwn(descriptor, 'value')
    ? descriptor.value : undefined
}

function refusal(state, reason, field) {
  return {
    ok: false,
    next: state,
    events: [],
    reason,
    receipt: Object.freeze({field, recovery: 'preserve_original'})
  }
}

function evaluate(state, input, context, policy) {
  if (policy !== undefined && property(policy, 'permitted') !== true) {
    return refusal(state, 'permission_denied', 'policy.permitted')
  }
  const mode = policy === undefined ? 'restore' : property(policy, 'mode')
  if (mode !== 'restore' && mode !== 'inspect') {
    return refusal(state, 'invalid_mode', 'policy.mode')
  }

  // The schema owner delegates to the contract. Its proposed next state is
  // private until the caller selects an eligible record and publishes it.
  const result = schemaRestoreLedger(state, input, context)
  if (!result.ok) return result
  if (mode === 'inspect' && result.next !== state) {
    return refusal(state, 'read_only', 'policy.mode')
  }
  return result
}

// Batch mode is explicit so a list passed as a single malformed envelope
// retains its original error. Every candidate sees the same checkpoint,
// capacity and host identity. Indices preserve duplicates and source order.
// There is no ranking, charging or chaining of unpublished changes here.
export function eligibleRestoreLedger(state, input, context, policy = undefined) {
  if (property(policy, 'batch') !== true) return evaluate(state, input, context, policy)
  if (!Array.isArray(input) || Reflect.ownKeys(input).length !== input.length + 1) {
    return refusal(state, 'invalid_input', 'input')
  }
  const candidates = []
  for (let i = 0; i < input.length; i++) {
    const descriptor = Object.getOwnPropertyDescriptor(input, i)
    if (!descriptor?.enumerable || !Object.hasOwn(descriptor, 'value')) {
      return refusal(state, 'invalid_input', 'input.' + i)
    }
    candidates.push(descriptor.value)
  }
  const eligible = []
  const results = []
  for (let i = 0; i < candidates.length; i++) {
    const result = evaluate(state, candidates[i], context, policy)
    results.push(result)
    if (result.ok) eligible.push(i)
  }
  return {eligible, results}
}
