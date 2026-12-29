import {applyCommand} from '../contract.js'
import {presentApplyCommand} from './present.js'

const recordBase = Object.getPrototypeOf({})
const id = value => typeof value === 'string' && value.length > 0

function data(value,key) {
  const field = Object.getOwnPropertyDescriptor(value,key)
  return field?.enumerable && Object.hasOwn(field,'value')
}

function record(value,keys) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    Object.getPrototypeOf(value) === recordBase && Reflect.ownKeys(value).length === keys.length &&
    keys.every(key => data(value,key))
}

function session(value) {
  return record(value,['generation','invite','connection']) &&
    Number.isInteger(value.generation) && value.generation >= 0 && value.generation <= 4294967295 &&
    (value.invite === null || id(value.invite)) && id(value.connection)
}

function cancel(reason,field,recovery,text) {
  return {
    ok:false,reason,receipt:{field,recovery},events:[],ui:'reset',pending:false,
    status:'cancelled',pack:null,text
  }
}

// state is the independently reopened, authoritative world save. The caller
// retains the original command and its session alongside the pending UI.
// Supply fresh authority and the current session on every open. A replacement
// session must explicitly rebind a retry after dismissing the old request.
// Never pass a speculative packet's next as the durable source.
export function syncApplyCommand(state,input,context) {
  if (!record(context,['authority','session','pending']) || !session(context.pending) ||
      (context.session !== null && !session(context.session))) {
    return cancel('invalid_context','context','rejoin','Cannot restore this request. Rejoin to refresh the pack.')
  }
  const {authority,session:active,pending} = context
  const local = {input,authority,session:active,pending}
  // The presentation owner handles disconnect and invite replacement before
  // looking at a packet. No command is evaluated under a superseded session.
  if (active === null || active.generation !== pending.generation ||
      active.invite !== pending.invite || active.connection !== pending.connection) {
    return presentApplyCommand(state,null,local)
  }
  if (!authority || typeof authority !== 'object' || !data(authority,'connection') ||
      authority.connection !== active.connection) {
    return cancel('session_conflict','context.authority.connection','rejoin',
      'Connection changed. Rejoin to refresh the pack.')
  }
  if (!input || typeof input !== 'object' || !data(input,'id') || !id(input.id)) {
    return cancel('invalid_command','input.id','correct_request','Cannot restore a request without an ID.')
  }
  if (!state || typeof state !== 'object' || !data(state,'schema') || state.schema !== 1) {
    return cancel('unsupported_version','state.schema','reload_matching_world',
      'Load the matching world to restore this request.')
  }

  // Re-evaluate against the save, including its full historical registry.
  // A fresh transfer is only a proposal. Losing it before persistence must
  // never produce a success message, a grant debit or an outgoing event.
  const result = applyCommand(state,input,authority)
  if (result.ok && (result.next !== state || result.events.length !== 0)) {
    return cancel('not_committed','state.committed','retry_request',
      'Transfer was not saved. Retry the request to take this item.')
  }
  // Reads, refusals and exact historical retries leave the save untouched.
  // Rebuild the packet locally so no cached result can supply inventory,
  // authority or an acknowledgement. The presenter validates it again.
  const packet = {version:1,id:input.id,session:active,result}
  return presentApplyCommand(state,packet,local)
}
