import {eventsSetResidency} from './events.js'

// The format revision belongs to the stream, independently of the host's
// optimistic transaction revision and the generation of the active bundle.
// The A10 save has no format tag. Its journal already contains the complete
// 18-field command, including both counter deltas and any binding selection.
const previous = 1
const current = 2
const own = (object, key) => Object.hasOwn(object, key)
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const u32 = value => Number.isInteger(value) && value >= 0 && value <= 4294967295
const id = value => typeof value === 'string' && value.length > 0
const equalList = (a, b) => Array.isArray(a) && a.length === b.length && b.every((v, i) => a[i] === v)
const ids = list => Array.isArray(list) && list.every((v, i) => id(v) && list.indexOf(v) === i)
const visitFields = ['number', 'skippedInteractive', 'mainThreadStalls', 'retainedObjects', 'cacheBytes']

function refusal(state, reason, field) {
  return {ok: false, next: state, events: [], reason, receipt: {field}}
}

// Leave the original save, including its own build metadata, with the host.
// The current pair cannot identify the build that wrote an unknown format.
function pinned(state, field) {
  const result = refusal(state, 'unsupported_revision', field)
  result.receipt.route = 'pinned-build'
  return result
}

// Reject accessors and non-JSON save data before looking at a format tag.
// Copy without invoking a serializer on untrusted records. In particular a
// sparse array must never be repaired by turning its holes into nulls.
function snapshot(value, path) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean' || Number.isFinite(value)) {
    return {value}
  }
  if (typeof value !== 'object' || path.includes(value)) return null
  const array = Array.isArray(value)
  const base = Object.getPrototypeOf(value)
  if (array ? base !== Object.getPrototypeOf([]) : base !== null && base !== Object.getPrototypeOf({})) return null
  const keys = Reflect.ownKeys(value)
  if (array && keys.length !== value.length + 1) return null
  const copy = array ? [] : {}
  const next = [...path, value]
  for (const key of keys) {
    if (array && key === 'length') continue
    if (typeof key !== 'string') return null
    if (array && (String(Number(key)) !== key || !u32(Number(key)) || Number(key) >= value.length)) return null
    const descriptor = Object.getOwnPropertyDescriptor(value, key)
    if (!descriptor.enumerable || !own(descriptor, 'value')) return null
    const child = snapshot(descriptor.value, next)
    if (!child) return null
    Object.defineProperty(copy, key, {value: child.value, writable: true, enumerable: true, configurable: true})
  }
  return {value: copy}
}

