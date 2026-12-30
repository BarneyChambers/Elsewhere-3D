import { validateRecipe } from '../contract.js'

function record(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    [Object.prototype, null].includes(Object.getPrototypeOf(value))
}

function data(value, key) {
  const descriptor = Object.getOwnPropertyDescriptor(value, key)
  return descriptor?.enumerable && Object.hasOwn(descriptor, 'value')
}

function list(value, length) {
  return Array.isArray(value) && Object.getPrototypeOf(value) === Array.prototype &&
    value.length === length && Reflect.ownKeys(value).length === length + 1
}

// Walk the known result. Incoming getters, hidden keys, sparse lists and
// extra properties cannot supply values, even on a seemingly correct hash.
function matches(expected, received) {
  if (expected === null || typeof expected !== 'object') return expected === received
  if (Array.isArray(expected)) {
    return list(received, expected.length) &&
      expected.every((item, index) => data(received, index) && matches(item, received[index]))
  }
  if (!record(received)) return false
  const keys = Object.keys(expected)
  return Reflect.ownKeys(received).length === keys.length &&
    keys.every(key => data(received, key) && matches(expected[key], received[key]))
}

// The world schema is encoded in the plan key. Role receipts also carry
// an explicit schema. Neither package state nor a local-only anchor needs
// a new version field to use this reader.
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
 * The first three arguments are a trusted, unpublished PACK.K01 request.
 * The final argument is the untrusted offline reply. Return only the local
 * reconstruction. No resource, receipt or replacement package is installed.
 */
export function receiveValidateRecipe(state, input, context, reply) {
  const expected = validateRecipe(state, input, context)
  // A local refusal is already authoritative, including its missing-resource
  // list. There is no accepted result for an incoming packet to override.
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
  return expected
}
