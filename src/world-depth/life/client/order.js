import { progressChooseRoutine } from './progress.js'
import { bindChooseRoutine } from './bind.js'

const integer = n => Number.isSafeInteger(n) && n >= 0
const record = x => x !== null && typeof x === 'object' && !Array.isArray(x)
const copy = x => JSON.parse(JSON.stringify(x))

// A pending reply is private transport data. Check descriptors before copying it.
// A corrupt stored payload can be discarded when the envelope is intact.
// Still require an enumerable own data property before touching its value.
function data(x, path = [], envelope = false) {
  if (x === null || typeof x === 'string' || typeof x === 'boolean') return true
  if (typeof x === 'number') return Number.isSafeInteger(x)
  if (typeof x !== 'object' || path.length >= 64 || path.includes(x)) return false
  const array = Array.isArray(x)
  const prototype = Object.getPrototypeOf(x)
  if (array ? prototype !== Array.prototype : prototype !== Object.prototype && prototype !== null) return false
  const keys = Object.keys(x)
  if (Reflect.ownKeys(x).length !== keys.length + (array ? 1 : 0)) return false
  if (array && x.length !== keys.length) return false
  const parents = [...path, x]
  return keys.every((key, i) => {
    const d = Object.getOwnPropertyDescriptor(x, key)
    return (!array || key === String(i)) && d && Object.hasOwn(d, 'value') &&
      ((envelope && key === 'pending') || data(d.value, parents))
  })
}

function validCursor(cursor) {
  return record(cursor) && data(cursor, [], true) && integer(cursor.revision) && integer(cursor.generation) &&
    typeof cursor.planKey === 'string' && typeof cursor.resident === 'string' &&
    typeof cursor.requested === 'boolean' && Object.hasOwn(cursor, 'pending')
}

function same(a, b) {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every(k => Object.hasOwn(b, k) && same(a[k], b[k]))
}

function belongs(reply, cursor) {
  const context = reply?.context
  const command = context?.command
  const result = reply?.result
  if (!record(reply) || !record(context) || !record(command) || !record(result) ||
      !integer(command.revision) || !integer(command.revision + 1) ||
      typeof command.id !== 'string' || !command.id || command.kind !== 'chooseRoutine' ||
      command.world !== cursor.planKey || command.target !== cursor.resident ||
      command.payload?.resident !== cursor.resident || context.generation !== cursor.generation ||
      context.binding?.entity !== cursor.resident || context.binding?.planKey !== cursor.planKey ||
      context.clock?.planKey !== cursor.planKey || context.phase !== 'commit' ||
      result.next?.planKey !== cursor.planKey || result.next.generation !== cursor.generation ||
      !Array.isArray(result.events) || !record(result.receipt)) return false
  if (result.ok === false) return result.events.length === 0
  const r = result.receipt
  return result.ok === true && r.revision === command.revision + 1 && r.commandId === command.id &&
    r.resident === cursor.resident && r.planKey === cursor.planKey &&
    integer(result.next.revision) && result.next.revision >= r.revision &&
    (result.events.length === 0 || (result.events.length === 1 && result.next.revision === r.revision))
}

function validPending(cursor) {
  const reply = cursor.pending
  // Count the envelope level both when first queuing and on recovery.
  return reply === null || (data(reply, [cursor]) && belongs(reply, cursor) &&
    reply.result.ok && reply.result.events.length === 1 &&
    reply.context.command.revision === cursor.revision + 1)
}

