import { eligiblePostLedger } from './eligible.js'

// A reopened journal contains mutable rows. Keep its historical postings
// independent of the next published journal, including each paired line.
function copyReceipt(row) {
  const lines = row.lines.map(line => Object.freeze({ ...line }))
  return Object.freeze({ ...row, lines: Object.freeze(lines) })
}

function copyAccount(account) {
  return {
    ...account,
    stock: account.stock.map(row => ({ ...row }))
  }
}

// Eligibility invokes the CASH contract with the original host context.
// Its completed proposal already includes all resource checks, the new
// revision and the balanced postings. Never apply those deltas a second time.
export function commitPostLedger(state, input, context) {
  const proposal = eligiblePostLedger(state, input, context)
  // Refusals, inspections and acknowledgements retain snapshot identity.
  if (!proposal.ok || proposal.next === state) return proposal

  const { next, receipt, events } = proposal
  const accounts = next.accounts.map(copyAccount)
  const pending = next.pending.map(row => ({ ...row }))
  const receipts = next.receipts.map(row => row === receipt ? receipt : copyReceipt(row))
  const published = { ...next, accounts, pending, receipts }

  // The host can discard this entire result before publication. The receipt
  // in a terminal result is the same sealed row as in the new journal.
  return {
    ok: true,
    next: published,
    events: events.map(event => ({ ...event })),
    reason: null,
    receipt
  }
}
