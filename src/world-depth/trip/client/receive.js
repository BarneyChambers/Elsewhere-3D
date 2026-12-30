import {settleJourney} from '../contract.js'

const header = ['schema', 'planKey', 'role', 'generation', 'id', 'data']
const record = x => x !== null && typeof x === 'object' && !Array.isArray(x) &&
  [null, Object.prototype].includes(Object.getPrototypeOf(x))

function field(x, key) {
  const d = Object.getOwnPropertyDescriptor(x, key)
  return d?.enumerable && Object.hasOwn(d, 'value') ? d.value : undefined
}

// Only descend as far as the locally computed receipt and checkpoint. Reading
// data descriptors also rejects holes, accessors, hidden keys and extra IDs.
function matches(expected, actual) {
  if (expected === null || typeof expected !== 'object') return expected === actual
  const array = Array.isArray(expected)
  if (array) {
    if (!Array.isArray(actual) || Object.getPrototypeOf(actual) !== Array.prototype ||
        actual.length !== expected.length) return false
  } else if (!record(actual)) return false
  const keys = Object.keys(expected)
  return Reflect.ownKeys(actual).length === keys.length + Number(array) &&
    keys.every(k => matches(expected[k], field(actual, k)))
}

// These choices describe a newly committed checkpoint. A return needs a
// fresh trip, clearance and hold, checked by the host on the next command.
function choices({next, receipt}) {
  const {phase, gameMs, stop, terms, outcome} = receipt
  const waiting = phase === 'reserved' ? terms.lockMs : phase === 'moving' ? terms.arrivalMs : null
  const arrived = phase === 'landed' || (phase === 'released' && !outcome)
  const route = phase === 'released' && !outcome && next.routes.find(r =>
    r.from === stop && r.to === terms.from && r.lockMs > gameMs && r.fare <= next.balance)
  return {
    phase, stop, gameMs,
    waitUntilMs: waiting > gameMs ? waiting : null,
    canCancel: phase === 'reserved' && gameMs < terms.lockMs,
    disruption: outcome ?? (arrived && stop !== terms.to ? 'alternate' : null),
    returnOffer: route ? {...route} : null
  }
}

// The saved checkpoint and authenticated request are local. Only the reply
// crosses the wire. Both real-time boarding and a calendar skip use the same
// pinned itinerary. An inspect or retry must never repaint an older choice.
export function receiveSettleJourney(state, input, context, reply) {
  const fail = (reason, path, details) => ({
    ok: false, next: state, events: [], reason, receipt: {field: path, ...details}
  })
  if (!record(reply)) return fail('invalid_reply', 'reply')
  // A new version may replace the rest of the envelope entirely.
  const schema = field(reply, 'schema')
  if (schema === undefined) return fail('invalid_reply', 'reply')
  if (schema !== 1) return fail('version_conflict', 'reply.schema', {
    recovery: 'reload_matching_world', supportedSchema: 1,
    actualSchema: Number.isSafeInteger(schema) && schema >= 0 ? schema : null
  })
  if (Reflect.ownKeys(reply).length !== header.length ||
      header.some(k => field(reply, k) === undefined)) return fail('invalid_reply', 'reply')
  const {planKey, role, generation, id, data} = reply
  if (!record(state) || planKey !== field(state, 'planKey')) return fail('world_conflict', 'reply.planKey')
  if (role !== field(state, 'role')) return fail('role_conflict', 'reply.role')
  if (generation !== field(state, 'epoch')) return fail('stale_reply', 'reply.generation')
  const command = record(context) && field(context, 'command')
  if (!record(command) || id !== field(command, 'id')) return fail('stale_reply', 'reply.id')

  const checked = settleJourney(state, input, context)
  // Refusals originate locally. Never traverse or echo an invalid checkpoint.
  if (!checked.ok) return checked
  if (!matches(checked, data)) return fail('result_mismatch', 'reply.data')
  return checked.events.length ? {...checked, view: choices(checked)} : checked
}
