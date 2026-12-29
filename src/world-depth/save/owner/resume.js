import { commitRestoreLedger } from './commit.js'

// A pending record is a portable calculation request. Its context records
// the original inputs for reconciliation. The host must supply the verified
// base, current binding, capacity and permissions again on every reopening.
// Neither a cached result nor a permission is recovered from the record.
function immutable(value) {
  if (value !== null && typeof value === 'object') {
    for (const child of Object.values(value)) immutable(child)
    Object.freeze(value)
  }
  return value
}

function snapshot(value) {
  return immutable(JSON.parse(JSON.stringify(value)))
}

function inspectInput(slot) {
  return {
    world: slot.world,
    schema: slot.schema,
    seq: slot.seq,
    baseDigest: slot.baseDigest,
    receipts: [],
    changes: [],
    lead: slot.lead
  }
}

function refuse(state, field) {
  return {
    ok: false,
    next: state,
    events: [],
    reason: 'invalid_stage',
    receipt: Object.freeze({field, recovery: 'preserve_original'})
  }
}

// The ordinary call returns the commit owner's exact receipt, including
// historical receipts. An explicit stage call exposes the inactive write
// with the old marker. Persist its pending record separately from the slots.
// To finish, reopen next and pass pending.input with fresh host context to
// the ordinary call. Discard pending only after the marker is durable.
export function resumeRestoreLedger(state, input, context, policy = undefined, phase = 'publish') {
  if (phase !== 'stage' && phase !== 'publish') return refuse(state, 'phase')

  // Validation precedes serialization. In particular, do not copy a malformed
  // envelope, an untrusted inactive slot or an accessor into a new checkpoint.
  const calculated = commitRestoreLedger(state, input, context, policy)
  if (!calculated.ok || calculated.next === state) return calculated

  const marker = state.active
  const destination = 1 - marker
  const checkpoint = snapshot({
    active: marker,
    slots: calculated.next.slots,
    migrations: calculated.next.migrations
  })
  const committed = commitRestoreLedger(checkpoint, inspectInput(checkpoint.slots[marker]),
    context, {permitted: true, mode: 'inspect'})
  if (!committed.ok || committed.next !== checkpoint) return refuse(state, 'state.active')

  // Copy only the checked schema fields. A pending calculation carries the
  // last published receipt even when its input overlaps older transactions.
  const pending = snapshot({version: 1, committed: committed.receipt, input, context})
  if (phase === 'stage') {
    return {
      ok: true,
      next: checkpoint,
      events: [],
      reason: null,
      receipt: committed.receipt,
      pending
    }
  }

  // Rebuild projections and receipt membership from the checked base and
  // published history. The inactive slot must agree with this exact replay.
  // Keep the live policy and context outside the portable checkpoint.
  const replay = commitRestoreLedger(checkpoint, pending.input, context, policy)
  if (!replay.ok || replay.next.active !== destination ||
      JSON.stringify(replay.receipt) !== JSON.stringify(calculated.receipt) ||
      JSON.stringify(replay.next) !== JSON.stringify(calculated.next)) {
    return refuse(state, 'state.slots.' + destination)
  }
  return replay
}
