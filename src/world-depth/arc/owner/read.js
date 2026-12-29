import {schemaMoveChapter} from './schema.js'

// Inspect only an ordinary commit envelope. Preserve all descriptors so an
// extra key, a missing field or an accessor cannot become a valid request.
// Leave malformed envelopes to the contract for its normal refusal order.
function inspection(context) {
  if(context===null||typeof context!=='object'||Array.isArray(context))return context
  const parent=Object.getPrototypeOf(context)
  if(parent!==null&&parent!==Object.getPrototypeOf({}))return context
  const phase=Object.getOwnPropertyDescriptor(context,'phase')
  if(!phase?.enumerable||phase.value!=='commit')return context
  const descriptors=Object.getOwnPropertyDescriptors(context)
  descriptors.phase={...phase,value:'inspect'}
  return Object.create(parent,descriptors)
}

// ARC is the authoritative opt-in campaign snapshot. Never derive facts or
// availability from presentation caches. A retry must use the original
// command's ordered lists, even when a later chapter changed both lists.
function snapshot(source) {
  const {household,lead,chapter,base,facts,paused}=source
  const input={household,lead,chapter,base,
    facts:Object.freeze([...facts]),paused:Object.freeze([...paused])}
  if(Object.hasOwn(source,'next'))input.next=source.next
  return Object.freeze(input)
}

/**
 * Read a validated moveChapter request without publishing a transition.
 * Success carries only the detached input and the contract's inspection
 * receipt. A denial retains the original state by identity for recovery.
 * The host must still submit the input and original envelope to moveChapter.
 */
export function readMoveChapter(state,input,context) {
  const result=schemaMoveChapter(state,input,inspection(context))
  if(!result.ok)return result
  const previous=state.history.find(row=>row.id===context.command.id)
  const source=previous?previous.input:{
    household:state.household,lead:input.lead,chapter:input.chapter,base:input.base,
    facts:state.facts,paused:state.paused,
    ...(Object.hasOwn(input,'next')?{next:input.next}:{})
  }
  return Object.freeze({ok:true,input:snapshot(source),events:result.events,
    reason:result.reason,receipt:result.receipt})
}

Object.defineProperty(readMoveChapter,'graph',{value:schemaMoveChapter.graph,enumerable:true})
