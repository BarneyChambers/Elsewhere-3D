import {orderCaptureRun} from './order.js'
import {evaluateCaptureRun} from './evaluate.js'

// Candidate selection is read-only. Never accept an event or an alleged
// post-commit snapshot from the caller. Both decisions use the same prior.
export function eventsCaptureRun(state,input,context) {
  const selection=orderCaptureRun(state,input,context)
  if(!selection.ok)return selection

  const proposal=evaluateCaptureRun(state,input,context)
  if(!proposal.ok)return proposal

  // An inspection can forecast a new version. A replay can return a version
  // older than the current one. Neither appends a run to the accepted history.
  const {next,receipt}=proposal
  if(next===state)return proposal

  // The contract owns the clock, event ID and exact detail vocabulary. Bind
  // its fact to the newly stored command, never to an earlier matching route.
  const appended=next.runs[state.runs.length]
  const fact=proposal.events[0]
  if(context.phase!=='commit' || next.revision!==state.revision+1 ||
     next.runs.length!==state.runs.length+1 || !appended ||
     appended.command.id!==selection.receipt.selectedId ||
     appended.command.revision!==state.revision ||
     appended.receipt.version!==next.revision || receipt.version!==next.revision ||
     selection.receipt.version!==next.revision ||
     appended.receipt.runKey!==receipt.runKey ||
     appended.receipt.measurementKey!==receipt.measurementKey ||
     proposal.events.length!==1 || !fact || fact.kind!=='run_captured' ||
     fact.id!=='capture/'+appended.command.id || fact.cause!==appended.command.id ||
     fact.owner!==next.owner || fact.version!==next.revision ||
     fact.tick!==appended.command.tick || fact.gameMs!==context.gameMs ||
     fact.subjects.length!==2 || fact.subjects[0]!==appended.command.actor ||
     fact.subjects[1]!==appended.command.target ||
     fact.detail.planKey!==next.planKey || fact.detail.result!==appended.command.payload.result){
    return Object.freeze({
      ok:false,next:state,events:Object.freeze([]),reason:'invalid_transition',
      receipt:Object.freeze({usable:false,field:'events'})
    })
  }

  // Preserve the owner's frozen snapshot and durable receipt. The host stores
  // the revision and publishes this single fact together, once per command.
  return Object.freeze({
    ok:true,next,events:Object.freeze([fact]),reason:null,receipt
  })
}