function parse(text) {
  if (!id(text)) return undefined
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

// Order is part of command identity. Preserve the distinction between an
// omitted table, the fallback signature and a valid empty table.
function validOrder(entry) {
  if (!own(entry, 'order') || entry.order === 'null') return true
  const rows = parse(entry.order)
  if (!Array.isArray(rows) || JSON.stringify(rows) !== entry.order) return false
  const seen = Object.create(null)
  let last = null
  for (const row of rows) {
    if (!Array.isArray(row) || row.length !== 3 || !id(row[0]) || !u32(row[1]) ||
        typeof row[2] !== 'boolean' || own(seen, row[0])) return false
    if (last && (last[1] < row[1] || (last[1] === row[1] && last[0] >= row[0]))) return false
    seen[row[0]] = true
    last = row
  }
  return true
}

function sameReceipt(a, b) {
  return record(a) && ['id', 'revision', 'epoch', 'status', 'resources', 'cacheBytes', 'control']
    .every(key => own(a, key) && a[key] === b[key])
}

// Only derive redundant fields. Never infer a handle, an actor, a receipt,
// a generation, a binding or an observer from geometry or the new request.
// The contract validates the complete ownership chain on the projected copy.
function project(save, legacy, fail) {
  const s = save.stream
  const journalError = () => fail('state.stream.journal')
  if (!Array.isArray(s.journal) || !s.journal.length) return journalError()
  const seen = Object.create(null)
  let entering = true
  let number = 0
  let skippedInteractive = 0
  let mainThreadStalls = 0
  let last
  for (const entry of s.journal) {
    if (!record(entry) || !record(entry.receipt) || !id(entry.receipt.id) ||
        own(seen, entry.receipt.id) || !validOrder(entry)) return journalError()
    seen[entry.receipt.id] = true
    const row = parse(entry.payload)
    if (!Array.isArray(row) || row.length !== 18 || JSON.stringify(row) !== entry.payload ||
        !id(row[0]) || !ids(row[7]) || !ids(row[10]) || !ids(row[11]) ||
        !u32(row[12]) || !u32(row[13])) return journalError()
    const live = row[7].length + row[10].length + row[11].length > 0
    if ((row[3] === 'release') === live || (live && row[6] !== 0)) return journalError()
    if (entering) {
      number++
      skippedInteractive = 0
      mainThreadStalls = 0
    }
    skippedInteractive += row[12]
    mainThreadStalls += row[13]
    if (!u32(number) || !u32(skippedInteractive) || !u32(mainThreadStalls)) return journalError()
    entering = row[3] === 'release'
    last = row
  }
  const receipt = s.journal[s.journal.length - 1].receipt
  if (save.revision === receipt.revision && !sameReceipt(save.lastReceipt, receipt)) return fail('state.lastReceipt')
  for (const [field, index] of [['consumers', 7], ['interactions', 10], ['approaches', 11]]) {
    if (!equalList(s[field], last[index])) return fail('state.stream.' + field)
  }
  const gauges = {near: !entering, resources: receipt.resources, cacheBytes: receipt.cacheBytes, control: receipt.control}
  for (const [field, value] of Object.entries(gauges)) {
    if (legacy && !own(s, field)) s[field] = value
    if (s[field] !== value) return fail('state.stream.' + field)
  }
  const visit = {number, skippedInteractive, mainThreadStalls, retainedObjects: s.resources, cacheBytes: s.cacheBytes}
  if (legacy && !own(s, 'visit')) s.visit = {}
  if (!record(s.visit)) return fail('state.stream.visit')
  for (const field of visitFields) {
    if (legacy && !own(s.visit, field)) s.visit[field] = visit[field]
    if (s.visit[field] !== visit[field]) return fail('state.stream.visit.' + field)
  }
  s.schema = current
  return null
}

// A10's four arguments are unchanged. Successful legacy reads and committed
// retries can publish a detached format upgrade without increasing revision
// or emitting a change fact. A failed operation never publishes that copy.
export function migrateSetResidency(state, input, context, candidates) {
  const saved = snapshot(state, [])
  if (!saved || !record(saved.value)) return refusal(state, 'invalid_state', 'state')
  const copy = saved.value
  let legacy = false
  if (own(copy, 'stream')) {
    const s = copy.stream
    if (!record(s)) return pinned(state, 'state.stream')
    const schema = own(s, 'schema') ? s.schema : previous
    if (schema !== previous && schema !== current) return pinned(state, 'state.stream.schema')
    legacy = schema === previous
    const fail = field => legacy ? pinned(state, field) : refusal(state, 'invalid_state', field)
    const error = project(copy, legacy, fail)
    if (error) return error
  }
  const result = eventsSetResidency(copy, input, context, candidates)
  if (!result.ok) {
    const field = result.receipt.field
    if (legacy && (field === 'state.stream' || field.startsWith('state.stream.')) &&
        ['invalid_state', 'binding_conflict', 'invalid_binding'].includes(result.reason)) {
      return pinned(state, field)
    }
    return {...result, next: state}
  }
  if (result.next === copy) return {...result, next: legacy ? copy : state}
  // The owner creates a fresh stream for each transaction. Stamp only the
  // proposed copy, leaving its journal payload and all effect keys intact.
  const stream = {...result.next.stream, schema: current}
  return {...result, next: {...result.next, stream}}
}
