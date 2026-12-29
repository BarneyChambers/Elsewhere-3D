import { restoreLedger } from '../contract.js'

// Compare the complete host reply with a locally validated transition. A
// receipt alone cannot establish which slot was published or what it contains.
// Inspect own data fields only. Reject extra fields, accessors and sparse lists.
function matches(actual, expected) {
  if (expected === null || typeof expected !== 'object') return Object.is(actual,expected)
  if (actual === null || typeof actual !== 'object') return false
  if (Array.isArray(actual) !== Array.isArray(expected)) return false
  if (Object.getPrototypeOf(actual) !== Object.getPrototypeOf(expected)) return false
  const keys = Reflect.ownKeys(expected)
  if (Reflect.ownKeys(actual).length !== keys.length) return false
  for (const key of keys) {
    const field = Object.getOwnPropertyDescriptor(actual,key)
    const local = Object.getOwnPropertyDescriptor(expected,key)
    if (!field || !Object.hasOwn(field,'value') || !Object.hasOwn(local,'value') ||
        field.enumerable !== local.enumerable || !matches(field.value,local.value)) return false
  }
  return true
}

// The caller supplies its own published checkpoint and verified base/ID
// context. With no host reply this reads a local export. With a reply it
// reconciles the host against that same checkpoint before exposing a proposal.
// Only the storage owner can publish the returned marker. In particular a
// retry of an old receipt must keep the caller's newer active slot intact.
export function receiveRestoreLedger(state, input, context, reply) {
  const checked = restoreLedger(state,input,context)
  if (!checked.ok || arguments.length < 4) return checked
  if (!matches(reply,checked)) {
    return {
      ok:false,
      next:state,
      events:[],
      reason:'result_mismatch',
      receipt:Object.freeze({field:'result',recovery:'preserve_original'})
    }
  }
  // Never hand out the host's mutable objects, including inactive slot data.
  return checked
}
