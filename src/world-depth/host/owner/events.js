import {orderApplyCommand} from './order.js'

// Project only the newly appended journal row. A saved receipt can describe
// an earlier revision, so its presence alone never authorises publication.
// The host persists the complete proposal against the prior worldRevision
// before delivering this feed. A lost comparison requires a fresh decision.
export function eventsApplyCommand(state, input, context) {
  const result = orderApplyCommand(state,input,context)
  if (!result.ok || result.next === state) {
    return Object.freeze({...result,events:Object.freeze([])})
  }

  // Ordering admits at most one action. Use the journal's immutable fact,
  // including its original cause, target version and host clock. Do not
  // rebuild it from the transport command or expose earlier history.
  const row = result.next.committed[state.worldRevision]
  const events = Object.freeze([row.event])
  return Object.freeze({...result,events,receipt:row.receipt})
}
