import {schemaSetResidency} from '../owner/schema.js'

// The host owns the request, current save and transport generation. Only
// reply crosses the asynchronous boundary. Never install peer-owned data.
const header = ['id', 'generation', 'schema', 'planKey', 'role', 'data']
const transport = ['requestId', 'generation', 'role', 'reply']
const plain = Object.getPrototypeOf({})
const list = Object.getPrototypeOf([])
const record = value => value !== null && typeof value === 'object' &&
  (Object.getPrototypeOf(value) === plain || Object.getPrototypeOf(value) === null)
const natural = value => Number.isSafeInteger(value) && value >= 0

function field(object, key) {
  const entry = Object.getOwnPropertyDescriptor(object, key)
  return entry?.enumerable && Object.hasOwn(entry, 'value') ? entry.value : undefined
}

// Walk the finite shape calculated by the owner. Read descriptors before
// values so a peer cannot introduce getters, holes or additional properties.
function matches(packet, expected) {
  const pending = [[packet, expected]]
  while (pending.length) {
    const [actual, wanted] = pending.pop()
    if (wanted === null || typeof wanted !== 'object') {
      if (actual !== wanted || !(wanted === null || typeof wanted === 'boolean' ||
          typeof wanted === 'string' || Number.isFinite(wanted))) return false
      continue
    }
    const array = Array.isArray(wanted)
    if (array) {
      if (!Array.isArray(actual) || Object.getPrototypeOf(actual) !== list ||
          actual.length !== wanted.length) return false
    } else if (!record(actual) || !record(wanted)) return false
    const keys = Object.keys(wanted)
    if ((array && keys.length !== wanted.length) ||
        Reflect.ownKeys(actual).length !== keys.length + Number(array)) return false
    for (const key of keys) {
      const value = field(actual, key)
      if (value === undefined) return false
      pending.push([value, wanted[key]])
    }
  }
  return true
}

// A committed retry belongs to its original visit. Recover the last explicit
// logical selection in that visit even if a later visit changed the binding.
// The canonical entity may be shared by several logical aliases.
function requestedRole(state, input, request) {
  const stream = state?.stream
  if (request.binding) return field(request.binding, 'role')
  if (Array.isArray(stream?.journal)) {
    const index = stream.journal.findIndex(entry => entry?.receipt?.id === request.id)
    if (index >= 0) {
      for (let i = index; i >= 0; i--) {
        const entry = stream.journal[i]
        if (i < index && entry?.receipt?.status === 'released') break
        let row
        try {
          row = JSON.parse(entry?.payload)
        } catch {
          return undefined
        }
        if (!Array.isArray(row) || row.length !== 18) return undefined
        if (row[17] !== null) return row[17]?.role
      }
      return null
    }
  }
  const epoch = record(input) ? field(input, 'epoch') : undefined
  const entering = stream?.status === 'released' && natural(epoch) && epoch > stream.epoch
  return entering ? null : stream?.binding?.role ?? null
}

// A completed old calculation can arrive after another generation acquired
// collision. Ask the owner about the trusted local command against the current
// save. A peer's events, active bundle and discard list confer no ownership.
function delayedDiscard(state, input, request, generation, incoming) {
  if (request.phase !== 'ready' || incoming >= generation || !record(input) ||
      incoming !== field(input, 'epoch')) return undefined
  const checked = schemaSetResidency(state, input, request)
  if (checked.ok) {
    // A new bind would acquire a fresh handle. A committed replay has no bind.
    const bind = checked.events.find(event => event.type === 'bind')
    return bind && bind.handle === request.handle ? [request.handle] : undefined
  }
  const discard = checked.receipt.discard
  return Array.isArray(discard) && discard.length === 1 && discard[0] === request.handle
    ? [request.handle] : undefined
}

export function receiveSetResidency(state, input, context) {
  const fail = (reason, path, actual) => ({
    ok: false, next: state, events: [], reason,
    receipt: reason === 'version_conflict'
      ? {field: path, recovery: 'reload_matching_world', supportedSchema: 1,
        actualSchema: natural(actual) ? actual : null}
      : {field: path}
  })
  if (!record(context)) return fail('invalid_reply', 'context.reply')
  const reply = field(context, 'reply')
  if (!record(reply)) return fail('invalid_reply', 'context.reply')
  // Future envelopes may add, rename or drop fields. Their version is
  // enough to offer recovery. Never inspect an unknown payload.
  const schema = field(reply, 'schema')
  if (schema === undefined) return fail('invalid_reply', 'context.reply')
  if (schema !== 1) return fail('version_conflict', 'reply.schema', schema)
  if (Reflect.ownKeys(reply).length !== header.length ||
      header.some(key => field(reply, key) === undefined)) {
    return fail('invalid_reply', 'context.reply')
  }
  const requestId = field(context, 'requestId')
  const generation = field(context, 'generation')
  const incoming = field(reply, 'generation')
  const replyId = field(reply, 'id')
  if (!natural(requestId) || !natural(replyId)) return fail('stale_reply', 'reply.id')
  if (!natural(generation) || !natural(incoming)) return fail('stale_reply', 'reply.generation')
  if (typeof state?.planKey !== 'string' || field(reply, 'planKey') !== state.planKey) {
    return fail('world_conflict', 'reply.planKey')
  }
  const request = {}
  for (const key of Reflect.ownKeys(context)) {
    if (transport.includes(key)) continue
    const value = field(context, key)
    if (typeof key !== 'string' || value === undefined) return fail('invalid_context', 'context')
    Object.defineProperty(request, key, {value, enumerable: true})
  }
  const logical = requestedRole(state, input, request)
  if (logical === undefined || field(context, 'role') !== logical || field(reply, 'role') !== logical) {
    return fail('role_conflict', 'reply.role')
  }
  if (replyId !== requestId || incoming !== generation) {
    const result = fail('stale_reply', replyId !== requestId ? 'reply.id' : 'reply.generation')
    const discard = delayedDiscard(state, input, request, generation, incoming)
    if (discard) result.receipt.discard = discard
    return result
  }

  // The owner validates the six fields, revision, generated placement,
  // counters and journal. Its refusal may identify an unowned fresh bundle.
  const checked = schemaSetResidency(state, input, request)
  if (!checked.ok) return checked
  if (!matches(field(reply, 'data'), checked)) return fail('result_mismatch', 'reply.data')

  // Preserve the owner's bind-before-dispose ordering and live collision on
  // loss. Only a complete frame with valid ground enables control. Detach
  // inspect and replay results as well as newly calculated transitions.
  return JSON.parse(JSON.stringify(checked))
}
