import {schemaSetResidency} from '../owner/schema.js'
import {presentSetResidency} from './present.js'

// A full transport envelope always goes through the receiver. A local
// reopen has no transport fields and can only inspect an accepted save or
// recover a command already in its journal. It cannot publish a new bind.
const transport = ['reply', 'requestId', 'generation', 'role']
const plain = Object.getPrototypeOf({})
const list = Object.getPrototypeOf([])
const record = value => value !== null && typeof value === 'object' &&
  (Object.getPrototypeOf(value) === plain || Object.getPrototypeOf(value) === null)
const own = (value, key) => Object.hasOwn(value, key)

function data(object, key) {
  const descriptor = Object.getOwnPropertyDescriptor(object, key)
  return descriptor?.enumerable && own(descriptor, 'value') ? descriptor.value : undefined
}

// The owner receives host data. Keep accessors and inherited values out of
// the local recovery path as well. The untrusted reply is checked separately
// by receiveSetResidency, including its unknown-schema recovery path.
function safeData(value, parents = []) {
  if (value === null || typeof value === 'boolean' || typeof value === 'string' ||
      Number.isFinite(value)) return true
  const array = Array.isArray(value)
  if (array ? Object.getPrototypeOf(value) !== list : !record(value)) return false
  if (parents.includes(value)) return false
  const keys = Reflect.ownKeys(value)
  if (array && keys.length !== value.length + 1) return false
  parents.push(value)
  for (const key of keys) {
    if (array && key === 'length') continue
    if (typeof key !== 'string' || (array &&
        (!Number.isInteger(Number(key)) || Number(key) < 0 || Number(key) >= value.length ||
          String(Number(key)) !== key)) || !safeData(data(value, key), parents)) return false
  }
  parents.pop()
  return true
}

function validContext(context) {
  if (!record(context)) return false
  for (const key of Reflect.ownKeys(context)) {
    if (typeof key !== 'string') return false
    if (key === 'reply') continue
    if (!safeData(data(context, key))) return false
  }
  return true
}

const receiptFields = ['id', 'revision', 'epoch', 'status', 'resources', 'cacheBytes', 'control']

function sameReceipt(left, right) {
  return record(left) && record(right) &&
    Object.keys(left).length === receiptFields.length &&
    Object.keys(right).length === receiptFields.length &&
    receiptFields.every(key => own(left, key) && own(right, key) && left[key] === right[key])
}

// The owner checks bundle geometry, generations and ownership. Check the
// durable command index and visit totals before using it as an acknowledgement.
// Other owners can advance the enclosing revision between stream commands.
function historyError(state) {
  const stream = state.stream
  if (!stream || !Array.isArray(stream.journal) || !stream.journal.length) return null
  const journal = stream.journal
  const ids = Object.create(null)
  let visit = 0
  let skipped = 0
  let stalls = 0
  let entering = true
  let row
  for (const entry of journal) {
    if (!record(entry) || !record(entry.receipt) || typeof entry.payload !== 'string')
      return 'state.stream.journal'
    const receipt = entry.receipt
    if (typeof receipt.id !== 'string' || !receipt.id || own(ids, receipt.id) ||
        !sameReceipt(receipt, receipt)) return 'state.stream.journal'
    ids[receipt.id] = true
    try {
      row = JSON.parse(entry.payload)
    } catch {
      return 'state.stream.journal'
    }
    if (!Array.isArray(row) || row.length !== 18 || typeof row[0] !== 'string' || !row[0] ||
        !Array.isArray(row[7]) || !Array.isArray(row[10]) || !Array.isArray(row[11]))
      return 'state.stream.journal'
    for (const index of [7, 10, 11]) {
      const values = row[index]
      if (values.some((value, i) => typeof value !== 'string' || !value || values.indexOf(value) !== i))
        return 'state.stream.journal'
    }
    const occupied = row[7].length + row[10].length + row[11].length > 0
    if (occupied === (row[3] === 'release') || (occupied && row[6] !== 0))
      return 'state.stream.journal'
    if (entering) {
      visit++
      skipped = 0
      stalls = 0
    }
    if (![row[12], row[13]].every(n => Number.isInteger(n) && n >= 0 && n <= 4294967295))
      return 'state.stream.journal'
    skipped += row[12]
    stalls += row[13]
    if (skipped > 4294967295 || stalls > 4294967295) return 'state.stream.journal'
    entering = row[3] === 'release'
  }
  const tail = journal[journal.length - 1].receipt
  if (tail.revision === state.revision && !sameReceipt(state.lastReceipt, tail))
    return 'state.lastReceipt'
  if (stream.visit?.number !== visit || stream.visit.skippedInteractive !== skipped ||
      stream.visit.mainThreadStalls !== stalls) return 'state.stream.visit'
  for (const [name, index] of [['consumers', 7], ['interactions', 10], ['approaches', 11]]) {
    if (JSON.stringify(stream[name]) !== JSON.stringify(row[index])) return 'state.stream.' + name
  }
  return null
}

