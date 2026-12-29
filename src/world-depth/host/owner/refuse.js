import {readApplyCommand} from './read.js'

// Admission, replay and the original recovery data belong to the host contract.
// A rejected command has no admitted read record or publishable event. Keep
// the caller's exact snapshot, including any existing receipt and event log.
export function refuseApplyCommand(state, input, context) {
  const result = readApplyCommand(state,input,context)
  if (result.ok) return result

  // The reader already distinguishes malformed or missing input from a
  // validated denial. Preserve its field path, resync and any authorised
  // prior receipt without inspecting rejected input or copying host state.
  return Object.freeze({
    ok:false,
    next:state,
    events:Object.freeze(result.events),
    reason:result.reason,
    receipt:result.receipt
  })
}
