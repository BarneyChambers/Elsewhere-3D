import {eligibleCaptureRun} from '../owner/eligible.js'
import {receiveCaptureRun} from './receive.js'

const natural=n=>Number.isSafeInteger(n)&&n>=0
const freeze=Object.freeze
function snapshot(v) {
  if(v===null||typeof v!=='object')return v
  if(Array.isArray(v))return freeze(v.map(snapshot))
  return freeze(Object.fromEntries(Object.entries(v).map(([k,item])=>[k,snapshot(item)])))
}

// Compare a stored outbox entry to validated data. Do not execute accessors,
// infer equivalence from key order or accept extra fields in a pending entry.
function matches(wire,want) {
  if(!want||typeof want!=='object')return wire===want
  const list=Array.isArray(want)
  if(!wire||typeof wire!=='object'||Array.isArray(wire)!==list||
    Object.getPrototypeOf(wire)!==Object.getPrototypeOf(want))return false
  const keys=Object.keys(want)
  if(Reflect.ownKeys(wire).length!==keys.length+Number(list)||list&&wire.length!==want.length)return false
  for(const key of keys) {
    const d=Object.getOwnPropertyDescriptor(wire,key)
    if(!d?.enumerable||!Object.hasOwn(d,'value')||!matches(d.value,want[key]))return false
  }
  return true
}

// The authenticated host reserves context.command and its transport IDs.
// Persist the returned request before sending. Keep that immutable reservation
// until acknowledgement, even when the transport retries on a later tick.
// A new action must be given a fresh host command. There is no local allocator.
export function intentCaptureRun(state,input,context,pending=null) {
  const check=eligibleCaptureRun(state,input,context)
  if(!check.ok)return check
  const refuse=(reason,field)=>({ok:false,next:state,events:[],reason,
    receipt:freeze({field,usable:false})})
  const {command,role,requestId,generation,planKey}=context
  if(context.phase!=='commit')return refuse('not_committed','context.phase')
  if(!natural(requestId))return refuse('invalid_request','context.requestId')
  if(!natural(generation))return refuse('invalid_request','context.generation')
  if(role!==input.route)return refuse('role_conflict','context.role')
  const acknowledged=command.revision!==state.revision
  const reply=Object.hasOwn(context,'reply')
  if(pending===null){
    if(reply)return refuse('missing_request','pending')
    if(acknowledged)return check
  }else{
    // After commit the saved command is authoritative, including the tick
    // at which its event was first accepted. A later retry may advance time.
    const original=acknowledged?state.runs.find(r=>r.command.id===command.id).command:command
    const key={requestId,generation,role,planKey,command:original}
    if(!matches(pending,key))return refuse('request_conflict','pending')
    if(reply)return receiveCaptureRun(state,input,context)
    if(acknowledged)return check
  }
  const request=snapshot({requestId,generation,role,planKey,command})
  return freeze({ok:true,next:state,events:freeze([]),receipt:null,reason:null,
    send:pending===null,request})
}
