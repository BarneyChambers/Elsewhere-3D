import {refuseApplyCommand} from './refuse.js'

// Keep numeric admission in the contract. In particular, decimal u64 ticks
// must reach it unchanged, and a replay at the final revision is still valid.
// The accepted reader carries the pre-command values alongside the proposal.
export function limitsApplyCommand(state, input, context) {
  const result = refuseApplyCommand(state,input,context)
  if (!result.ok) return result

  // Publish the contract's bounded event batch as one immutable proposal.
  // Never freeze next here: inspection and replay retain caller-owned state.
  // Only a fresh transfer has a new, already frozen world checkpoint.
  return Object.freeze({
    ok:result.ok,
    next:result.next,
    events:Object.freeze(result.events),
    reason:result.reason,
    receipt:result.receipt,
    record:result.record
  })
}
