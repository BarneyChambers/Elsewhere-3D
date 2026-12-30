import {schemaSetResidency} from './schema.js'

// Copy accepted save data before freezing it. The caller may still need the
// original for rollback, and a proposed save must survive edits to that copy.
// Preserve sparse arrays and invalid scalar values for the contract to reject.
function snapshot(value, ancestors) {
  if (value === null || typeof value !== 'object') return {ok: true, value}
  if (ancestors.includes(value)) return {ok: false}
  const list = Array.isArray(value)
  const copy = list ? [] : {}
  const path = [...ancestors, value]
  for (const key of Reflect.ownKeys(value)) {
    if (list && key === 'length') continue
    const entry = Object.getOwnPropertyDescriptor(value, key)
    if (typeof key !== 'string' || !entry.enumerable || !Object.hasOwn(entry, 'value')) {
      return {ok: false}
    }
    const child = snapshot(entry.value, path)
    if (!child.ok) return child
    Object.defineProperty(copy, key, {value: child.value, enumerable: true})
  }
  if (list) copy.length = value.length
  return {ok: true, value: Object.freeze(copy)}
}

// Evaluation only proposes the contract's save and ordered effects. No GPU
// ownership changes until the host publishes them together. The schema owns
// input validation and the contract owns epochs, receipt replay, collision,
// observer pins and all four visit counters.
export function evaluateSetResidency(state, input, context) {
  const prior = snapshot(state, [])
  if (!prior.ok) {
    return {ok: false, next: state, events: [], reason: 'invalid_state', receipt: {field: 'state'}}
  }
  const proposal = schemaSetResidency(prior.value, input, context)
  // Inspection, a committed retry and a refusal all retain the accepted
  // snapshot. In particular, never publish the discard list as a disposal.
  if (proposal.next === prior.value || !proposal.ok) return {...proposal, next: state}
  return proposal
}
