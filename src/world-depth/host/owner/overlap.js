import {resumeApplyCommand} from './resume.js'

// The host keeps proposals private until it can conditionally replace the
// entire world at the revision it just read. A failed replacement discards
// the result, never the original request. Resolve that request again with
// the newly read store and current connection authority.
function propose(state, input, context) {
  return resumeApplyCommand.checkpoint(state,input,context)
}

function targetFor(state, id) {
  return state.target.id === id ? state.target : state.otherTargets.find(item => item.id === id)
}

// A matching target revision alone cannot establish that the same pack is
// still bound to this request. Check its identity and reconstruct its stock
// from the intervening committed rows. Both stores and the history prefix
// have already passed the resume boundary. Never infer a debit from a tick.
function samePack(saved, current, id) {
  const before = targetFor(saved,id)
  const after = targetFor(current,id)
  if (!before || !after || before.source !== after.source || before.cargo !== after.cargo ||
      before.role !== after.role || before.siteId !== after.siteId) return false
  let stock = before.stock
  let version = before.revision
  let holder = before.holder
  for (let i = saved.worldRevision; i < current.worldRevision; i++) {
    const {receipt} = current.committed[i]
    if (receipt.target !== id) continue
    if (receipt.revision !== version || holder !== null && holder !== receipt.actor) return false
    stock -= receipt.count
    version++
    holder = receipt.actor
    if (stock !== receipt.remaining) return false
  }
  return stock === after.stock && version === after.revision && holder === after.holder
}

function resolve(record, state, context) {
  // Restore authenticates the saved operation, then rereads the live grant,
  // global ID registry and target. A stale contender gets the contract's
  // resync receipt. A disjoint contender spends only the live capacity.
  const result = resumeApplyCommand.restore(record,state,context)
  if (!result.ok) return result
  // An authenticated duplicate is final even after further world changes.
  // It has no delta and must never republish its original event.
  if (result.next === state && record.input.kind === 'pack.take') return result
  if (!samePack(record.state,state,record.input.target)) {
    return {
      ok:false,next:state,events:[],reason:'invalid_history',
      receipt:Object.freeze({field:'state.committed',recovery:'correct_request'})
    }
  }
  return result
}

// No speculative snapshot is accepted as an argument to the ordinary command
// path. The trusted host supplies the last committed state for every call.
export function overlapApplyCommand(state, input, context) {
  return resumeApplyCommand(state,input,context)
}

overlapApplyCommand.propose = propose
overlapApplyCommand.resolve = resolve
Object.freeze(overlapApplyCommand)
