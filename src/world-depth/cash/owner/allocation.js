import { limitsPostLedger } from './limits.js'

// The working ledger counts logical u32 account indices, not JS heap bytes.
// At most two owner handles are live. Neither handles nor callbacks enter a
// save. The accepted owner remains responsible for validation and staging.
function accountScope(accounts, input) {
  const handles = []
  const releases = []
  const measure = () => ({
    handles: handles.length,
    records: releases.length,
    bytes: handles.length * 4
  })
  function acquire(owner) {
    const index = accounts.findIndex(account => account.owner === owner)
    handles.push(index)
    releases.push(() => handles.pop())
  }
  const { source, sink } = input
  acquire(source < sink ? source : sink)
  acquire(source < sink ? sink : source)
  const peak = measure()
  return {
    handles,
    release() {
      let released = 0
      while (releases.length) {
        const drop = releases.pop()
        drop()
        released++
      }
      return Object.freeze({
        peak: Object.freeze(peak),
        after: Object.freeze(measure()),
        released
      })
    }
  }
}

// A shallow freeze alone does not protect a restored line or stock row.
// Only allocate a replacement when the record itself or a child is mutable.
// The input is portable save data. Never freeze a caller-owned object.
function durable(value) {
  if (value === null || typeof value !== 'object') return value
  const array = Array.isArray(value)
  let copy = Object.isFrozen(value) ? null : array ? value.slice() : { ...value }
  if (array) {
    for (let i = 0; i < value.length; i++) {
      const child = durable(value[i])
      if (child !== value[i]) {
        if (!copy) copy = value.slice()
        copy[i] = child
      }
    }
  } else {
    for (const key in value) {
      if (!Object.hasOwn(value, key)) continue
      const child = durable(value[key])
      if (child !== value[key]) {
        if (!copy) copy = { ...value }
        copy[key] = child
      }
    }
  }
  return copy ? Object.freeze(copy) : value
}

// The contract stages both sides even when a hold changes only the payer.
// Recover the unchanged side before taking the durable snapshot. Stock
// identity is significant here: a changed stack must never be discarded.
function publish(state, staged, handles) {
  const accounts = staged.accounts
  for (const index of handles) {
    const old = state.accounts[index]
    const row = accounts[index]
    if (old.posted === row.posted && old.available === row.available && old.stock === row.stock) {
      accounts[index] = old
    }
  }
  return durable(staged)
}

// A retry of an immutable settlement can return its original journal row.
// A JSON reopen instead needs a detached receipt. Inspection and retries
// keep next identical to the original view, as required by CASH callers.
function readReceipt(state, input, receipt, handles) {
  if (input.state === 'reserve') return receipt
  const payer = state.accounts[handles[0]].owner === input.source
    ? state.accounts[handles[0]] : state.accounts[handles[1]]
  const saved = state.receipts.find(row => row.request === input.request &&
    row.state === input.state && row.wallet === payer.id)
  if (saved && Object.isFrozen(saved) && durable(saved) === saved) return saved
  return durable(receipt)
}

export function allocationPostLedger(state, input, context) {
  const result = limitsPostLedger(state, input, context)
  if (!result.ok) return result

  // Successful validation guarantees two distinct, existing owners. Acquire
  // only after that check, and release on every exit from the working scope.
  const scope = accountScope(state.accounts, input)
  let next = state
  let receipt
  let allocation
  try {
    if (result.next === state) {
      receipt = readReceipt(state, input, result.receipt, scope.handles)
    } else {
      next = publish(state, result.next, scope.handles)
      receipt = input.state === 'reserve' ? result.receipt : next.receipts[next.receipts.length - 1]
    }
  } finally {
    allocation = scope.release()
  }
  return { ...result, next, receipt, allocation }
}
