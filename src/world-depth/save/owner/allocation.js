import { limitsRestoreLedger } from './limits.js'

// Keep at most one small immutable change per open reader. The byte ledger
// measures its portable JSON representation, independently of JS heap layout.
const maximumBytes = 1024
const fields = ['schema', 'seq', 'id', 'target', 'lead', 'kind', 'subject', 'amount']

function encodedSize(change) {
  // Validated changes are flat. Reject oversized strings before encoding so
  // even a very long opaque ID cannot cause an unbounded scratch string.
  let units = 0
  for (const key of fields) {
    const value = change[key]
    if (typeof value === 'string') units += value.length
    if (units > maximumBytes) return 0
  }
  const text = JSON.stringify(change)
  let bytes = 0
  for (const character of text) {
    const point = character.codePointAt(0)
    bytes += point < 128 ? 1 : point < 2048 ? 2 : point < 65536 ? 3 : 4
    if (bytes > maximumBytes) return 0
  }
  return bytes
}

function reusableSlot(slot) {
  // Only the validated active slot is inspected here. Its nested records
  // contain scalar fields, and receipts are strings. Never freeze caller data.
  return Object.isFrozen(slot) && Object.isFrozen(slot.shared) &&
    Object.isFrozen(slot.progress) && Object.isFrozen(slot.receipts) &&
    Object.isFrozen(slot.changes) && slot.changes.every(row => Object.isFrozen(row))
}

function sameRecord(left, right) {
  if (!left || !fields.every(key => Object.is(left[key], right[key]))) return false
  // Preserve the serialized field order of the accepted snapshot too.
  const keys = Object.keys(left)
  return Object.keys(right).every((key, index) => key === keys[index])
}

function acquire() {
  let record = null
  let bytes = 0
  const releases = [() => {
    record = null
    bytes = 0
  }]

  function release() {
    while (releases.length) releases.pop()()
  }

  function usage() {
    return {handles: releases.length, records: record === null ? 0 : 1, bytes}
  }

  function restore(state, input, context) {
    // A retired reader cannot reacquire resources through a stale callback.
    if (!releases.length) return null
    const result = limitsRestoreLedger(state, input, context)
    if (!result.ok || result.next === state) return result

    // The predecessor has validated both slots and reopened the proposal.
    // Reuse only immutable values, with its detached copy as the fallback.
    const {next} = result
    const oldIndex = state.active
    const original = state.slots[oldIndex]
    const retained = reusableSlot(original) ? original : next.slots[oldIndex]
    const staged = next.slots[next.active]
    const last = staged.changes.length - 1
    const candidate = staged.changes[last]
    const hit = sameRecord(record, candidate)
    if (!hit) {
      const size = encodedSize(candidate)
      if (size) {
        record = candidate
        bytes = size
      }
    }

    // Allocate only the new durable list of references when sharing rows.
    // The scope never owns a slot, a checkpoint or an input envelope.
    const prefix = retained.changes.length
    const changes = prefix || hit ? Object.freeze(staged.changes.map((row, index) => {
      if (index < prefix) return retained.changes[index]
      return index === last && hit ? record : row
    })) : staged.changes
    const shared = Object.is(retained.shared.count, staged.shared.count) ? retained.shared : staged.shared
    const progress = Object.is(retained.progress.visits, staged.progress.visits) ? retained.progress : staged.progress
    const published = Object.freeze({...staged, changes, shared, progress})
    const slots = next.slots.slice()
    slots[oldIndex] = retained
    slots[next.active] = published
    const log = state.migrations
    const migrations = Object.isFrozen(log) && log.every(row => Object.isFrozen(row)) ? log : next.migrations
    const checkpoint = Object.freeze({slots: Object.freeze(slots), active: next.active, migrations})
    return {...result, next: checkpoint}
  }

  return Object.freeze({restore, usage, release})
}

// Ordinary calls own a single short-lived reader. A batch can explicitly
// acquire the same adapter's reader and release it in its own finally block.
export function allocationRestoreLedger(state, input, context) {
  const scope = acquire()
  try {
    return scope.restore(state, input, context)
  } finally {
    scope.release()
  }
}

Object.defineProperty(allocationRestoreLedger, 'acquire', {value: acquire})
