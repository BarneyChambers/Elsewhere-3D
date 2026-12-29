import {intentPostLedger} from './intent.js'

// The journal follows the accepted snapshot, including on an eventless
// acknowledgement. A request in transit belongs to the interaction only.
// Never apply a receipt's lines to a balance that the owner already posted.
function journalFor(state) {
  if (!state||typeof state!=='object'||!Array.isArray(state.accounts)||
    !Array.isArray(state.pending)||!Array.isArray(state.receipts)) return null
  const {planKey,revision,accounts,pending,receipts}=state
  const journal={planKey,revision,accounts,pending,receipts,last:receipts.at(-1)??null}
  if (Object.hasOwn(state,'title')) journal.title=state.title
  return journal
}

/**
 * Read-only journal adapter for a CASH interaction. Pass the saved pending
 * command and the host packet through the same options as intentPostLedger.
 * Publish next, events and journal together. Keep the previous snapshot on
 * refusal. A historical acknowledgement may name an older receipt than last.
 * The journal borrows the snapshot's records and must be treated as read-only.
 */
export function secondaryPostLedger(state,input,context,options={}) {
  const result=intentPostLedger(state,input,context,options)
  return {...result,journal:journalFor(result.next)}
}
