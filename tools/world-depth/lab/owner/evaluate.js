import {schemaCaptureRun} from './schema.js'

// Copy descriptors before reading any field. Leave foreign objects intact for
// the schema to reject. A shared reference or cycle must survive inspection
// without invoking an accessor or freezing any caller-owned object.
function checkpoint(root) {
  const originals=[]
  const copies=[]
  const pending=[]

  function isolate(value) {
    if(value===null||typeof value!=='object')return value
    const array=Array.isArray(value)
    if(Object.getPrototypeOf(value)!==Object.getPrototypeOf(array?[]:{}))return value
    const index=originals.indexOf(value)
    if(index!==-1)return copies[index]
    const target=array?[]:{}
    originals.push(value)
    copies.push(target)
    pending.push({value,target,array})
    return target
  }

  const prior=isolate(root)
  while(pending.length){
    const {value,target,array}=pending.pop()
    if(array)target.length=value.length
    for(const key of Reflect.ownKeys(value)){
      if(array&&key==='length')continue
      const descriptor=Object.getOwnPropertyDescriptor(value,key)
      if(Object.hasOwn(descriptor,'value'))descriptor.value=isolate(descriptor.value)
      Object.defineProperty(target,key,descriptor)
    }
    Object.freeze(target)
  }
  return prior
}

// The schema and contract own authority, history, configuration, measurement
// and replay identity. Evaluate against a private frozen prior. A successful
// commit already contains the contract's detached command, receipt and event.
// No-op results retain the original state identity, including old retries.
export function evaluateCaptureRun(state,input,context) {
  const prior=checkpoint(state)
  const proposal=schemaCaptureRun(prior,input,context)
  const next=proposal.next===prior?state:proposal.next
  return Object.freeze({
    ok:proposal.ok,
    next,
    events:Object.freeze(proposal.events),
    reason:proposal.reason,
    receipt:proposal.receipt
  })
}
