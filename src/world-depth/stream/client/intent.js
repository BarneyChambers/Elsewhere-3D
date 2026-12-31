import {schemaSetResidency} from '../owner/schema.js'
import {receiveSetResidency} from './receive.js'

// One host-owned outbox per sector. Save pendingResidency together with the
// accepted snapshot. Dispatch its input and context against the snapshot
// without the outbox. A queued receipt permits dispatch. A waiting receipt
// only identifies the outstanding command. The host can resend the saved
// command after a lost response. Only a verified acknowledgement publishes
// owner effects. The host supplies a fresh opaque id for each new intention.
const plain = Object.getPrototypeOf({})
const list = Object.getPrototypeOf([])
const own = (value,key) => Object.hasOwn(value,key)
const record = value => value !== null && typeof value === 'object' &&
  !Array.isArray(value) && (Object.getPrototypeOf(value) === plain || Object.getPrototypeOf(value) === null)
const copy = value => JSON.parse(JSON.stringify(value))
const controls = ['pair','seed','id','payer','target','expectedRevision','phase','interactions',
  'approaches','skippedInteractive','mainThreadStalls','binding','plan','handle','frame','ground','reply']

// Avoid evaluating getters or serialising a caller's executable properties.
// The reply is deliberately passed untouched to the version-aware receiver.
function dataTree(value,ancestors = []) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean' || Number.isFinite(value)) return true
  const array = Array.isArray(value)
  if (array ? Object.getPrototypeOf(value) !== list : !record(value)) return false
  if (ancestors.includes(value)) return false
  const keys = Reflect.ownKeys(value)
  if (array && keys.length !== value.length + 1) return false
  ancestors.push(value)
  for (const key of keys) {
    if (array && key === 'length') continue
    if (typeof key !== 'string') return false
    if (array && (!Number.isInteger(Number(key)) || Number(key) < 0 || Number(key) >= value.length || String(Number(key)) !== key)) return false
    const d = Object.getOwnPropertyDescriptor(value,key)
    if (!d.enumerable || !own(d,'value') || !dataTree(d.value,ancestors)) return false
  }
  ancestors.pop()
  return true
}

function equal(a,b) {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every(k => own(b,k) && equal(a[k],b[k]))
}

function acceptedState(state) {
  const accepted = {...state}
  delete accepted.pendingResidency
  return accepted
}

// Recover the original operation when the same command is retried after
// another visit. A later release must not turn a prior retain into a request.
function previousCommand(state,id) {
  const journal = state.stream?.journal
  if (!Array.isArray(journal)) return null
  const index = journal.findIndex(row => row?.receipt?.id === id)
  if (index < 0) return null
  try {
    const row = JSON.parse(journal[index].payload)
    return Array.isArray(row) && row.length === 18 ? row : null
  } catch {
    return null
  }
}

// Handle and presentation observations are explicit. With only a desired
// population, reserve a new generation, retain the current one or close it.
// Graphics loss is explicitly signalled by phase 'lost'. The caller supplies
// the next epoch for a replacement, so a delayed mesh cannot be relabelled.
function operation(state,input,request,prior) {
  if (own(request,'phase')) return request.phase
  if (own(request,'handle')) return 'ready'
  if (own(request,'frame') || own(request,'ground')) return 'present'
  if (prior && ['request','retain','release'].includes(prior[3])) return prior[3]
  const consumers = Object.getOwnPropertyDescriptor(input,'consumers')?.value
  if (Array.isArray(consumers) && !consumers.length &&
      !request.interactions?.length && !request.approaches?.length) return 'release'
  const epoch = Object.getOwnPropertyDescriptor(input,'epoch')?.value
  if (!state.stream || (Number.isInteger(epoch) && epoch > state.stream.epoch)) return 'request'
  return 'retain'
}

function envelope(state,input,request) {
  const entering = state.stream?.status === 'released' && input.epoch > state.stream.epoch
  const role = request.binding?.role ?? (entering ? null : state.stream?.binding?.role ?? null)
  const context = {...request}
  // The current resolved plan is supplied afresh by the host on receipt.
  // It is neither part of the owner payload nor a serialisable save asset.
  delete context.plan
  return copy({planKey:state.planKey,requestId:request.expectedRevision + 1,
    generation:input.epoch,role,input,context})
}

function waiting(state,pending,status) {
  const receipt = {id:pending.context.id,requestId:pending.requestId,generation:pending.generation,
    phase:pending.context.phase,status}
  return {ok:true,next:copy({...state,pendingResidency:pending}),events:[],reason:null,receipt}
}

export function intentSetResidency(state,input,context) {
  const fail = (reason,field) => ({ok:false,next:state,events:[],reason,receipt:{field}})
  if (!record(state) || !dataTree(state)) return fail('invalid_state','state')
  if (!record(input)) return fail('invalid_input','input')
  if (!record(context)) return fail('invalid_context','context')
  const request = {}
  let reply
  for (const key of Reflect.ownKeys(context)) {
    if (!controls.includes(key)) return fail('unknown_field',typeof key === 'string' ? 'context.' + key : 'context')
    const d = Object.getOwnPropertyDescriptor(context,key)
    if (!d.enumerable || !own(d,'value')) return fail('invalid_context','context.' + key)
    if (key === 'reply') {
      reply = d.value
      continue
    }
    if (!dataTree(d.value)) return fail('invalid_context','context.' + key)
    request[key] = d.value
  }
  const supplied = own(context,'reply')
  const pending = state.pendingResidency
  const hasPending = own(state,'pendingResidency')
  if (hasPending && (!record(pending) || !record(pending.context) || !record(pending.input) ||
      pending.planKey !== state.planKey || pending.context.expectedRevision !== state.revision ||
      pending.requestId !== state.revision + 1 || pending.generation !== pending.input.epoch)) {
    return fail('invalid_state','state.pendingResidency')
  }
  const accepted = hasPending ? acceptedState(state) : state
  const prior = previousCommand(accepted,request.id)
  request.phase = operation(accepted,input,request,prior)
  const checked = schemaSetResidency(accepted,input,request)
  if (!checked.ok) return {...checked,next:state}
  // Inspect is local and cannot acquire a bundle or supersede a command.
  if (request.phase === 'inspect') {
    if (supplied) return fail('unexpected_field','context.reply')
    return {...checked,next:copy(state)}
  }
  // The owner journal binds the id to payer, target, revision, selection,
  // measurements and complete input. A committed retry has no new effects.
  if (prior) {
    if (supplied) return fail('stale_reply','reply.id')
    return {...checked,next:copy(state)}
  }
  const candidate = envelope(accepted,input,request)
  if (!hasPending) {
    if (supplied) return fail('stale_reply','reply.id')
    return waiting(accepted,candidate,'queued')
  }
  if (pending.context.id !== request.id) return fail('request_pending','context.id')
  if (!equal(candidate,pending)) return fail('command_conflict','context.id')
  if (!supplied) return waiting(accepted,pending,'waiting')
  const transport = {...request,requestId:pending.requestId,generation:pending.generation,role:pending.role,reply}
  const result = receiveSetResidency(accepted,pending.input,transport)
  if (!result.ok) return {...result,next:state}
  return result
}
