import {evaluateCaptureRun} from './evaluate.js'

// The host declares alternatives for one measurement in context.candidates.
// Larger priorities win. Exact command IDs resolve ties without a draw. The
// caller must submit the winning command itself. Never rewrite its identity,
// manufacture authority for another command, or publish a speculative run.
const plain=value=>value!==null && typeof value==='object' &&
  Object.getPrototypeOf(value)===Object.getPrototypeOf({})

function read(object,key) {
  const property=Object.getOwnPropertyDescriptor(object,key)
  return property?.enumerable && Object.hasOwn(property,'value')?property.value:undefined
}

function refusal(state,reason,field) {
  return Object.freeze({
    ok:false,next:state,events:Object.freeze([]),reason,
    receipt:Object.freeze({usable:false,field})
  })
}

function compare(a,b) {
  if(a.priority!==b.priority)return a.priority>b.priority?-1:1
  if(a.id===b.id)return 0
  return a.id<b.id?-1:1
}

function candidatesOf(rows) {
  if(!Array.isArray(rows) || Object.getPrototypeOf(rows)!==Object.getPrototypeOf([]) ||
     Reflect.ownKeys(rows).length!==rows.length+1)return {error:'invalid_candidates'}
  const entries=[]
  // Validate all rows before resolving duplicates or filtering. A malformed
  // row cannot disappear because another row happens to sort ahead of it.
  for(let i=0;i<rows.length;i++){
    const row=read(rows,String(i))
    if(!plain(row) || Reflect.ownKeys(row).length!==3)return {error:'invalid_candidate'}
    const id=read(row,'id')
    const priority=read(row,'priority')
    const eligible=read(row,'eligible')
    if(typeof id!=='string' || !id.length || !Number.isSafeInteger(priority) ||
       priority<0 || typeof eligible!=='boolean')return {error:'invalid_candidate'}
    entries.push({id,priority,eligible})
  }
  const ids=entries.map(row=>row.id).sort()
  for(let i=1;i<ids.length;i++){
    if(ids[i]===ids[i-1])return {error:'duplicate_candidate'}
  }
  const ordered=entries.filter(row=>row.eligible).sort(compare)
  return ordered.length?{ordered}:{error:'no_eligible'}
}

// This step is a read-only decision. The accepted owner validates the exact
// input against the saved manifest, grant, command and all prior receipts.
// Only the owner can commit the selected command or replay its old receipt.
export function orderCaptureRun(state,input,context) {
  if(!plain(context))return refusal(state,'invalid_context','context')
  const rows=read(context,'candidates')
  const selection=candidatesOf(rows)
  if(selection.error)return refusal(state,selection.error,'context.candidates')

  const checked=evaluateCaptureRun(state,input,context)
  if(!checked.ok)return checked
  const {ordered}=selection
  const winner=ordered[0]
  if(context.command.id!==winner.id)return refusal(state,'selection_mismatch','context.command.id')

  const receipt=Object.freeze({
    usable:true,
    selectedId:winner.id,
    priority:winner.priority,
    decision:ordered.length>1 && ordered[1].priority===winner.priority?'utf16_id':'priority',
    orderedIds:Object.freeze(ordered.map(row=>row.id)),
    version:checked.receipt.version
  })
  return Object.freeze({ok:true,next:state,events:Object.freeze([]),reason:null,receipt})
}
