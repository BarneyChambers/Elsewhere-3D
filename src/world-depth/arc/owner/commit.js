import {eligibleMoveChapter} from './eligible.js'

/**
 * The contract already constructs a detached snapshot, its history row and
 * the complete effect batch in one synchronous operation. Return that unit
 * intact. The host's publication marker is the replacement of the accepted
 * snapshot together with its receipt and effects. Before publication the
 * caller can discard the result and reopen its original checkpoint.
 *
 * Pass through inspection, free-roam reads and historical retries too. A
 * second eligibility scan would reject a saved command whose destination
 * has since disappeared. Never promote an inspection to a live command.
 */
export function commitMoveChapter(state,input,context) {
  return eligibleMoveChapter(state,input,context)
}

Object.defineProperty(commitMoveChapter,'graph',{
  value:eligibleMoveChapter.graph,enumerable:true
})
