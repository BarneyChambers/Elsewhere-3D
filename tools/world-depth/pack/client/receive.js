import { validateRecipe } from '../contract.js'

const objectBase = Object.getPrototypeOf({})
const arrayBase = Object.getPrototypeOf([])

function record(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    [objectBase, null].includes(Object.getPrototypeOf(value))
}

function data(value, key) {
  const descriptor = Object.getOwnPropertyDescriptor(value, key)
  return descriptor?.enumerable && Object.hasOwn(descriptor, 'value')
}

function list(value, length) {
  return Array.isArray(value) && Object.getPrototypeOf(value) === arrayBase &&
    value.length === length && Reflect.ownKeys(value).length === length + 1
}

// Compare the entire local reconstruction, including historical receipts.
// Read only enumerable data properties. Never invoke incoming accessors.
function matches(expected, received) {
  const pending = [[expected, received]]
  while (pending.length) {
    const [local, wire] = pending.pop()
    if (local === null || typeof local !== 'object') {
      if (local !== wire) return false
      continue
    }
    if (Array.isArray(local)) {
      if (!list(wire, local.length)) return false
      for (let i = 0; i < local.length; i++) {
        if (!data(wire, i)) return false
        pending.push([local[i], wire[i]])
      }
      continue
    }
    if (!record(wire)) return false
    const keys = Object.keys(local)
    if (Reflect.ownKeys(wire).length !== keys.length) return false
    for (const key of keys) {
      if (!data(wire, key)) return false
      pending.push([local[key], wire[key]])
    }
  }
  return true
}

// The plan key binds the exact generator and UTF-16 seed to the world schema.
function world(snapshot, planKey) {
  if (!record(snapshot) || !data(snapshot, 'planKey')) return 'invalid_result'
  if (snapshot.planKey === planKey) return null
  if (typeof snapshot.planKey !== 'string') return 'invalid_result'
  let key
  try {
    key = JSON.parse(snapshot.planKey)
  } catch {
    return 'invalid_result'
  }
  if (!Array.isArray(key) || key.length !== 4 || key[2] !== 'world') return 'invalid_result'
  return key[3] === 1 ? 'wrong_world' : 'unknown_version'
}

/**
 * The first three arguments are the original local PACK request. The final
 * argument is an untrusted offline reply. Reconstruct the selected closure
 * from source bytes before exposing a manifest, preview or lifetime.
 * The caller retains ownership of publication and resource acquisition.
 */
export function receiveValidateRecipe(state, input, context, reply) {
  const expected = validateRecipe(state, input, context)
  // Preserve authoritative refusals, including the sorted missing resources.
  if (!expected.ok) return expected
  const fail = (reason, field) => ({ ok: false, next: state, events: [], reason, receipt: { field } })
  const keys = ['ok', 'next', 'events', 'reason', 'receipt']
  if (!record(reply) || Reflect.ownKeys(reply).length !== keys.length || !keys.every(key => data(reply, key)))
    return fail('invalid_result', 'result')
  if (reply.ok !== true) return fail('result_conflict', 'result.ok')
  if (reply.reason !== null) return fail('result_conflict', 'result.reason')
  const stale = world(reply.next, state.planKey)
  if (stale) return fail(stale, 'result.next.planKey')
  if (!data(reply.next, 'revision') || reply.next.revision !== state.revision)
    return fail('stale_revision', 'result.next.revision')
  if (!matches(state, reply.next)) return fail('state_conflict', 'result.next')
  if (!matches(expected.events, reply.events)) return fail('effects_conflict', 'result.events')
  const receipt = reply.receipt
  const wrongPlan = world(receipt, state.planKey)
  if (wrongPlan) return fail(wrongPlan, 'result.receipt.planKey')
  const roles = expected.receipt.roles
  if (!data(receipt, 'roles') || !list(receipt.roles, roles.length))
    return fail('binding_conflict', 'result.receipt.roles')
  for (let i = 0; i < roles.length; i++) {
    const path = 'result.receipt.roles[' + i + ']'
    if (!data(receipt.roles, i)) return fail('invalid_result', path)
    const row = receipt.roles[i]
    if (!record(row) || !data(row, 'schema')) return fail('invalid_result', path + '.schema')
    if (row.schema !== roles[i].schema) return fail('unknown_version', path + '.schema')
    const conflict = world(row, state.planKey)
    if (conflict) return fail(conflict, path + '.planKey')
    if (!matches(roles[i], row)) return fail('binding_conflict', path)
  }
  if (!matches(expected.receipt, receipt)) return fail('receipt_conflict', 'result.receipt')
  // A received transport object never becomes the caller's package or save.
  return expected
}
