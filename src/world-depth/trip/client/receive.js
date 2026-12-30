import {settleJourney} from '../contract.js'

const header = ['schema', 'planKey', 'role', 'generation', 'id', 'data']
const record = value => value !== null && typeof value === 'object' &&
  !Array.isArray(value) && [null, Object.getPrototypeOf({})].includes(Object.getPrototypeOf(value))

function field(value, key) {
  const descriptor = Object.getOwnPropertyDescriptor(value, key)
  return descriptor?.enumerable && Object.hasOwn(descriptor, 'value') ? descriptor.value : undefined
}

// Only the locally reconstructed result drives descent. No reply property
// is invoked, converted to JSON or used as a source of presentation data.
function matches(expected, actual) {
  if (expected === null || typeof expected !== 'object') return expected === actual
  const array = Array.isArray(expected)
  if (array) {
    if (!Array.isArray(actual) || Object.getPrototypeOf(actual) !== Object.getPrototypeOf([]) ||
        actual.length !== expected.length) return false
  } else if (!record(actual)) return false
  const keys = Object.keys(expected)
  if (Reflect.ownKeys(actual).length !== keys.length + Number(array)) return false
  return keys.every(key => matches(expected[key], field(actual, key)))
}

// Both time paths use the accepted leg's absolute deadlines. At lock the
// host has already settled the fare. Only a new reservation can return.
function choices({next, receipt}) {
  const {phase, gameMs, stop, terms, outcome} = receipt
  const waiting = phase === 'reserved' ? terms.lockMs : phase === 'moving' ? terms.arrivalMs : null
  const arrived = phase === 'landed' || (phase === 'released' && !outcome)
  const route = phase === 'released' && !outcome && next.routes.find(candidate =>
    candidate.from === stop && candidate.to === terms.from &&
    candidate.lockMs > gameMs && candidate.fare <= next.balance)
  return {
    phase, stop, gameMs,
    waitUntilMs: waiting > gameMs ? waiting : null,
    canCancel: phase === 'reserved' && gameMs < terms.lockMs,
    disruption: outcome ?? (arrived && stop !== terms.to ? 'alternate' : null),
    returnOffer: route ? {...route} : null
  }
}

// State and the authenticated command are local. A supported envelope must
// agree with both before its body can be compared with the host operation.
export function receiveSettleJourney(state, input, context, reply) {
  const fail = (reason, path, details) => ({
    ok: false, next: state, events: [], reason, receipt: {field: path, ...details}
  })
  if (!record(reply)) return fail('invalid_reply', 'reply')
  const schema = field(reply, 'schema')
  if (schema === undefined) return fail('invalid_reply', 'reply')
  // Future versions may replace every other field, including the body.
  if (schema !== 1) return fail('version_conflict', 'reply.schema', {
    recovery: 'reload_matching_world', supportedSchema: 1,
    actualSchema: Number.isSafeInteger(schema) && schema >= 0 ? schema : null
  })
  if (Reflect.ownKeys(reply).length !== header.length) return fail('invalid_reply', 'reply')
  const values = header.map(key => field(reply, key))
  if (values.includes(undefined)) return fail('invalid_reply', 'reply')
  const [, planKey, role, generation, id, data] = values
  if (!record(state) || planKey !== field(state, 'planKey')) return fail('world_conflict', 'reply.planKey')
  if (role !== field(state, 'role')) return fail('role_conflict', 'reply.role')
  if (generation !== field(state, 'epoch')) return fail('stale_reply', 'reply.generation')
  const command = record(context) && field(context, 'command')
  if (!record(command) || id !== field(command, 'id')) return fail('stale_reply', 'reply.id')

  const checked = settleJourney(state, input, context)
  // Preserve the owner's refusal and last receipt, including invalid saves.
  if (!checked.ok) return checked
  if (!matches(checked, data)) return fail('result_mismatch', 'reply.data')
  // An inspection or journal replay has no new checkpoint to present.
  if (!checked.events.length) return checked
  return {...checked, view: choices(checked)}
}
