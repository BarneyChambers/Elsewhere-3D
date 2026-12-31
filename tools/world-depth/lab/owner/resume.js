import {commitCaptureRun} from './commit.js'
import {eligibleCaptureRun} from './eligible.js'

// The checkpoint belongs to the host's private pending queue. The committed
// lab state keeps its existing schema. No event, proposed next state, derived
// counters or eligibility decision is a source of authority on reconnect.
const copy=value=>JSON.parse(JSON.stringify(value))

function immutable(value) {
  if(value!==null && typeof value==='object'){
    for(const child of Object.values(value))immutable(child)
    Object.freeze(value)
  }
  return value
}

function previousAt(state,revision) {
  const index=revision-(state.revision-state.runs.length)-1
  if(index<0)return null
  const {version,runKey,measurementKey}=state.runs[index].receipt
  return {version,runKey,measurementKey}
}

function binding(state,context,receipt) {
  const revision=context.command.revision
  return {
    format:'lab.resume/1',revision,previous:previousAt(state,revision),
    gameMs:context.gameMs,phase:context.phase,runKey:receipt.runKey,
    measurementKey:receipt.measurementKey
  }
}

function equalPrevious(saved,expected) {
  if(expected===null)return saved===null
  return saved!==null && typeof saved==='object' && !Array.isArray(saved) &&
    Object.keys(saved).length===3 && saved.version===expected.version &&
    saved.runKey===expected.runKey && saved.measurementKey===expected.measurementKey
}

function mismatch(saved,expected) {
  if(!saved || typeof saved!=='object' || Array.isArray(saved) ||
     Object.keys(saved).length!==Object.keys(expected).length)return 'context.resume'
  for(const name of Object.keys(expected)){
    if(!Object.hasOwn(saved,name))return 'context.resume.'+name
    const matches=name==='previous'?equalPrevious(saved.previous,expected.previous):
      saved[name]===expected[name]
    if(!matches)return 'context.resume.'+name
  }
  return null
}

function reject(state,input,context,field) {
  // Only reached after the owner verified the complete history and validated
  // the measurement schema. Keep its declared raw fields, never queue metadata.
  const reason='checkpoint_mismatch'
  const failure={reason,field,commandId:context.command.id,version:state.revision,
    bundle:copy(input)}
  const previous=state.runs.length?copy(state.runs.at(-1).receipt):null
  return Object.freeze({ok:false,next:state,events:Object.freeze([]),reason,
    receipt:immutable({field,usable:false,failure,previous})})
}

function inspect(state,input,context) {
  // Descriptor checks, configuration, grant, command and receipt reconstruction
  // all precede reading optional queue data, even for an already published ID.
  const proposal=eligibleCaptureRun(state,input,context)
  if(!proposal.ok || !Object.hasOwn(context,'resume'))return proposal
  const field=mismatch(context.resume,binding(state,context,proposal.receipt))
  return field?reject(state,input,context,field):proposal
}

// Prepare a serializable request without reserving capacity. Project the host
// fields explicitly so arbitrary caller metadata never enters the queue.
function checkpoint(state,input,context) {
  const proposal=inspect(state,input,context)
  if(!proposal.ok)return proposal
  const {actor,owner,payer,epoch,revision,capacity,planKey,manifest,runs}=state
  const {phase,gameMs,pair,command}=context
  const snapshot=copy({
    state:{actor,owner,payer,epoch,revision,capacity,planKey,manifest,runs},
    input,
    context:{actor,owner,payer,epoch,phase,gameMs,pair,planKey,command,
      resume:binding(state,context,proposal.receipt)}
  })
  return Object.freeze({...proposal,events:Object.freeze([]),checkpoint:immutable(snapshot)})
}

// Pass the latest committed host state, together with the saved input and
// context. Use the checkpoint state only when reopening that original version.
// An intervening commit must never be rolled back by a queued request.
export function resumeCaptureRun(state,input,context) {
  const proposal=inspect(state,input,context)
  if(!proposal.ok)return proposal
  return commitCaptureRun(state,input,context)
}

resumeCaptureRun.checkpoint=checkpoint
