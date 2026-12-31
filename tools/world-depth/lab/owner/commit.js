import {eligibleCaptureRun} from './eligible.js'
import {schemaCaptureRun} from './schema.js'

// Return one publication unit. The host persists next and its event together.
// Until that swap, the original state is the complete recovery point.
function publication(result) {
  const events=Object.freeze(result.events)
  return Object.freeze({...result,events})
}

export function commitCaptureRun(state,input,context) {
  // Inspect the live host history, including on reconnect. No caller-supplied
  // proposal or receipt can bypass validation. Only read context after the
  // data boundary has checked its descriptors and the complete grant.
  const proposal=eligibleCaptureRun(state,input,context)
  if(!proposal.ok)return publication(proposal)
  if(context.phase==='inspect'||proposal.receipt.version<=state.revision){
    // Any verified historical command retains its original version and tick,
    // even after later captures fill the last slot. Do not emit it again.
    return publication(proposal)
  }

  // The contract owns the single revision increment and immutable deep copy.
  // Keep the installed receipt and event attached to that same snapshot.
  const result=schemaCaptureRun(state,input,context)
  if(!result.ok||result.next===state)return publication(result)
  const row=result.next.runs.at(-1)
  return publication({...result,receipt:row.receipt})
}
