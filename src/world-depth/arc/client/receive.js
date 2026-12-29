import {moveChapter} from '../contract.js'

// The first three arguments are the trusted, unpublished host request.
// The fourth is its untrusted JSON result. Never install a received object.
// Reconstructing through the owner also checks the complete saved history,
// ID projection, settled clock, command binding and replay semantics.
const record=value=>value!==null&&typeof value==='object'&&!Array.isArray(value)&&
  [Object.getPrototypeOf({}),null].includes(Object.getPrototypeOf(value))

function data(value,key) {
  const descriptor=Object.getOwnPropertyDescriptor(value,key)
  return descriptor?.enumerable&&Object.hasOwn(descriptor,'value')
}

// Walk only the bounded shape supplied by the owner. Reject sparse arrays,
// getters, hidden fields, symbols and extra keys without reading their values.
function matches(expected,received) {
  if(expected===null||typeof expected!=='object')return expected===received
  if(Array.isArray(expected)) {
    if(!Array.isArray(received)||Object.getPrototypeOf(received)!==Object.getPrototypeOf([])||
      received.length!==expected.length||Reflect.ownKeys(received).length!==expected.length+1)return false
    return expected.every((item,i)=>data(received,i)&&matches(item,received[i]))
  }
  if(!record(received))return false
  const keys=Object.keys(expected)
  return Reflect.ownKeys(received).length===keys.length&&
    keys.every(key=>data(received,key)&&matches(expected[key],received[key]))
}

function envelope(value) {
  const keys=['ok','next','events','reason','receipt']
  return record(value)&&Reflect.ownKeys(value).length===keys.length&&keys.every(key=>data(value,key))
}

// A refusal is a recovery checkpoint. Only the trusted snapshot can supply
// a public return or a previous acknowledgement. No proposed scene is shown.
function recovery(state,expected,reason,field) {
  const previous=expected.ok?state.history.at(-1)?.receipt??null:expected.receipt.previous
  const publicReturn=expected.ok?state.publicReturn:expected.receipt.publicReturn
  const receipt=Object.freeze({field,previous:previous===null?null:JSON.parse(JSON.stringify(previous)),publicReturn})
  return Object.freeze({ok:false,next:state,events:Object.freeze([]),reason,receipt})
}

/**
 * Opt-in ARC boundary. Existing saves need no migration or new fields.
 * On success receipt.resume binds home, vehicle, companion, jobBoard,
 * freeRoam and the available contacts in one validated result. A replay
 * returns the historical receipt and current state without emitting effects.
 * The host publishes next and events together only after acceptance.
 */
export function receiveMoveChapter(state,input,context,result) {
  const expected=moveChapter(state,input,context)
  const fail=(reason,field)=>recovery(state,expected,reason,field)
  // Invalid local data never becomes a schema or history oracle for a peer.
  if(!expected.ok&&expected.reason==='invalid_state')return expected
  if(!envelope(result))return fail('invalid_result','result')
  if(!record(result.next)||!data(result.next,'schema'))return fail('invalid_result','result.next.schema')
  if(result.next.schema!==1)return fail('unknown_version','result.next.schema')
  if(!data(result.next,'planKey')||result.next.planKey!==state.planKey)
    return fail('wrong_world','result.next.planKey')
  if(!data(result.next,'epoch')||result.next.epoch!==state.epoch)
    return fail('wrong_epoch','result.next.epoch')
  if(result.ok!==expected.ok)return fail('result_conflict','result.ok')
  if(result.reason!==expected.reason)return fail('result_conflict','result.reason')
  if(expected.ok) {
    if(!record(result.receipt)||!data(result.receipt,'destination'))return fail('invalid_result','result.receipt.destination')
    if(!matches(expected.receipt.destination,result.receipt.destination))
      return fail('binding_conflict','result.receipt.destination')
    if(!data(result.receipt,'resume')||!matches(expected.receipt.resume,result.receipt.resume))
      return fail('resume_conflict','result.receipt.resume')
  }
  if(!matches(expected.receipt,result.receipt))return fail('receipt_conflict','result.receipt')
  if(!matches(expected.events,result.events))return fail('effects_conflict','result.events')
  if(!matches(expected.next,result.next))return fail('state_conflict','result.next')
  return expected
}
