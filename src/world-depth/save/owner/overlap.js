import { resumeRestoreLedger } from './resume.js'

// A proposal is the original envelope plus the checkpoint it was calculated
// against. The host supplies the live state again under its publication lock.
// No proposed slot, cached permission or previously computed result is installed.
function refuse(state, reason, field) {
  return {
    ok: false,
    next: state,
    events: [],
    reason,
    receipt: Object.freeze({field, recovery: 'preserve_original'})
  }
}

function inspect(state, input, context, policy) {
  // Use the envelope's identity and the checkpoint's own marker. Read only
  // data properties until the contract has validated the entire checkpoint.
  const active = data(state, 'active')
  const slots = data(state, 'slots')
  const slot = active === 0 || active === 1 ? data(slots, active) : undefined
  const seq = data(slot, 'seq')
  return resumeRestoreLedger(state, {
    world: input.world,
    schema: input.schema,
    seq: seq ?? context.base.seq,
    baseDigest: input.baseDigest,
    receipts: [],
    changes: [],
    lead: input.lead
  }, context, policy)
}

function data(value, key) {
  if (value === null || typeof value !== 'object') return undefined
  const property = Object.getOwnPropertyDescriptor(value, key)
  return property?.enumerable && Object.hasOwn(property, 'value') ? property.value : undefined
}

function sameLog(a, b) {
  return a.length === b.length && a.every((row, index) => {
    const other = b[index]
    return row.copy === other.copy && row.from === other.from && row.to === other.to &&
      row.sourceDigest === other.sourceDigest && row.targetDigest === other.targetDigest
  })
}

function history(slot) {
  return {
    world: slot.world,
    schema: slot.schema,
    seq: slot.seq,
    baseDigest: slot.baseDigest,
    receipts: slot.receipts,
    changes: slot.changes,
    lead: slot.lead
  }
}

// The first five arguments retain the resume owner's ordinary and staged
// routes. For a concurrent publication pass the original checkpoint as the
// sixth argument. Both writers can stage independently against that checkpoint.
// Only the current marker determines which ledger can receive a new change.
export function overlapRestoreLedger(state, input, context, policy = undefined,
  phase = 'publish', original = undefined) {
  if (original === undefined) return resumeRestoreLedger(state, input, context, policy, phase)

  // Validate the entire original request before looking at its fields. Keep
  // refusals attached to the live state even when the proposal was malformed.
  // Capacity is a live constraint. A committed retry needs no additional space.
  const live = resumeRestoreLedger(state, input, context, policy, phase)
  if (!live.ok && live.reason !== 'sequence_gap' && live.reason !== 'id_conflict') return live

  // A gap or ID conflict can arise on a divergent branch. First prove the
  // proposal was possible at the claimed revision, then compare the branches.
  // The contract has checked context and the envelope on all remaining paths.
  const checking = {...context, available: 4294967295}
  const proposed = resumeRestoreLedger(original, input, checking, undefined, 'publish')
  if (!proposed.ok) return {...proposed, next: state}

  const current = inspect(state, input, context, policy)
  if (!current.ok) return current
  const source = original.slots[original.active]
  const published = state.slots[state.active]
  if (!sameLog(original.migrations, state.migrations)) {
    return refuse(state, 'migration_conflict', 'state.migrations')
  }
  if (source.changes.length > published.changes.length) {
    return refuse(state, 'checkpoint_behind', 'state.active')
  }

  // Reuse the contract's exact per-change comparison, including opaque IDs,
  // actor, target, payload and canonical u64 sequence. An empty base is a
  // prefix of every valid ledger with this verified base and migration log.
  if (source.changes.length) {
    const prefix = resumeRestoreLedger(state, history(source), context, policy)
    if (!prefix.ok || prefix.next !== state) {
      return refuse(state, 'checkpoint_fork', 'state.slots.' + state.active)
    }
  }

  // The live calculation is authoritative. A competing ID at an occupied
  // sequence keeps the contract's id_conflict receipt. A disjoint writer
  // rereads the winner and submits a fresh envelope at the next sequence.
  // Never renumber an old intent implicitly. Matching historical slices keep
  // their original receipts even after both physical slots have rotated.
  return live
}
