import { orderPostLedger } from './order.js'

// The host publishes this feed with next. A successful receipt alone is
// insufficient evidence of a transition: inspections and delayed replies
// can both describe a settlement without advancing the ledger.
export function eventsPostLedger(state, input, context) {
  const result = orderPostLedger(state, input, context)
  if (!result.ok || result.next === state) {
    return { ...result, events: Object.freeze([]) }
  }

  // Use the selected receipt, including for ranked candidates. The request
  // identifies the cause and the new ledger revision identifies the fact.
  // Keep the three-field event compatible with saved deposit settlements.
  // Neither posting lines nor stock movements constitute additional grants.
  const { request, state: phase } = result.receipt
  const fact = Object.freeze({
    type: 'ledger.' + phase,
    request,
    revision: result.next.revision
  })
  return { ...result, events: Object.freeze([fact]) }
}
