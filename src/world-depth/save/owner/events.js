import { orderRestoreLedger } from './order.js'

// One marker publication is one committed fact, even when an envelope
// includes an already accepted prefix or several new changes. The inclusive
// revision and exclusive lower bound identify the new slice in the ledger.
// Consumers publish this feed only with the corresponding checkpoint.
export function eventsRestoreLedger(state, input, context) {
  const result = orderRestoreLedger(state, input, context)
  if (!result.ok || result.next === state) return result

  const before = state.slots[state.active]
  const after = result.next.slots[result.next.active]
  const fact = Object.freeze({
    version: 1,
    type: 'save.checkpoint',
    world: after.world,
    baseDigest: after.baseDigest,
    lead: after.lead,
    cause: result.receipt.last,
    from: before.seq,
    revision: after.seq,
    appended: after.changes.length - before.changes.length
  })
  return {...result, events: Object.freeze([fact])}
}
