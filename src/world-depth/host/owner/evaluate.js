import {schemaApplyCommand} from './schema.js'

// Copy the bounded command-store tree without invoking accessors or making
// malformed records look valid through JSON coercion. The deepest records
// are committed event details and subject lists. Leave rejected shapes to
// the contract so its diagnostic order and original state are preserved.
const unsupported = Symbol('unsupported snapshot')

function frozenPrior(value,depth = 0) {
  if (value === null || typeof value !== 'object') return value
  if (depth > 5) return unsupported
  const array = Array.isArray(value)
  if (!array && Object.getPrototypeOf(value) !== Object.getPrototypeOf({})) return unsupported
  const keys = Reflect.ownKeys(value)
  if (array && keys.length !== value.length + 1) return unsupported
  const entries = []
  const items = []
  for (const key of keys) {
    if (array && key === 'length') continue
    if (typeof key !== 'string' || (array && key !== String(items.length))) return unsupported
    const field = Object.getOwnPropertyDescriptor(value,key)
    if (!field?.enumerable || !Object.hasOwn(field,'value')) return unsupported
    const child = frozenPrior(field.value,depth + 1)
    if (child === unsupported) return unsupported
    if (array) items.push(child)
    else entries.push([key,child])
  }
  return Object.freeze(array ? items : Object.fromEntries(entries))
}

// The contract stages the stock, capacity, receipt and event in one snapshot.
// Only the host may persist it against the original worldRevision and then
// publish events. Inspection, refusal and replay retain the caller's state.
export function evaluateApplyCommand(state, input, context) {
  const prior = frozenPrior(state)
  const base = prior === unsupported ? state : prior
  const proposal = schemaApplyCommand(base,input,context)
  const next = proposal.next === base ? state : proposal.next
  return Object.freeze({...proposal,next,events:Object.freeze(proposal.events)})
}
