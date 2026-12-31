import {commitSettleJourney} from './commit.js'

const keys = ['schema', 'revision', 'state', 'input', 'context']

function checkpointShape(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    [Object.prototype, null].includes(Object.getPrototypeOf(value)) &&
    Reflect.ownKeys(value).length === keys.length && keys.every(key => {
      const field = Object.getOwnPropertyDescriptor(value, key)
      return field?.enumerable && Object.hasOwn(field, 'value')
    })
}

// Both arguments have passed journal recovery. Compare by field so a JSON
// store may reorder object properties but may never reorder a cargo list.
function same(a, b) {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' ||
      Array.isArray(a) !== Array.isArray(b)) return false
  const fields = Object.keys(a)
  return fields.length === Object.keys(b).length &&
    fields.every(key => Object.hasOwn(b, key) && same(a[key], b[key]))
}

// The host persists only the last committed state and authenticated request.
// Never save the proposed next state, a derived fare, or buffered events.
function checkpoint(state, input, context) {
  const result = commitSettleJourney(state, input, context)
  if (!result.ok || result.next === state) return result
  return JSON.parse(JSON.stringify({schema: 1, revision: state.revision, state, input, context}))
}

function restore(saved, state, context) {
  const invalid = () => ({ok: false, next: state, events: [], reason: 'invalid_checkpoint',
    receipt: {field: 'checkpoint'}})
  if (!checkpointShape(saved) || saved.schema !== 1) return invalid()
  const original = commitSettleJourney(saved.state, saved.input, saved.context)
  if (!original.ok || original.next === saved.state || saved.revision !== saved.state.revision) return invalid()

  // Reread the live journal and caller's current grant. A command accepted
  // before a lost acknowledgement returns its original receipt without a
  // second event. It may be several legs behind the current stop.
  const current = commitSettleJourney(state, saved.input, context)
  if (!current.ok) return current
  if (!same(original.receipt, current.receipt) ||
      !same(saved.state.history, state.history.slice(0, saved.revision))) return invalid()
  if (current.next !== state && !same(saved.state, state)) return invalid()
  return current
}

export function resumeSettleJourney(state, input, context, candidates = undefined) {
  return commitSettleJourney(state, input, context, candidates)
}

resumeSettleJourney.checkpoint = checkpoint
resumeSettleJourney.restore = restore
Object.freeze(resumeSettleJourney)
