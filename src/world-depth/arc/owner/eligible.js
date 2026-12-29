import {schemaMoveChapter} from './schema.js'

// A single command keeps the contract's validation order, original refusal
// state, historical receipts and choice of inspection or publication.
export function eligibleMoveChapter(state,input,context) {
  return schemaMoveChapter(state,input,context)
}

function record(value) {
  return value!==null&&typeof value==='object'&&!Array.isArray(value)&&
    [Object.getPrototypeOf({}),null].includes(Object.getPrototypeOf(value))
}

function field(value,key) {
  const descriptor=Object.getOwnPropertyDescriptor(value,key)
  return descriptor?.enumerable&&Object.hasOwn(descriptor,'value')?descriptor.value:undefined
}

// Retain all original keys and descriptors. In particular an extra key or
// accessor must not disappear when constructing a read-only inspection.
function replace(value,key,replacement) {
  const descriptors=Object.getOwnPropertyDescriptors(value)
  descriptors[key]={...descriptors[key],value:replacement}
  return Object.defineProperties({},descriptors)
}

// The host owns the route, command and settled clock. Only the projected ID
// binding varies across offers. Return original indices in offer order, with
// no ranking, command publication, inventory mutation or event allocation.
// Non-moving entry actions, free-roam reads and retries need no selection.
function candidates(state,input,context,bindings) {
  const indices=[]
  if(!record(context)||!record(input)||!record(state)||!Array.isArray(bindings))return indices
  const phase=field(context,'phase')
  const route=field(context,'route')
  const action=field(input,'next')
  if(!['inspect','commit'].includes(phase)||!record(route)||
    !['handover','switch','cut'].includes(action))return indices
  const binding=Object.getOwnPropertyDescriptor(route,'binding')
  if(!binding?.enumerable||!Object.hasOwn(binding,'value'))return indices
  const inspection=replace(context,'phase','inspect')
  for(let i=0;i<bindings.length;i++) {
    const candidate=field(bindings,i)
    if(!record(candidate))continue
    const proposed=replace(route,'binding',candidate)
    const result=schemaMoveChapter(state,input,replace(inspection,'route',proposed))
    // A retry can return a valid old receipt even with a missing or foreign
    // binding. Only a newly inspected transition can enter the eligible set.
    if(result.ok&&result.receipt.revision>state.revision&&result.receipt.destination!==null)indices.push(i)
  }
  return indices
}

Object.defineProperties(eligibleMoveChapter,{
  graph:{value:schemaMoveChapter.graph,enumerable:true},
  candidates:{value:candidates,enumerable:true}
})
