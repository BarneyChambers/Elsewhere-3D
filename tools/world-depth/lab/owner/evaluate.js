import {schemaCaptureRun} from './schema.js'

// Isolate a decoded checkpoint without changing the caller's object. Inspect
// data descriptors first. On an invalid branch keep the original value for
// the schema's own rejection, including its precise field and prior receipt.
function checkpoint(root) {
  const copies=new Map()
  function visit(item,depth) {
    if(!item||typeof item!=='object')return item
    if(copies.has(item))return copies.get(item)
    const array=Array.isArray(item)
    if(depth>24||Object.getPrototypeOf(item)!==Object.getPrototypeOf(array?[]:{}))return item
    const copy=array?[]:{}
    copies.set(item,copy)
    const keys=Reflect.ownKeys(item)
    if(array)copy.length=item.length
    for(const key of keys){
      if(array&&key==='length')continue
      const d=Object.getOwnPropertyDescriptor(item,key)
      if(Object.hasOwn(d,'value'))d.value=visit(d.value,depth+1)
      Object.defineProperty(copy,key,d)
    }
    return Object.freeze(copy)
  }
  return visit(root,0)
}

// The accepted schema still owns the clock, trace, manifest and run key.
// A new result proposes a whole version. Neither that version nor its events
// are published here. Inspections, refusals and retries retain the prior.
export function evaluateCaptureRun(state,input,context) {
  const prior=checkpoint(state)
  const proposed=schemaCaptureRun(prior,input,context)
  const next=proposed.next===prior?state:proposed.next
  return Object.freeze({...proposed,next,events:Object.freeze(proposed.events)})
}
