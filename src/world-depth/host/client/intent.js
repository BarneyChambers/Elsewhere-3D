import {applyCommand} from '../contract.js'
import {receiveApplyCommand} from './receive.js'

const base = Object.getPrototypeOf({})
const id = value => typeof value === 'string' && value.length > 0
const uint = value => Number.isInteger(value) && value >= 0 && value <= 4294967295
const wide = value => Number.isSafeInteger(value) && value >= 0 ||
  typeof value === 'string' && /^[1-9][0-9]{15,19}$/.test(value) &&
  BigInt(value) > 9007199254740991n && BigInt(value) <= 18446744073709551615n

function data(value,key) {
  const field = Object.getOwnPropertyDescriptor(value,key)
  return field?.enumerable && Object.hasOwn(field,'value')
}

function record(value,keys) {
  return value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === base &&
    Reflect.ownKeys(value).length === keys.length && keys.every(key => data(value,key))
}

function seat(value) {
  return record(value,['generation','invite','connection']) && uint(value.generation) &&
    (value.invite === null || id(value.invite)) && id(value.connection)
}

function sameSeat(a,b) {
  return a.generation === b.generation && a.invite === b.invite && a.connection === b.connection
}

const commandKeys = ['id','actor','world','kind','target','revision','tick','payload']
const authorityKeys = ['mode','owner','epoch','connection','actor','payer','generator','binding','tick','gameMs']
const pendingKeys = ['input','session','mode','owner','epoch','gameMs','retry']
const contextKeys = ['authority','session','pending']
const actionKeys = ['type','id','target','revision','cargo','count']

function command(value) {
  return record(value,commandKeys) && record(value.payload,['payer','cargo','count'])
}

function pendingRequest(value) {
  if (!record(value,pendingKeys) || !seat(value.session) || !command(value.input) ||
      !['trusted-host','solo'].includes(value.mode) || !id(value.owner) || !uint(value.epoch) ||
      !wide(value.gameMs) || value.retry !== null && (!record(value.retry,['tick','gameMs']) ||
      !wide(value.retry.tick) || !wide(value.retry.gameMs))) return false
  const input = value.input
  return ['id','actor','world','target'].every(key => id(input[key])) &&
    ['pack.take','pack.inspect'].includes(input.kind) && uint(input.revision) && wide(input.tick) &&
    id(input.payload.payer) && id(input.payload.cargo) && uint(input.payload.count) &&
    input.payload.count >= 1 && input.payload.count <= 10000
}

function sameBody(a,b) {
  return ['actor','world','kind','target','revision'].every(key => a[key] === b[key]) &&
    ['payer','cargo','count'].every(key => a.payload[key] === b.payload[key])
}

function retain(input,session,authority) {
  return {
    input:{...input,payload:{...input.payload}},session:{...session},mode:authority.mode,
    owner:authority.owner,epoch:authority.epoch,gameMs:authority.gameMs,retry:null
  }
}

// These decisions follow the owner's validation of the command registry.
// A malformed snapshot or clock cannot establish the outcome of a request.
const definitive = [
  'id_conflict','wrong_target','stale_revision','wrong_cargo','not_eligible',
  'already_claimed','insufficient_stock','capacity','revision_overflow'
]

