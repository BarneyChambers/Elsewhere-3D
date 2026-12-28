import {schemaAdvanceCalendar} from './schema.js'

// Calendar records are plain data. Preserve the original record on malformed
// branches so the contract can diagnose accessors, sparse arrays and extra
// keys without reading a getter or losing a field during serialisation.
function frozenPrior(value,depth=0) {
  if(value===null||typeof value!=='object'||depth>10)return value
  const array=Array.isArray(value)
  const kind=Object.getPrototypeOf(value)
  if(!array&&kind!==null&&kind!==Object.getPrototypeOf({}))return value
  const keys=Reflect.ownKeys(value)
  if(array&&keys.length!==value.length+1)return value
  const entries=[]
  for(const key of keys) {
    if(array&&key==='length')continue
    const descriptor=Object.getOwnPropertyDescriptor(value,key)
    if(typeof key!=='string'||!descriptor?.enumerable||!Object.hasOwn(descriptor,'value'))return value
    if(array&&key!==String(entries.length))return value
    entries.push([key,frozenPrior(descriptor.value,depth+1)])
  }
  return Object.freeze(array?entries.map(entry=>entry[1]):Object.fromEntries(entries))
}

/**
 * Propose one settlement page against an isolated checkpoint. The accepted
 * schema delegates to the calendar contract, which owns clock arithmetic,
 * deadline ordering, retained modes, page continuation and receipt replay.
 * A host publishes a successful commit and its events together. Inspection,
 * refusal and retries retain the caller's exact checkpoint identity.
 */
export function evaluateAdvanceCalendar(state,input,context) {
  const prior=frozenPrior(state)
  const proposal=schemaAdvanceCalendar(prior,input,context)
  if(proposal.next===prior)return {...proposal,next:state}
  return proposal
}
