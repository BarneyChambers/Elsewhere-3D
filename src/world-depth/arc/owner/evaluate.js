import {schemaMoveChapter} from './schema.js'

// Copy data descriptors without reading accessors or serializing the caller's
// save. Rejecting an unsupported representation belongs to the contract, so
// fall back to the original record if a detached copy cannot be made safely.
const unsupported=Symbol('unsupported snapshot')

function snapshot(value,depth=0) {
  if(value===null||typeof value!=='object')return value
  if(depth>32)return unsupported
  const array=Array.isArray(value)
  const proto=Object.getPrototypeOf(value)
  if(array?proto!==Object.getPrototypeOf([]):proto!==null&&proto!==Object.getPrototypeOf({}))return unsupported
  const result=array?[]:Object.create(proto)
  for(const key of Reflect.ownKeys(value)) {
    if(array&&key==='length')continue
    const descriptor=Object.getOwnPropertyDescriptor(value,key)
    if(!descriptor||!Object.hasOwn(descriptor,'value'))return unsupported
    const child=snapshot(descriptor.value,depth+1)
    if(child===unsupported)return unsupported
    Object.defineProperty(result,key,{value:child,enumerable:descriptor.enumerable})
  }
  if(array)result.length=value.length
  return Object.freeze(result)
}

/**
 * Evaluate one host command. The accepted schema and contract own the graph,
 * including predecessor checks, accessible role binding and receipt replay.
 * The complete next household and its effects are a single proposal. This
 * adapter never publishes a home, a reward, a scene or a clock change.
 *
 * A refusal, inspection, resume or historical retry must retain the caller's
 * exact state object. A new transition already has a detached frozen result.
 */
export function evaluateMoveChapter(state,input,context) {
  const prior=snapshot(state)
  if(prior===unsupported)return schemaMoveChapter(state,input,context)
  const result=schemaMoveChapter(prior,input,context)
  if(result.next!==prior||prior===state)return result
  return Object.freeze({...result,next:state})
}

Object.defineProperty(evaluateMoveChapter,'graph',{
  value:schemaMoveChapter.graph,enumerable:true
})
