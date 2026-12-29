import {resumeMoveChapter} from './resume.js'

/**
 * A single host command uses the accepted ARC boundary unchanged. The host
 * supplies the latest accepted snapshot on each invocation. In particular,
 * retry identity is checked before freshness by the underlying contract.
 */
export function overlapMoveChapter(state,input,context) {
  return resumeMoveChapter(state,input,context)
}

// Keep the complete original command with its revision and grant. A proposal
// is never a replacement for the current save, even when its revision matches.
function propose(state,input,context) {
  return resumeMoveChapter.checkpoint(state,input,context)
}

// Check both commands against the same version before choosing a winner.
// Preserve descriptors so malformed records and extra fields reach the
// normal validation boundary. Never promote a caller's inspection to commit.
function inspect(state,input,context) {
  if(context===null||typeof context!=='object'||Array.isArray(context)||
    ![Object.getPrototypeOf({}),null].includes(Object.getPrototypeOf(context))) {
    return overlapMoveChapter(state,input,context)
  }
  const phase=Object.getOwnPropertyDescriptor(context,'phase')
  if(!phase?.enumerable||!Object.hasOwn(phase,'value')||phase.value!=='commit') {
    return overlapMoveChapter(state,input,context)
  }
  const descriptors=Object.getOwnPropertyDescriptors(context)
  descriptors.phase={...phase,value:'inspect'}
  return overlapMoveChapter(state,input,Object.defineProperties({},descriptors))
}

/**
 * Resolve two host requests in the supplied order. The host chooses order
 * before dispatch and retains it on restore. The two requests are individual
 * ARC commands, each with its own receipt. A failed preflight leaves both
 * unpublished. A null result identifies the command that was not dispatched.
 *
 * The second request must already be valid on the original snapshot. This
 * prevents a future revision from becoming eligible incidentally. After the
 * first commit, reread its complete snapshot and submit the untouched second
 * command, including its original expected revision. An old ID can recover
 * its receipt. A fresh competing write receives stale_revision. No automatic
 * rebasing can silently change the selected lead, facts, contacts or address.
 *
 * A still-wanted disjoint action needs a fresh host command based on the
 * winner's state. The normal entry point retains intervening inventory and
 * journal edits. The host publishes successful snapshots and effects together.
 */
function resolve(state,firstInput,firstContext,secondInput,secondContext) {
  const left=inspect(state,firstInput,firstContext)
  if(!left.ok)return Object.freeze({first:left,second:null})
  const right=inspect(state,secondInput,secondContext)
  if(!right.ok) {
    // A lost response can leave the first command in accepted history while
    // the competing command is already stale. Return that historical receipt
    // without publishing an inspected request or repeating its effects.
    if(left.receipt.revision<=state.revision&&left.receipt.action!=='resume') {
      const first=overlapMoveChapter(state,firstInput,firstContext)
      return Object.freeze({first,second:right})
    }
    return Object.freeze({first:null,second:right})
  }
  const first=overlapMoveChapter(state,firstInput,firstContext)
  if(!first.ok)return Object.freeze({first,second:null})
  const second=overlapMoveChapter(first.next,secondInput,secondContext)
  return Object.freeze({first,second})
}

Object.defineProperties(overlapMoveChapter,{
  graph:{value:resumeMoveChapter.graph,enumerable:true},
  propose:{value:propose,enumerable:true},
  resolve:{value:resolve,enumerable:true}
})