// A historical command may refer to an earlier logical alias. Recover its
// receipt through the owner, then inspect the current binding independently.
// No previously received reply, saved display object or old event is reused.
function reopen(state, input, context, fail) {
  const checked = schemaSetResidency(state, input, context)
  if (!checked.ok) return checked
  if (checked.next !== state || checked.events.length) return fail('missing_reply', 'context.reply')
  const inspect = {
    pair: context.pair,
    seed: context.seed,
    id: context.id,
    payer: context.payer,
    target: context.target,
    expectedRevision: state.revision,
    phase: 'inspect'
  }
  const role = state.stream?.binding?.role ?? null
  const result = schemaSetResidency(state, input, inspect)
  if (!result.ok) return result
  const generation = state.stream?.epoch ?? input.epoch
  const current = presentSetResidency(state, input, {
    ...inspect,
    requestId: state.revision,
    generation,
    role,
    reply: {id: state.revision, generation, schema: 1, planKey: state.planKey, role, data: result}
  })
  if (!current.ok) return current
  return {...current, receipt: {...checked.receipt}}
}

// The durable presentation describes the owner's last observations. The
// fresh consumer has no complete frame yet on inspection or acknowledgement.
// Only a newly committed ready/present can supply fresh frame and ground.
// The consumer installs the described bundle, never replays acquisition or
// disposal from the journal, and uses sync.control for its input gate.
function reconcile(result, context, previousRevision) {
  const p = result.presentation
  const stream = result.next.stream
  const journal = stream?.journal
  const last = journal?.[journal.length - 1]?.receipt
  const committed = result.next.revision !== previousRevision
  const observed = committed && (context.phase === 'ready' || context.phase === 'present')
  const frame = observed && p.frame
  const ground = observed && p.ground
  const pending = p.status === 'pending'
    ? {epoch: p.epoch, bounds: p.bounds.slice(), lod: p.lod, bytes: p.bytes}
    : null
  const disposition = committed ? 'committed' : context.phase === 'inspect' ? 'reopened' : 'acknowledged'
  return {
    ...result,
    sync: {
      disposition,
      lastReceipt: last ? {...last} : null,
      pending,
      view: p.view,
      collision: p.collision,
      frame,
      ground,
      control: Boolean(frame && ground && p.control && p.view !== null && p.collision !== null)
    }
  }
}

export function syncSetResidency(state, input, context) {
  const fail = (reason, field) => ({ok: false, next: state, events: [], reason, receipt: {field}})
  if (!validContext(context)) return fail('invalid_context', 'context')
  if (!record(state) || !safeData(state)) return fail('invalid_state', 'state')
  const error = historyError(state)
  if (error) return fail('invalid_state', error)
  const result = transport.some(key => own(context, key))
    ? presentSetResidency(state, input, context)
    : reopen(state, input, context, fail)
  if (!result.ok) return result
  return reconcile(result, context, state.revision)
}
