import {resumeCaptureRun} from './resume.js'

// The host supplies its latest committed state on every call. A pending
// checkpoint owns the request, never the head of the host's run history.
export function overlapCaptureRun(state,input,context) {
  return resumeCaptureRun(state,input,context)
}

// Resolve two requests in host dequeue order. Validate both against the same
// head before constructing a publication. A malformed contender cannot leave
// a partial commit. The checkpoint owner checks grant and saved bindings even
// when the request is a retry of a much older command.
function resolve(state,input,context,otherInput,otherContext) {
  const left=resumeCaptureRun.checkpoint(state,input,context)
  if(!left.ok)return left
  const right=resumeCaptureRun.checkpoint(state,otherInput,otherContext)
  if(!right.ok)return right

  const first=left.checkpoint
  const second=right.checkpoint
  const winner=overlapCaptureRun(state,first.input,first.context)
  if(!winner.ok)return winner

  // Never install a proposed next state from the original head. Reread the
  // accepted history, retaining the contender's exact expected revision.
  // A duplicate receives its original receipt. A different fresh command
  // competing for that revision receives stale_revision. A historical retry
  // or inspection consumes no slot, so a current contender may still append.
  const contender=overlapCaptureRun(winner.next,second.input,second.context)
  const next=contender.ok?contender.next:winner.next
  const events=Object.freeze([...winner.events,...contender.events])
  return Object.freeze({ok:true,next,events,reason:null,
    receipt:contender.ok&&contender.events.length?contender.receipt:winner.receipt,
    winner,contender})
}

// One host publication unit. Publish only the outer events. Nested results
// preserve each command's own receipt and the losing diagnostic bundle.
// Independent manifests use separate host heads and the ordinary adapter.
overlapCaptureRun.resolve=resolve
