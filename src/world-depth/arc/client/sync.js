import {moveChapter} from '../contract.js'
import {presentMoveChapter} from './present.js'

// Only a verified history can supply an acknowledgement. In particular an
// inspection receipt describes a possible future, never a durable change.
function unload(state) {
  const previous=state.history.at(-1)?.receipt??null
  const receipt=previous===null?null:JSON.parse(JSON.stringify(previous))
  return Object.freeze({ok:true,next:state,events:Object.freeze([]),reason:null,
    receipt,status:'unloaded',view:null})
}

function refused(state,reason,receipt) {
  return Object.freeze({ok:false,next:state,events:Object.freeze([]),reason,
    receipt,status:'refused',view:null})
}

/**
 * Opt-in host adapter. Supply the durable ARC snapshot and the original
 * command, or a read-only resume request when no command is outstanding.
 * No consumer memory survives a call. A lost unpublished result is rebuilt
 * from its request. An acknowledged ID goes through the owner's replay path.
 *
 * Publish next and events together, then replace the transient view. On
 * unload discard the unpublished operation and keep the last saved receipt.
 * A refusal leaves the old public return available and publishes nothing.
 * Existing saves outside ARC need no new field or migration.
 */
export function syncMoveChapter(state,input,context,mode='reload') {
  const result=moveChapter(state,input,context)
  if(!result.ok)return refused(state,result.reason,result.receipt)

  // Validation above includes reconstruction of every historical receipt.
  // Never use an unverified history row as a recovery checkpoint.
  if(mode==='unload')return unload(state)
  if(mode!=='reload'&&mode!=='reconnect') {
    const previous=unload(state).receipt
    return refused(state,'invalid_mode',Object.freeze({field:'mode',previous,
      publicReturn:state.publicReturn}))
  }

  // The presenter independently verifies the host envelope and separates
  // historical acknowledgements from the current lead and resume targets.
  const display=presentMoveChapter(state,input,context,result)
  if(!display.ok)return refused(state,display.reason,display.receipt)
  return Object.freeze({...result,status:display.status,view:display.view})
}