// The caller allocates a fresh world-scoped ID for each interaction or refresh.
// Imports carry the original command. Keep the returned pending record separately
// from the host save. Only send is outbound. A preflight never publishes its proposal.
// The trusted caller supplies the clock for the response being delivered and,
// after a missed commit, may supply a separately authenticated checkpoint.
export function intentApplyCommand(state,action,context) {
  const withCheckpoint = record(context,[...contextKeys,'checkpoint'])
  const validContext = withCheckpoint || record(context,contextKeys)
  const pending = validContext ? context.pending : null
  const refuse = (reason,field,recovery = 'correct_request',ui = 'keep') => ({
    ok:false,next:state,events:[],reason,receipt:{field,recovery},ui,
    pending:ui === 'reset' ? null : pending,send:null
  })
  const wait = () => ({ok:true,next:state,events:[],reason:null,receipt:null,ui:'keep',pending,send:null})
  const dispatch = (input,held) => ({
    ok:true,next:state,events:[],reason:null,receipt:null,ui:'pending',pending:held,
    send:{...input,payload:{...input.payload}}
  })
  if (!validContext) return refuse('invalid_context','context','rejoin')
  if (pending !== null && !pendingRequest(pending))
    return refuse('invalid_pending','context.pending','rejoin','reset')
  const {authority,session} = context
  if (session === null) return refuse('not_connected','context.session','rejoin','reset')
  if (!seat(session)) return refuse('invalid_context','context.session','rejoin')
  if (pending && !sameSeat(pending.session,session))
    return refuse('session_changed','context.pending','rejoin','reset')
  if (!record(authority,authorityKeys)) return refuse('invalid_context','context.authority','rejoin')
  if (session.connection !== authority.connection || authority.mode === 'solo' && session.invite !== null)
    return refuse('session_conflict','context.authority.connection','rejoin','reset')
  if (!state || typeof state !== 'object' || !data(state,'world')) return refuse('invalid_state','state')
  if (pending && (pending.owner !== authority.owner || pending.epoch !== authority.epoch ||
      pending.mode !== authority.mode || pending.input.actor !== authority.actor ||
      pending.input.payload.payer !== authority.payer || pending.input.world !== state.world))
    return refuse('session_changed','context.pending','rejoin','reset')
  if (!action || typeof action !== 'object' || !data(action,'type'))
    return refuse('invalid_intent','action')
  if (action.type === 'response') {
    if (!record(action,['type','packet'])) return refuse('invalid_intent','action')
    if (!pending) return refuse('no_pending','context.pending')
    const original = pending.input.tick === authority.tick && pending.gameMs === authority.gameMs
    const retry = pending.retry && pending.retry.tick === authority.tick && pending.retry.gameMs === authority.gameMs
    if (!original && !retry) return refuse('clock_conflict','context.authority.tick','resync_host')
    const input = original ? pending.input : {...pending.input,tick:pending.retry.tick}
    const receive = {input,authority,session,pending:pending.session}
    if (withCheckpoint) receive.checkpoint = context.checkpoint
    const result = receiveApplyCommand(state,action.packet,receive)
    return {...result,pending:result.ui === 'keep' ? pending : null,send:null}
  }
  if (withCheckpoint) return refuse('invalid_context','context.checkpoint')
  if (action.type === 'wait' || action.type === 'retry') {
    if (!record(action,['type'])) return refuse('invalid_intent','action')
    if (action.type === 'wait') return wait()
    if (!pending) return refuse('no_pending','context.pending')
    const input = {...pending.input,tick:authority.tick}
    const checked = applyCommand(state,input,authority)
    // Only a validated transfer replay returns the existing state without an
    // event. Resolve it even if both acknowledgements were lost. An inspection
    // has no committed receipt and still needs its own response.
    if (checked.ok && input.kind === 'pack.take' && checked.next === state && checked.events.length === 0)
      return {...checked,ui:'clear',pending:null,send:null}
    // Synchronisation may settle a lost refusal even after the one resend.
    // Preserve the complete owner receipt, including target resync data.
    if (!checked.ok && definitive.includes(checked.reason))
      return {...checked,ui:'clear',pending:null,send:null}
    if (pending.retry) return wait()
    if (!checked.ok) return {...checked,ui:'keep',pending,send:null}
    return dispatch(input,{...pending,retry:{tick:authority.tick,gameMs:authority.gameMs}})
  }
  let input
  if (action.type === 'import') {
    if (!record(action,['type','input']) || !command(action.input))
      return refuse('invalid_command','input')
    input = action.input
  } else if (action.type === 'interact' || action.type === 'refresh') {
    if (!record(action,actionKeys)) return refuse('invalid_intent','action')
    input = {
      id:action.id,actor:authority.actor,world:state.world,
      kind:action.type === 'refresh' ? 'pack.inspect' : 'pack.take',
      target:action.target,revision:action.revision,tick:authority.tick,
      payload:{payer:authority.payer,cargo:action.cargo,count:action.count}
    }
  } else return refuse('invalid_intent','action.type')
  if (pending) {
    if (pending.input.id !== input.id) return refuse('request_pending','context.pending')
    if (!sameBody(pending.input,input)) return refuse('id_conflict','input.id')
    return wait()
  }
  const checked = applyCommand(state,input,authority)
  if (!checked.ok) return {...checked,ui:'clear',pending:null,send:null}
  if (action.type !== 'import' && input.kind === 'pack.take' && checked.events.length === 0)
    return refuse('id_reused','input.id','correct_request','clear')
  // A replay can have an older command tick than the current transport clock.
  // Record the actual outgoing tick so delayed packets are checked consistently.
  if (input.tick !== authority.tick) input = {...input,tick:authority.tick}
  return dispatch(input,retain(input,session,authority))
}
