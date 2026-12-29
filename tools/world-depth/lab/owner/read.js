import {schemaCaptureRun} from './schema.js'

// The host supplies the measurement and the matching command. A read only
// inspects them. Keep invalid phases and unsafe descriptors visible to the
// schema, without evaluating accessors or copying a cached scene into a run.
function inspection(context) {
  if(context===null || typeof context!=='object' || Array.isArray(context) ||
     Object.getPrototypeOf(context)!==Object.getPrototypeOf({}))return context
  const phase=Object.getOwnPropertyDescriptor(context,'phase')
  if(!phase || !phase.enumerable || phase.value!=='commit')return context
  const descriptors=Object.getOwnPropertyDescriptors(context)
  descriptors.phase={...phase,value:'inspect'}
  return Object.defineProperties({},descriptors)
}

// The schema has checked every leaf, dense array and exact field set. Copy
// only the captureRun payload. In particular, never retain host state, view
// caches, command objects or saved history in the successful value record.
function snapshot(value) {
  if(value===null || typeof value!=='object')return value
  if(Array.isArray(value))return Object.freeze(value.map(snapshot))
  return Object.freeze(Object.fromEntries(Object.entries(value).map(([key,item])=>[key,snapshot(item)])))
}

export function readCaptureRun(state,input,context) {
  const checked=schemaCaptureRun(state,input,inspection(context))
  if(!checked.ok)return checked
  return Object.freeze({ok:true,input:snapshot(input),events:Object.freeze([]),
    reason:null,receipt:checked.receipt})
}