// The host keeps the cursor and matching authoritative snapshot together.
// Only updates go to the reader. Install them in order, replacing the same rig
// slot even when the projected view is null. Never publish owner events here.
// Retain next on a checkpoint response even if the batch failed. Replace both
// snapshot and cursor from the host checkpoint before resuming delivery.
export function orderChooseRoutine(human, state, cursor, reply, reader, paint) {
  const refuse = (reason, field) => ({ ok: false, next: cursor, events: [], reason,
    receipt: { field }, status: 'rejected', updates: [], request: false })
  const accept = (status, next, updates = [], request = false) => ({
    ok: true, next, events: [], reason: null, status, updates, request
  })
  if (!validCursor(cursor)) return refuse('invalid_cursor', 'cursor')
  if (!record(state) || !data(state) || state.revision !== cursor.revision ||
      state.planKey !== cursor.planKey || state.generation !== cursor.generation ||
      !Array.isArray(state.history) || state.history.length !== state.revision ||
      human?.entry?.planKey !== cursor.planKey || human.entry.id !== cursor.resident ||
      human.entry.generation !== cursor.generation) return refuse('stale_revision', 'state.revision')
  if (!data(reply) || !belongs(reply, cursor)) return refuse('invalid_delta', 'reply')

  // Only transport metadata changes on rollback. The accepted revision and
  // its owner snapshot remain intact. Never reuse an unverified queued result.
  function checkpoint(reason, field) {
    const next = { ...cursor, pending: null, requested: true }
    const request = !cursor.requested
    if (reason) return { ...refuse(reason, field), next, status: 'checkpoint', request }
    return accept('checkpoint', next, [], request)
  }
  if (!validPending(cursor)) return checkpoint('invalid_cursor', 'cursor.pending')
  if (cursor.requested) return accept('checkpoint', cursor)

  // The owner numbers the whole district. A resident cannot consume a
  // neighbour's delta. Use this hint only to ask the host for a snapshot,
  // never to install history, advance revisions or modify another actor.
  function needsSnapshot(packet) {
    const prior = packet.result.next.history?.[cursor.revision]?.receipt
    return prior?.revision === cursor.revision + 1 && prior.planKey === cursor.planKey &&
      typeof prior.resident === 'string' && prior.resident !== cursor.resident
  }
  if (cursor.pending !== null && needsSnapshot(cursor.pending)) return checkpoint()
  const { command } = reply.context
  const predecessor = command.revision
  if (predecessor < cursor.revision) {
    const row = state.history[predecessor]
    if (!reply.result.ok || !same(row?.receipt, reply.result.receipt) || !same(row?.input, command.payload) ||
        reply.context.clock.gameMs !== row.receipt.gameMs || reply.context.tier !== row.receipt.tier ||
        reply.context.weather !== row.receipt.weather || command.actor !== row.receipt.actor ||
        command.payer !== row.receipt.payer) return refuse('conflicting_delta', 'reply.result.receipt')
    return accept('duplicate', cursor)
  }

  // An unchanged retry can carry a receipt for a revision we never saw.
  // Its next snapshot may already include later commands. Recover from the
  // host instead of treating that snapshot as a single contiguous delta.
  if (reply.result.ok && reply.result.events.length === 0) return checkpoint()
  if (predecessor > cursor.revision) {
    if (!reply.result.ok || reply.result.events.length !== 1) return refuse('invalid_delta', 'reply.result')
    if (predecessor === cursor.revision + 1) {
      if (needsSnapshot(reply)) return checkpoint()
      if (cursor.pending !== null) {
        if (!same(cursor.pending, reply)) return checkpoint('conflicting_delta', 'reply')
        return accept('duplicate', cursor)
      }
      // Wrapping a valid reply adds one level. Validate the exact cursor that
      // the next delivery will reopen before retaining any pending data.
      const next = { ...cursor, pending: copy(reply) }
      if (!validCursor(next) || !validPending(next)) return checkpoint('invalid_cursor', 'cursor.pending')
      return accept('queued', next)
    }
    return checkpoint()
  }

  // Validate the entire contiguous batch before exposing its first display
  // change. In particular a future result cannot supply its own predecessor.
  let snapshot = state
  const updates = []
  const batch = cursor.pending === null ? [reply] : [reply, cursor.pending]
  for (const [index, item] of batch.entries()) {
    const { context, result } = item
    const fail = index === 0 ? refuse : checkpoint
    const progress = progressChooseRoutine(human, snapshot, context, item, reader, paint)
    if (!progress.ok) {
      // A valid demotion or private sleep clears a previously visible body.
      // A bad exchange must never be interpreted as a demotion.
      if (progress.reason !== 'hidden' || !result.ok || !bindChooseRoutine(human, snapshot, result, context).ok)
        return fail(progress.reason, progress.receipt.field)
    }
    if (!result.ok || result.events.length !== 1 || result.next.revision !== snapshot.revision + 1)
      return fail('invalid_delta', 'reply.result')
    updates.push({ revision: result.next.revision, view: progress.view, cosmetic: progress.cosmetic })
    snapshot = result.next
  }
  return accept('applied', { ...cursor, revision: snapshot.revision, pending: null }, updates)
}
