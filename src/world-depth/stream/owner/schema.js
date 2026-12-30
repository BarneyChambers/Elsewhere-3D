import {setResidency} from '../contract.js'

// The exchange carries ground metres [west, north, east, south]. Sector
// coordinates are signed indices. Rank zero is near. The contract decides
// which ranks are legal for the current observers and generation.
const integer = (value, low, high) => Number.isInteger(value) && value >= low && value <= high
const i32 = value => integer(value, -2147483648, 2147483647)
const u32 = value => integer(value, 0, 4294967295)
const rank = value => integer(value, 0, 255)
const id = value => typeof value === 'string' && value.length > 0
const fields = [
  {name: 'sector', reason: 'invalid_sector', valid: i32, length: 2},
  {name: 'bounds', reason: 'invalid_bounds', valid: Number.isFinite, length: 4},
  {name: 'lod', reason: 'invalid_lod', valid: rank},
  {name: 'consumers', reason: 'invalid_id', valid: id, length: null},
  {name: 'epoch', reason: 'invalid_epoch', valid: u32},
  {name: 'bytes', reason: 'invalid_bytes', valid: u32}
]

const data = entry => entry?.enumerable && Object.hasOwn(entry, 'value')
const recordBase = Object.getPrototypeOf({})
const listBase = Object.getPrototypeOf([])

// A successful transition can retain the previous collision bundle and
// earlier command receipts. Detach those records before exposing a new save.
// Inspect and committed retries keep the original accepted state intact.
function detachHistory(result) {
  const stream = result.next.stream
  if (stream.active) {
    stream.active = {...stream.active, bounds: stream.active.bounds.slice()}
  }
  stream.journal = stream.journal.map(entry => ({...entry, receipt: {...entry.receipt}}))
  return result
}

export function schemaSetResidency(state, input, context) {
  const fail = (reason, field) => ({ok: false, next: state, events: [], reason, receipt: {field}})
  if (!input || typeof input !== 'object' || Array.isArray(input)) return fail('invalid_input', 'input')
  const base = Object.getPrototypeOf(input)
  if (base !== recordBase && base !== null) return fail('invalid_input', 'input')

  // Read descriptors once so an accessor cannot supply a different value
  // between validation and the host's command identity calculation.
  const entries = Object.getOwnPropertyDescriptors(input)
  for (const key of Reflect.ownKeys(entries)) {
    if (!fields.some(field => field.name === key)) {
      return fail('unknown_field', typeof key === 'string' ? 'input.' + key : 'input')
    }
  }
  for (const {name} of fields) {
    if (!Object.hasOwn(entries, name)) return fail('missing_field', 'input.' + name)
  }

  const request = {}
  for (const {name, reason, valid, length} of fields) {
    const path = 'input.' + name
    const entry = entries[name]
    const malformed = name === 'consumers' ? 'invalid_consumers' : reason
    if (!data(entry)) return fail(malformed, path)
    const value = entry.value
    if (length === undefined) {
      if (!valid(value)) return fail(reason, path)
      request[name] = value
      continue
    }
    if (!Array.isArray(value) || Object.getPrototypeOf(value) !== listBase ||
        (length !== null && value.length !== length)) return fail(malformed, path)
    const list = []
    const seen = name === 'consumers' ? Object.create(null) : null
    for (let index = 0; index < value.length; index++) {
      const member = Object.getOwnPropertyDescriptor(value, index)
      const field = path + '[' + index + ']'
      if (!data(member) || !valid(member.value)) return fail(reason, field)
      if (seen) {
        if (Object.hasOwn(seen, member.value)) return fail('duplicate_consumer', field)
        seen[member.value] = true
      }
      list.push(member.value)
    }
    if (Reflect.ownKeys(value).length !== list.length + 1) return fail(malformed, path)
    if (name === 'bounds' && (list[0] > list[2] || list[1] > list[3])) return fail(reason, path)
    request[name] = list
  }

  // setResidency validates the remaining envelope, including measured u32
  // skippedInteractive and mainThreadStalls deltas. Its visit owns both
  // totals and the live retainedObjects and cacheBytes gauges. Forward the
  // exact receipt, including sender-owned handles on a stale ready reply.
  const result = setResidency(state, request, context)
  if (!result.ok || result.next === state) return result
  return detachHistory(result)
}
