import {eligibleAdvanceCalendar} from './eligible.js'

/**
 * Resolve exactly once against the supplied snapshot. The contract owns
 * admission, page boundaries, revision arithmetic and receipt recovery.
 * A fresh proposal already contains a detached, frozen state and event page.
 * Use its durable row as the receipt visible at the publication boundary.
 * Inspection, refusal and replay retain the original state by identity.
 *
 * The host swaps the complete result in one transaction. When the previous
 * history is full it must also retain the evicted row with its old start.
 * Discarding an unpublished result leaves the input checkpoint untouched.
 */
export function commitAdvanceCalendar(state,input,context) {
  const proposal=eligibleAdvanceCalendar(state,input,context)
  if(!proposal.ok||proposal.next===state)return proposal
  const {next,events}=proposal
  const row=next.history[next.history.length-1]
  return Object.freeze({ok:true,next,events,reason:null,receipt:row.receipt})
}
