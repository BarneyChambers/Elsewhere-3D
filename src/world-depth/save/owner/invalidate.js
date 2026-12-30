import { repairRestoreLedger } from './repair.js'

// Each reader owns its proposals. A proposal is never evidence of publication.
// Always validate against the supplied checkpoint, including on a cache hit.
// The repair owner also reopens the cold stage before any records are shared.
const freeze = Object.freeze
const empty = freeze([])

// These records contain only scalars. Compare field order as well as values so
// sharing cannot change the portable representation of a newly checked stage.
function sameRecord(left, right) {
  if (left === right) return true
  if (!left || !right) return false
  const keys = Object.keys(left)
  const next = Object.keys(right)
  return keys.length === next.length && keys.every((key, index) =>
    key === next[index] && Object.is(left[key], right[key]))
}

function sameList(left, right) {
  return left.length === right.length && left.every((item, index) => item === right[index])
}

function rows(previous, current) {
  if (!previous) return current
  const values = current.map((row, index) => sameRecord(previous[index], row) ? previous[index] : row)
  return sameList(previous, values) ? previous : freeze(values)
}

function projection(previous, current) {
  return sameRecord(previous, current) ? previous : current
}

function slot(previous, current) {
  if (!previous || !current) return current
  const shared = projection(previous.shared, current.shared)
  const progress = projection(previous.progress, current.progress)
  const changes = rows(previous.changes, current.changes)
  const receipts = sameList(previous.receipts, current.receipts) ? previous.receipts : current.receipts
  const result = {...current, shared, progress, changes, receipts}
  return sameRecord(previous, result) ? previous : freeze(result)
}

// The world and lead delimit independent histories. A new verified base or ID
// binding retires that history's products, even if a projected total coincides.
// Within a revision the actual checked values are the dependency tokens. In
// particular, equal sequence and receipt IDs cannot conceal a changed payload.
function sameBase(old, context) {
  const {base, binding, baseDigest} = context
  return old.digest === baseDigest && old.schema === base.schema && old.seq === base.seq &&
    sameRecord(old.binding, binding) && sameRecord(old.shared, base.shared) &&
    sameRecord(old.progress, base.progress)
}

function revision(context, next, receipt) {
  const {base, binding, baseDigest} = context
  return freeze({world: base.world, lead: base.progress.lead, schema: base.schema,
    seq: base.seq, digest: baseDigest, binding: freeze({...binding}),
    shared: freeze({...base.shared}), progress: freeze({...base.progress}), next, receipt})
}

function products(next, receipt) {
  const current = next.slots[next.active]
  return {
    retained: next.slots[1 - next.active],
    migrations: next.migrations,
    shared: current.shared,
    progress: current.progress,
    changes: current.changes,
    receipts: current.receipts,
    active: current,
    receipt,
    checkpoint: next
  }
}

function report(previous, next, receipt) {
  const old = previous && products(previous.next, previous.receipt)
  const current = products(next, receipt)
  const expired = [], reused = [], created = []
  for (const key of Object.keys(current)) {
    if (!old) created.push(key)
    else if (old[key] === current[key]) reused.push(key)
    else expired.push(key)
  }
  return freeze({world: receipt.world, baseDigest: receipt.baseDigest, seq: receipt.seq,
    expired: freeze(expired), reused: freeze(reused), created: freeze(created)})
}

function reconcile(previous, cold) {
  const {next, receipt} = cold
  const old = previous.next
  // Match by role in the checkpoint, not by physical slot. An advance swaps
  // the marker and normally retains the former active record byte for byte.
  const active = slot(old.slots[old.active], next.slots[next.active])
  const retainedCold = next.slots[1 - next.active]
  const formerlyActive = old.slots[old.active]
  const retained = slot(old.slots[1 - old.active], retainedCold)
  const prior = sameRecord(formerlyActive, retainedCold) ? formerlyActive :
    retainedCold.seq === formerlyActive.seq ? slot(formerlyActive, retainedCold) : retained
  const slots = next.slots.slice()
  slots[next.active] = active
  slots[1 - next.active] = prior
  const migrations = rows(old.migrations, next.migrations)
  const checkpoint = old.active === next.active && sameList(old.slots, slots) &&
    old.migrations === migrations ? old : freeze({...next, slots: freeze(slots), migrations})
  return {...cold, next: checkpoint, receipt: projection(previous.receipt, receipt)}
}

function acquire() {
  const records = []
  let open = true
  let last = null

  function restore(state, input, context) {
    if (!open) return null
    const cold = repairRestoreLedger(state, input, context)
    // Replays must retain the caller's exact state, even when an unpublished
    // alternative for that sequence is still held by this reader. Never cache
    // caller-owned snapshots, failed validations or incomplete inactive slots.
    if (!cold.ok || cold.next === state) return cold
    const index = records.findIndex(record => record.world === input.world && record.lead === input.lead)
    const previous = records[index]
    const result = previous && sameBase(previous, context) ? reconcile(previous, cold) : cold
    const updated = revision(context, result.next, result.receipt)
    last = report(previous, result.next, result.receipt)
    if (index < 0) records.push(updated)
    else records[index] = updated
    return result
  }

  function usage() {
    return freeze({handles: open ? 1 : 0, records: records.length, last,
      revisions: records.length ? freeze(records.map(record => freeze({world: record.world,
        lead: record.lead, schema: record.schema, baseDigest: record.digest,
        baseSeq: record.seq, seq: record.receipt.seq}))) : empty})
  }

  function release() {
    open = false
    records.length = 0
    last = null
  }

  return freeze({restore, usage, release})
}

// Ordinary restores use a private lifetime. A batch can retain one immutable
// proposal per world and lead until its owner releases the reader.
export function invalidateRestoreLedger(state, input, context) {
  const reader = acquire()
  try {
    return reader.restore(state, input, context)
  } finally {
    reader.release()
  }
}

Object.defineProperty(invalidateRestoreLedger, 'acquire', {value: acquire})
