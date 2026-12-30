import {intentDescribeAction} from './intent.js'

// All surfaces read one checked value. Only the primary interaction consumes
// dispatch, events and audio. The shared label is a localisation key.
function cue(receipt,role,revision,keys,controller) {
  const {planKey,edge,key,actor,hint,binding,mode,remainingMs,icon,cancel,cost}=receipt
  const panels={keyboard:hint,map:hint,world:hint}
  if(controller===true)panels.controller=hint
  return Object.freeze({planKey,revision,role,edge,key,actor,binding,
    bindings:Object.freeze(keys.slice()),mode,remainingMs,icon,cancel,cost,
    panels:Object.freeze(panels)})
}

// After a reload only a validated, completed press at the current revision
// can supply the retained value. A later exit clears it. Use the original
// request for display order, even if a rejected edit proposed other keys.
function retained(next,controller) {
  const {action,completed}=next
  const previous=completed.find(({request})=>request.revision===action.revision-1)
  if(!previous||previous.request.phase!=='press')return null
  const {request,receipt}=previous
  return cue(receipt,request.role,action.revision,request.input.bindings,controller)
}

/**
 * A-INPUT.B07. Use the same journal and envelope as intentDescribeAction.
 * Pass the current controller capability separately. Replayed envelopes
 * can describe a device that has already disconnected.
 * Publish view to the HUD and Field Map together, only when visible. A read
 * or a timed hold can show the owner's countdown without submitting a press.
 * A refusal retains the committed view but removes its interactive surface.
 * Consume next.action.focus even on denial. Never store the view in a save.
 */
export function secondaryDescribeAction(state,input,context,controller=false) {
  const result=intentDescribeAction(state,input,context)
  const {next,receipt}=result
  if(result.reason==='invalid_state')return {...result,view:null,visible:false}
  if(result.ok&&(context.phase==='inspect'||receipt.remainingMs>0||result.events.length)){
    const view=cue(receipt,context.role,next.action.revision,input.bindings,controller)
    return {...result,view,visible:true}
  }
  // Retries can carry a receipt for a different, older edge. They never
  // replace the current display, wake a hidden surface or send another cue.
  return {...result,view:retained(next,controller),visible:false}
}
