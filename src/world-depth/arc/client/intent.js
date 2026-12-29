import {moveChapter} from '../contract.js'
import {receiveMoveChapter} from './receive.js'

const own=Object.hasOwn
const record=x=>x!==null&&typeof x==='object'&&!Array.isArray(x)&&
  [Object.getPrototypeOf({}),null].includes(Object.getPrototypeOf(x))
const id=x=>typeof x==='string'&&x.length>0

function data(x,key) {
  const d=Object.getOwnPropertyDescriptor(x,key)
  return !!d?.enumerable&&own(d,'value')
}

function shape(x,keys) {
  return record(x)&&Reflect.ownKeys(x).length===keys.length&&keys.every(k=>data(x,k))
}

// The left side is a checked host packet. Never dereference an accessor on
// the restored side or silently discard extra fields from an imported packet.
function same(a,b) {
  if(a===null||typeof a!=='object')return a===b
  if(Array.isArray(a)) {
    return Array.isArray(b)&&Object.getPrototypeOf(b)===Object.getPrototypeOf([])&&
      b.length===a.length&&Reflect.ownKeys(b).length===a.length+1&&
      a.every((value,i)=>data(b,i)&&same(value,b[i]))
  }
  const keys=Object.keys(a)
  return shape(b,keys)&&keys.every(k=>same(a[k],b[k]))
}

function freeze(value) {
  if(value!==null&&typeof value==='object') {
    for(const child of Object.values(value))freeze(child)
    Object.freeze(value)
  }
  return value
}

const detached=value=>freeze(JSON.parse(JSON.stringify(value)))

function refusal(state,reason,field,pending) {
  const receipt=Object.freeze({field})
  const result={ok:false,next:state,events:Object.freeze([]),reason,receipt}
  if(pending!==null)result.pending=pending
  return Object.freeze(result)
}

// Keep the owner's recovery receipt intact. A failed refresh or an invalid
// acknowledgement cannot release the outstanding transport packet.
function retain(result,pending) {
  if(result.ok||pending===null)return result
  return Object.freeze({...result,pending})
}

function waiting(state,pending) {
  const receipt=Object.freeze({commandId:pending.context.command.id,status:'waiting'})
  return Object.freeze({ok:true,next:state,events:Object.freeze([]),reason:null,receipt,pending})
}

// Only switch takes a lead selection. Refresh and import use resume unless
// the host has retained an outstanding intention. No position, clock, title,
// journal, contact or reward is supplied by an interaction.
function validChoice(choice) {
  if(!record(choice)||!data(choice,'action'))return false
  const keys=choice.action==='switch'?['id','action','lead']:['id','action']
  return shape(choice,keys)&&id(choice.id)&&
    ['visit','recover','handover','switch','cut','resume'].includes(choice.action)&&
    (choice.action!=='switch'||id(choice.lead))
}

function operation(state,choice,route) {
  const {action}=choice
  const input={household:state.household,lead:action==='switch'?choice.lead:state.lead,
    chapter:action==='handover'?1:action==='cut'?2:state.chapter,
    base:action==='handover'?route.base:state.home.base,
    facts:state.facts,paused:state.paused}
  if(action!=='resume')input.next=action
  return input
}

function represents(choice,input) {
  return choice.action===(own(input,'next')?input.next:'resume')&&
    (choice.action!=='switch'||choice.lead===input.lead)
}

/**
 * Opt-in client boundary for a trusted ARC snapshot and host-issued context.
 * The host binds the command, including its payload and original revision.
 * Supply {id,action} or {id,action:'switch',lead}. Keep the returned pending
 * packet outside the save until the authenticated owner answers. Repeating
 * the call with that packet waits without issuing a second operation. The
 * fifth argument is the untrusted owner response to the original packet.
 *
 * A refusal during waiting carries the same packet. Restore the destination
 * and use that returned packet with the original verified host context.
 * Publish only the validated response and its effects together. A published
 * ID is read through ARC history, even after a later chapter cut. A lost
 * unpublished response can be recomputed from the original JSON snapshot.
 * Receipt.resume is the single home, vehicle, companion, job board and
 * free-roam projection. Existing runs need no client record or migration.
 */
export function intentMoveChapter(state,choice,context,pending=null,response=undefined) {
  const fail=(reason,field)=>refusal(state,reason,field,pending)
  if(!validChoice(choice))return fail('invalid_intent','choice')
  if(pending!==null) {
    if(!shape(pending,['choice','input','context'])||!validChoice(pending.choice))
      return fail('invalid_pending','pending')
    if(!same(choice,pending.choice))return fail('intent_pending','choice.id')
  } else if(response!==undefined)return fail('unexpected_result','result')

  // ARC checks the full grant, saved history, version, original command and
  // payload before the adapter reads any story fields. Inspect never issues
  // effects. Keep the original phase for the actual owner and its decoder.
  if(!record(context)||!data(context,'command')||!record(context.command)||
    !data(context.command,'payload')||!data(context.command,'id'))
    return fail('invalid_command','context.command')
  if(context.command.id!==choice.id)return fail('correlation_conflict','context.command.id')
  if(!data(context,'phase')||!['inspect','commit'].includes(context.phase))
    return fail('invalid_phase','context.phase')
  const keys=['actor','payer','owner','epoch','authority','phase','pair','clock','route','command']
  if(!shape(context,keys))return fail('invalid_context','context')
  const payload=context.command.payload
  const checked=moveChapter(state,payload,{...context,phase:'inspect'})
  if(!checked.ok)return retain(checked,pending)
  const historical=state.history.find(row=>row.id===choice.id)
  const input=historical?historical.input:operation(state,choice,context.route)
  if(!represents(choice,input)||!same(input,payload))return fail('payload_mismatch','context.command.payload')
  if(pending!==null) {
    if(!same(input,pending.input))return fail('pending_conflict','pending.input')
    if(!same(context,pending.context))return fail('pending_conflict','pending.context')
  }
  // A receipt from the save wins over any delayed transport response. ARC
  // has already authenticated the exact historical revision and payload.
  if(historical)return checked
  if(response!==undefined)return retain(receiveMoveChapter(state,input,context,response),pending)
  if(pending!==null)return waiting(state,pending)
  return waiting(state,detached({choice,input,context}))
}
