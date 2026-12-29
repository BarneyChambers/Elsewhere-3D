import {limitsApplyCommand} from './limits.js'

// One host invocation can compare a flat row or a list of flat rows. Keep
// the two cursor frames separate from the checkpoint and from each other.
// Bytes are logical reference slots (eight bytes per handle), not heap size.
const slotBytes = 8
const frame = () => ({before:null,after:null})

function createScope() {
  const frames = [frame(),frame()]
  let depth = 0
  let peak = 0
  let shared = 0

  function ledger() {
    let handles = 0
    for (const cursor of frames) {
      if (cursor.before !== null) handles++
      if (cursor.after !== null) handles++
    }
    return Object.freeze({handles,records:depth,bytes:handles * slotBytes,
      reservedBytes:frames.length * 2 * slotBytes})
  }

  function lastUsage() {
    return Object.freeze({peakRecords:peak,peakHandles:peak * 2,
      peakBytes:peak * 2 * slotBytes,shared})
  }

  function acquire(before,after) {
    const cursor = frames[depth++]
    cursor.before = before
    cursor.after = after
    if (depth > peak) peak = depth
    return cursor
  }

  function release() {
    const cursor = frames[--depth]
    cursor.before = null
    cursor.after = null
  }

  // Called only on contract-validated scalar records. Compare with the
  // actual serialised proposal, including its treatment of negative zero.
  function sameRow(before,after) {
    if (!Object.isFrozen(before)) return false
    const cursor = acquire(before,after)
    try {
      for (const key in cursor.after) {
        if (Object.hasOwn(cursor.after,key) && !Object.is(cursor.before[key],cursor.after[key])) return false
      }
      return true
    } finally {
      release()
    }
  }

  // A frozen array can still contain mutable pack records. Never borrow
  // such an array, even when the changed pack belongs to another player.
  function samePacks(before,after) {
    if (!Object.isFrozen(before) || before.length !== after.length) return false
    const cursor = acquire(before,after)
    try {
      for (let i = 0; i < cursor.after.length; i++) {
        if (!sameRow(cursor.before[i],cursor.after[i])) return false
      }
      return true
    } finally {
      release()
    }
  }

  function apply(state,input,context) {
    peak = 0
    shared = 0
    const result = limitsApplyCommand(state,input,context)
    if (!result.ok) return result

    // A replay is admitted again against the current seat and grant. Only
    // reuse a saved receipt after the owner has checked its complete body.
    // A mutable JSON restore keeps the detached receipt supplied by limits.
    if (result.next === state) {
      if (result.receipt.kind !== 'pack.take') return result
      for (const row of state.committed) {
        if (row.receipt.id !== result.receipt.id) continue
        if (!sameRow(row.receipt,result.receipt)) return result
        shared++
        return Object.freeze({...result,receipt:row.receipt})
      }
      return result
    }

    // Reuse only the untouched side of the pack store. The owner already
    // built a durable registry and grant set. Do not copy that history into
    // another working collection or retain it in a host-wide cache.
    const next = result.next
    const primary = result.receipt.target === state.target.id
    const key = primary ? 'otherTargets' : 'target'
    const reusable = primary
      ? samePacks(state.otherTargets,next.otherTargets)
      : sameRow(state.target,next.target)
    if (!reusable) return result
    shared++
    const checkpoint = Object.freeze({...next,[key]:state[key]})
    return Object.freeze({...result,next:checkpoint})
  }

  return Object.freeze({apply,ledger,lastUsage})
}

// Ordinary calls need no lifecycle management. A host processing a stream
// can instead retain one private scope and call its synchronous apply method.
// Only next goes to storage. No cursor or callback enters the result.
export function allocationApplyCommand(state,input,context) {
  return createScope().apply(state,input,context)
}

allocationApplyCommand.createScope = createScope
Object.freeze(allocationApplyCommand)
