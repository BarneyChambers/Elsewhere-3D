import {eligibleCaptureRun} from '../owner/eligible.js'
import {receiveCaptureRun} from './receive.js'

const natural=n=>Number.isSafeInteger(n)&&n>=0
const freeze=Object.freeze

function snapshot(value) {
  if(value===null||typeof value!=='object')return value
  if(Array.isArray(value))return freeze(value.map(snapshot))
  return freeze(Object.fromEntries(Object.entries(value).map(([key,item])=>[key,snapshot(item)])))
}

// Compare only own enumerable data. Pending entries can come from an older
// session, so neither getters nor additional wire fields are admissible.
function matches(wire,want) {
  if(want===null||typeof want!=='object')return wire===want
  const list=Array.isArray(want)
  if(!wire||typeof wire!=='object'||Array.isArray(wire)!==list||
    Object.getPrototypeOf(wire)!==Object.getPrototypeOf(want))return false
  const keys=Object.keys(want)
  if(Reflect.ownKeys(wire).length!==keys.length+Number(list)||list&&wire.length!==want.length)return false
  for(const key of keys) {
    const property=Object.getOwnPropertyDescriptor(wire,key)
    if(!property?.enumerable||!Object.hasOwn(property,'value')||!matches(property.value,want[key]))return false
  }
  return true
}

// The host owns context, including both IDs and the original event clocks.
// A host that advances its transport clocks must retain its initial request
// independently in context.originalRequest. Only reply comes from the wire.
// The outbox is always the candidate being checked, never the clock source.
function originalReservation(context,accepted) {
  const {command,role,requestId,generation,planKey,owner,epoch,gameMs}=context
  const reservation={requestId,generation,role,planKey,owner,epoch,gameMs,command}
  if(Object.hasOwn(context,'originalRequest')) {
    const original=context.originalRequest
    if(!natural(original?.command?.tick)||!natural(original?.gameMs))return null
    reservation.command={...command,tick:original.command.tick}
    reservation.gameMs=original.gameMs
    if(!matches(original,reservation))return null
  }
  // The contract verifies every saved command and receipt before this lookup.
  // Its runKey binds tick. The host must retain gameMs separately because the
  // accepted row stores no event clock in milliseconds.
  if(accepted&&!matches(reservation.command,accepted.command))return null
  return reservation
}

export function intentCaptureRun(state,input,context,pending=null) {
  const check=eligibleCaptureRun(state,input,context)
  if(!check.ok)return check
  const refuse=(reason,field)=>({ok:false,next:state,events:[],reason,
    receipt:freeze({field,usable:false})})
  const {command,role,requestId,generation}=context
  if(context.phase!=='commit')return refuse('not_committed','context.phase')
  if(!natural(requestId))return refuse('invalid_request','context.requestId')
  if(!natural(generation))return refuse('invalid_request','context.generation')
  if(role!==input.route)return refuse('role_conflict','context.role')
  const acknowledged=command.revision!==state.revision
  const reply=Object.hasOwn(context,'reply')
  if(pending===null) {
    if(reply)return refuse('missing_request','pending')
    if(acknowledged)return check
    if(Object.hasOwn(context,'originalRequest'))return refuse('missing_request','pending')
  }
  const accepted=acknowledged?state.runs.find(row=>row.command.id===command.id):null
  const reservation=originalReservation(context,accepted)
  if(!reservation||pending!==null&&!matches(pending,reservation))
    return refuse('request_conflict','pending')
  if(reply)return receiveCaptureRun(state,input,{...context,
    command:reservation.command,gameMs:reservation.gameMs})
  if(acknowledged)return check
  return freeze({ok:true,next:state,events:freeze([]),receipt:null,reason:null,
    send:pending===null,request:snapshot(reservation)})
}
