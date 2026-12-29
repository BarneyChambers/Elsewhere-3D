import {captureRun} from '../contract.js'

// Only reply comes from the transport. The host retains the request, generation,
// requestId and resolved route. Persistence and presentation belong to the caller.
const record=value=>value!==null&&typeof value==='object'&&
  [Object.prototype,null].includes(Object.getPrototypeOf(value))
const natural=value=>Number.isSafeInteger(value)&&value>=0
const envelope=['id','schema','planKey','role','generation','data']

// Reject accessors, symbols, hidden fields and holes before reading wire values.
function exactKeys(value,names){
  const keys=Reflect.ownKeys(value)
  if(keys.length!==names.length+(Array.isArray(value)?1:0))return false
  return names.every(name=>{
    const d=Object.getOwnPropertyDescriptor(value,name)
    return d?.enumerable&&Object.hasOwn(d,'value')
  })
}

// Check the entire wire result against the finite tree calculated by the owner.
function matches(actual,expected){
  const pending=[[actual,expected]]
  while(pending.length){
    const [wire,local]=pending.pop()
    if(local===null||typeof local!=='object'){
      if(wire!==local||!(local===null||typeof local==='string'||typeof local==='boolean'||
        Number.isFinite(local)))return false
      continue
    }
    if(Array.isArray(local)){
      if(!Array.isArray(wire)||wire.length!==local.length)return false
    }else if(!record(wire)||!record(local))return false
    const names=Object.keys(local)
    if(!exactKeys(wire,names))return false
    for(const name of names)pending.push([wire[name],local[name]])
  }
  return true
}

export function receiveCaptureRun(state,input,context){
  const refuse=(reason,field,version)=>{
    // The owner checks history in order before validating context. A null
    // request cannot commit. Its failure carries a detached, frozen copy of
    // the last verified receipt, or null if the first row is corrupt.
    const previous=Array.isArray(state?.runs)&&state.runs.length?
      captureRun(state,null,null).receipt.previous:null
    const receipt={field,usable:false,previous}
    if(reason==='version_conflict')Object.assign(receipt,{
      recovery:'reload_matching_world',supportedSchema:1,actualSchema:natural(version)?version:null
    })
    return {ok:false,next:state,events:[],reason,receipt:Object.freeze(receipt)}
  }
  if(!record(context)||!record(context.reply))return refuse('invalid_reply','context.reply')
  const {reply,requestId,generation,role,...request}=context
  if(!exactKeys(reply,envelope))return refuse('invalid_reply','context.reply')
  if(!natural(requestId)||reply.id!==requestId)return refuse('stale_reply','reply.id')
  if(!natural(generation)||reply.generation!==generation)return refuse('stale_reply','reply.generation')
  if(reply.schema!==1)return refuse('version_conflict','reply.schema',reply.schema)
  if(typeof request.planKey!=='string'||reply.planKey!==request.planKey||state?.planKey!==request.planKey)
    return refuse('world_conflict','reply.planKey')
  if(typeof role!=='string'||!role||reply.role!==role||input?.route!==role)
    return refuse('role_conflict','reply.role')
  if(!record(reply.data))return refuse('invalid_reply','reply.data')

  // Local rejection outranks a stale success. The owner projects the failure
  // bundle and validates the grant, command, manifest and raw measurements.
  const local=captureRun(state,input,request)
  if(!local.ok)return {...local,receipt:Object.freeze(local.receipt)}
  if(matches(reply.data,local))return local

  // A delayed acknowledgement can describe an earlier committed revision.
  // Reconstruct its original event but return only the owner's current no-op.
  if(request.phase==='commit'&&!local.events.length){
    const index=state.runs.findIndex(item=>item.command.id===request.command.id)
    if(index>=0){
      const command=state.runs[index].command
      const before={...state,revision:command.revision,runs:state.runs.slice(0,index)}
      const original=captureRun(before,input,{...request,command})
      if(original.ok&&matches(reply.data,original))return local
    }
  }
  return refuse('invalid_reply','reply.data')
}
