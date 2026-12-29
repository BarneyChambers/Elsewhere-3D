import {commitMoveChapter} from './commit.js'

/**
 * The accepted snapshot is the only publication marker. Re-enter through
 * the same owner for a pending command, an inspection or an old receipt.
 * The contract reconstructs the graph, placement and available contacts
 * from history on every call. Never carry a calculated event batch across
 * a restart or require fresh placement for a published command retry.
 */
export function resumeMoveChapter(state,input,context) {
  return commitMoveChapter(state,input,context)
}

// The host supplies plain data. Isolate it before traversal so an uncloneable
// request, including a proxy, cannot enter the checkpoint copier. Reopen the
// JSON in this realm and freeze only the detached, portable records.
function snapshot(state,input,context) {
  try {
    const detached=structuredClone({state,input,context})
    let valid=true
    const encoded=JSON.stringify(detached,(key,value)=>{
      if(value===undefined||typeof value==='number'&&!Number.isFinite(value))valid=false
      return value
    })
    if(!valid)return null
    return JSON.parse(encoded,(key,value)=>{
      if(value!==null&&typeof value==='object')Object.freeze(value)
      return value
    })
  } catch {
    return null
  }
}

/**
 * Save before publication. A checkpoint contains the last accepted version,
 * its complete receipt history and the exact pending host request. The
 * host persists this unit separately from the unchanged ARC save schema.
 * Only a fresh, valid commit needs pending work. A read, refusal or replay
 * leaves the existing checkpoint alone. Inspection allocates no effects.
 * On reopening, pass the three records to resumeMoveChapter after the host
 * has confirmed its current grant, settled clock and destination binding.
 */
function checkpoint(state,input,context) {
  const packet=snapshot(state,input,context)
  if(!packet||packet.context?.phase!=='commit'||!packet.input?.next)return null
  const inspection=commitMoveChapter(packet.state,packet.input,{...packet.context,phase:'inspect'})
  if(!inspection.ok||inspection.receipt.revision<=packet.state.revision)return null
  return Object.freeze({version:packet.state.revision,...packet})
}

Object.defineProperties(resumeMoveChapter,{
  graph:{value:commitMoveChapter.graph,enumerable:true},
  checkpoint:{value:checkpoint,enumerable:true}
})
