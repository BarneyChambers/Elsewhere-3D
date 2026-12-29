import { commitPostLedger } from './commit.js'

// The portable checkpoint is the CASH state itself. Its revision is the
// last published version. Pending rows carry the original quote, owners,
// request, reason, role, slot and reservation revision. The host supplies
// the current world projection, access and price again on every attempt.
// Never persist an inspection result or use it as authority to settle.
function checkpointHold(row) {
  return Object.freeze({ ...row })
}

// Available credit is a projection of posted funds and outstanding holds.
// The contract verifies the incoming projection before we rebuild it. A
// damaged save must not silently gain funds through recalculation.
function rebuildAccounts(accounts, pending) {
  const reserved = new Map()
  for (const row of pending) {
    reserved.set(row.wallet, (reserved.get(row.wallet) ?? 0) + row.amount)
  }
  return accounts.map(account => ({
    ...account,
    available: account.posted - (reserved.get(account.id) ?? 0)
  }))
}

// Reopen only the last accepted state. A proposal lost before publication
// has no effect. After publication the original phase and revision recover
// the sealed acknowledgement, even after later restocks or compensation.
export function resumePostLedger(state, input, context) {
  const result = commitPostLedger(state, input, context)
  if (!result.ok || result.next === state) return result

  // The commit owner has checked all holds in stable owner order, detached
  // stock and journal rows, and staged the complete balanced transition.
  // Rebuild projections from those rows without reapplying a posting or
  // carrying a separate, potentially stale copy of the command journal.
  const pending = result.next.pending.map(checkpointHold)
  const accounts = rebuildAccounts(result.next.accounts, pending)
  const next = { ...result.next, accounts, pending }
  return { ...result, next }
}
