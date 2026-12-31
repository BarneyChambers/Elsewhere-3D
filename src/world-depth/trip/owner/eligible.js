import {evaluateSettleJourney} from './evaluate.js'

function data(record, key) {
  const descriptor = Object.getOwnPropertyDescriptor(record, key)
  return descriptor?.enumerable && Object.hasOwn(descriptor, 'value')
}

function candidate(row) {
  if (row === null || typeof row !== 'object' || Array.isArray(row) ||
      ![Object.prototype, null].includes(Object.getPrototypeOf(row))) return false
  const fields = ['id', 'priority', 'input']
  if (Object.hasOwn(row, 'context')) fields.push('context')
  if (Reflect.ownKeys(row).length !== fields.length || !fields.every(k => data(row, k))) return false
  return typeof row.id === 'string' && row.id.length > 0 &&
    Number.isSafeInteger(row.priority) && row.priority >= 0 &&
    row.input !== null && typeof row.input === 'object' && !Array.isArray(row.input) &&
    data(row.input, 'trip') && row.input.trip === row.id
}

// Preserve extra keys, accessors and the prototype for the contract to
// reject. Never spread an unchecked request or turn an invalid phase into
// a valid inspection. No offer can publish an event or debit an account.
function inspect(context) {
  if (!context || typeof context !== 'object' || Array.isArray(context) ||
      !data(context, 'phase') || context.phase !== 'commit') return context
  const descriptors = Object.getOwnPropertyDescriptors(context)
  descriptors.phase.value = 'inspect'
  return Object.create(Object.getPrototypeOf(context), descriptors)
}

/**
 * A single authenticated command retains the ordinary contract. With a list
 * of offers, inspect only and return eligible indices in encounter order.
 * Scoped offers carry their own complete host context. A legacy local offer
 * has only {id, priority, input} and uses the checked host observation.
 * Never repair a stale, malformed or foreign context with local fields.
 * The host must still submit the original command once its leg wins.
 */
export function eligibleSettleJourney(state, input, context, candidates) {
  if (candidates === undefined) return evaluateSettleJourney(state, input, context)
  const request = evaluateSettleJourney(state, input, inspect(context))
  if (!request.ok || request.receipt.revision <= state.revision) return request

  const refuse = (reason, field) => ({
    ok: false, next: state, events: [], reason,
    receipt: {field, previous: state.history.length
      ? JSON.parse(JSON.stringify(state.history.at(-1).receipt)) : null}
  })
  if (!Array.isArray(candidates) || Reflect.ownKeys(candidates).length !== candidates.length + 1) {
    return refuse('invalid_candidate', 'candidates')
  }
  const eligible = []
  const ids = new Set()
  for (let i = 0; i < candidates.length; i++) {
    if (!data(candidates, i) || !candidate(candidates[i])) return refuse('invalid_candidate', 'candidates')
    const row = candidates[i]
    const observation = Object.hasOwn(row, 'context') ? inspect(row.context) :
      {...context, phase: 'inspect', command: {...context.command, target: row.id, payload: row.input}}
    const result = evaluateSettleJourney(state, row.input, observation)
    if (!result.ok || result.receipt.revision <= state.revision ||
        row.input.phase !== input.phase || observation.clear !== context.clear ||
        observation.clock.gameMs !== context.clock.gameMs || observation.clock.tick !== context.clock.tick) continue
    if (ids.has(row.id)) return refuse('duplicate_candidate', 'candidates.id')
    ids.add(row.id)
    eligible.push(i)
  }
  return eligible.length ? {...request, eligible} : refuse('no_candidate', 'candidates')
}
