import {advanceCalendar} from '../contract.js'
import {receiveAdvanceCalendar} from './receive.js'

// The caller persists the returned request in its outbox before sending it.
// Keep that exact command across refreshes and imports until a verified reply.
// Context is the authenticated owner context without command. A fresh action
// uses the next reserved revision ID. A waiting action never spends admission.
const counter=value=>Number.isSafeInteger(value)&&value>=0||
  typeof value==='string'&&/^[1-9][0-9]{15,19}$/.test(value)&&
  BigInt(value)>BigInt(Number.MAX_SAFE_INTEGER)&&BigInt(value)<1n<<64n

function refusal(state,reason,field) {
  return {ok:false,next:state,events:[],reason,receipt:{field,previous:null}}
}

function commandFor(state,input) {
  if(!state||!counter(state.revision))return null
  return {
    id:'calendar-'+(BigInt(state.revision)+1n),
    actor:state.actor,
    payer:state.payer,
    world:state.planKey,
    kind:'advanceCalendar',
    target:state.target,
    revision:state.revision,
    tick:state.tick,
    payload:input
  }
}

// A successful inspection grants no effects. Only the owner response can
// supply a new save and events. An already published command has its original
// receipt even after another command or a checkpoint rotation.
export function intentAdvanceCalendar(state,input,context,pending=null,packet=null) {
  if(!context||typeof context!=='object'||Array.isArray(context)||
    context.phase!=='commit'||Object.hasOwn(context,'command')) {
    return refusal(state,'invalid_context','context')
  }
  if(packet!==null&&pending===null)return refusal(state,'missing_request','pending')
  const command=pending===null?commandFor(state,input):pending
  // The current outbox reserves exactly one identifier per revision.
  // A past command is resolved from its saved receipt below.
  if(pending!==null&&counter(state?.revision)&&command?.revision===state.revision&&
    command.id!=='calendar-'+(BigInt(state.revision)+1n)) {
    return refusal(state,'command_mismatch','pending.id')
  }
  const authenticated={...context,command}
  const inspection=advanceCalendar(state,input,{...authenticated,phase:'inspect'})
  if(!inspection.ok) {
    if(pending!==null&&inspection.reason==='payload_mismatch') {
      return refusal(state,'request_pending','pending.payload')
    }
    if(packet!==null)return receiveAdvanceCalendar(state,input,authenticated,packet)
    return inspection
  }
  if(packet!==null)return receiveAdvanceCalendar(state,input,authenticated,packet)
  if(pending!==null&&command.revision!==state.revision) {
    // Inspection has verified the original receipt against hot or cold history.
    return inspection
  }
  const request=JSON.parse(JSON.stringify(command))
  return {ok:true,events:[],reason:null,send:pending===null,request}
}
