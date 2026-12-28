import {describeAction} from '../contract.js'

// Input schema v1. A record contains exact own JSON fields, with no coercion.
// The shared contract owns focus ordering, remapping, mode, timing and replay.
const id = value => typeof value === 'string' && value.length > 0 &&
  value.trim() === value && !/[\r\n]/.test(value)
const count = value => Number.isInteger(value) && value >= -2147483648 && value <= 2147483647
const code = value => value === null || ['busy', 'unavailable', 'locked', 'insufficient'].includes(value)

function shortcuts(value) {
  if (!Array.isArray(value) || !value.length || Object.getPrototypeOf(value) !== Array.prototype ||
      Reflect.ownKeys(value).length !== value.length + 1) return false
  const seen = new Set()
  for (let i = 0; i < value.length; i++) {
    const entry = Object.getOwnPropertyDescriptor(value, i)
    if (!entry?.enumerable || !Object.hasOwn(entry, 'value') || !id(entry.value) || seen.has(entry.value))
      return false
    seen.add(entry.value)
  }
  return true
}

const fields = [
  ['key', id, 'invalid_id'],               // requested action ID
  ['actor', id, 'invalid_id'],             // eligible target ID
  ['hint', id, 'invalid_id'],              // localisable text key
  ['bindings', shortcuts, 'invalid_binding'], // ordered, distinct physical IDs
  ['cost', count, 'invalid_cost'],         // signed i32 activity units, including zero
  ['blocked', code, 'invalid_code'],       // absent, null or a declared refusal code
  ['cue', id, 'invalid_id'],               // shared icon and sound ID
  ['cancel', id, 'invalid_id']             // physical shortcut for leaving the prompt
]

export function schemaDescribeAction(state, input, context) {
  const refuse = (reason, field) => ({
    ok: false, next: state, events: [], reason, receipt: Object.freeze({field})
  })
  if (!input || typeof input !== 'object' || ![Object.prototype, null].includes(Object.getPrototypeOf(input)))
    return refuse('invalid_input', 'input')
  const entries = Object.getOwnPropertyDescriptors(input)
  for (const key of Reflect.ownKeys(entries)) {
    if (!fields.some(([name]) => name === key))
      return refuse('unknown_field', typeof key === 'string' ? 'input.' + key : 'input')
  }
  for (const [name] of fields) {
    if (name !== 'blocked' && !Object.hasOwn(entries, name))
      return refuse('missing_field', 'input.' + name)
  }
  const decoded = Object.create(null)
  for (const [name, valid, reason] of fields) {
    if (!Object.hasOwn(entries, name)) continue
    const field = entries[name]
    if (!field.enumerable || !Object.hasOwn(field, 'value') || !valid(field.value))
      return refuse(reason, 'input.' + name)
    decoded[name] = name === 'bindings' ? field.value.slice() : field.value
  }
  // A single physical shortcut cannot both trigger and dismiss this prompt.
  // Check every alternative before a replay or a denial can affect focus.
  if (decoded.bindings.includes(decoded.cancel)) return refuse('binding_conflict', 'input.cancel')
  return describeAction(state, decoded, context)
}
