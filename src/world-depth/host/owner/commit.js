import {eligibleApplyCommand} from './eligible.js'

// The immutable proposal is already the complete world checkpoint. Select the
// receipt and event from its appended row so the delivery and save agree.
// The host must conditionally replace the previous worldRevision with next
// before delivery. A losing writer must reopen the winner and submit again.
function completeChange(state, input, context, proposal) {
  const {next,receipt,events} = proposal
  const index = state.worldRevision
  const row = next.committed[index]
  if (next.worldRevision !== index + 1 || next.committed.length !== index + 1 ||
      !row || row.receipt !== receipt || events.length !== 1 || row.event !== events[0] ||
      receipt.worldRevision !== next.worldRevision || receipt.id !== input.id ||
      receipt.target !== input.target || receipt.version !== input.revision + 1 ||
      row.event.cause !== receipt.id || row.event.version !== receipt.version) return false

  const primary = state.target.id === input.target
  const position = primary ? -1 : state.otherTargets.findIndex(item => item.id === input.target)
  const before = primary ? state.target : state.otherTargets[position]
  const after = primary ? next.target : next.otherTargets[position]
  const seat = state.grants.findIndex(grant => grant.connection === context.connection)
  const grant = next.grants[seat]
  return before && after && grant && after.id === before.id &&
    before.revision === input.revision && after.revision === receipt.version &&
    after.holder === input.actor && after.stock === receipt.remaining &&
    before.stock - input.payload.count === after.stock &&
    grant.actor === input.actor && grant.connection === context.connection &&
    grant.capacity === state.grants[seat].capacity - input.payload.count
}

export function commitApplyCommand(state, input, context) {
  const proposal = eligibleApplyCommand(state,input,context)
  // Refusals, inspections and authenticated retries keep the original store.
  // In particular, never replay the event of an older saved receipt.
  if (!proposal.ok || proposal.next === state) return proposal
  if (!completeChange(state,input,context,proposal)) {
    return {
      ok:false,next:state,events:[],reason:'invalid_history',
      receipt:Object.freeze({field:'state.committed',recovery:'correct_request'})
    }
  }
  const {next} = proposal
  const {receipt,event} = next.committed[state.worldRevision]
  return Object.freeze({ok:true,next,events:Object.freeze([event]),reason:null,receipt})
}
