import {eligibleDescribeAction,scopedActionRequest} from '../owner/eligible.js'
import {receiveDescribeAction} from './receive.js'

// Save action, pending, completed and the optional refused journal together.
// Only dispatch=true submits next.pending. A local guard can dismiss a prompt
// while the original request is still in flight. The host supplies the trusted
// resolution context and the correlated reply when the owner responds.
const own = (value,key) => Object.hasOwn(value,key)
const natural = value => Number.isSafeInteger(value) && value >= 0
const id = value => typeof value === 'string' && value.length > 0 &&
  value.trim() === value && !/[\r\n]/.test(value)

function record(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const parent = Object.getPrototypeOf(value)
  if (parent !== null && Object.getPrototypeOf(parent) !== null) return false
  return Reflect.ownKeys(value).every(key => {
    const field = Object.getOwnPropertyDescriptor(value,key)
    return typeof key === 'string' && field.enumerable && own(field,'value')
  })
}

function list(value,check) {
  if (!Array.isArray(value) || Reflect.ownKeys(value).length !== value.length+1) return false
  for (let index = 0; index < value.length; index++) {
    const field = Object.getOwnPropertyDescriptor(value,index)
    if (!field?.enumerable || !own(field,'value') || !check(field.value)) return false
  }
  return true
}

function operation(input,context,revision) {
  const {requestId,generation,role,planKey,edge,phase,mode,binding} = context
  const request = {requestId,generation,role,planKey,revision,edge,phase,mode,binding,
    input:{...input,bindings:input.bindings.slice()}}
  if (mode === 'assisted') request.assistMs = context.assistMs
  return request
}

// Guard changes never change the identity of an outstanding operation.
function sameRequest(saved,input,context) {
  const action = saved.input
  return saved.requestId === context.requestId && saved.generation === context.generation &&
    saved.role === context.role && saved.planKey === context.planKey &&
    saved.edge === context.edge && saved.phase === context.phase &&
    saved.mode === context.mode && saved.binding === context.binding &&
    (saved.mode !== 'assisted' || saved.assistMs === context.assistMs) &&
    record(input) && Object.keys(input).every(key =>
      ['key','actor','hint','bindings','cost','blocked','cue','cancel'].includes(key)) &&
    ['key','actor','hint','cost','cue','cancel'].every(key => action[key] === input[key]) &&
    (action.blocked ?? null) === (input.blocked ?? null) &&
    list(input.bindings,id) && action.bindings.length === input.bindings.length &&
    action.bindings.every((binding,index) => binding === input.bindings[index])
}

function validWorld(value) {
  if (!id(value)) return false
  try {
    const parts = JSON.parse(value)
    if (!Array.isArray(parts) || parts.length !== 4) return false
    const [generator,seed,family,version] = parts
    return id(generator) && id(seed) && seed.length <= 80 && family === 'world' &&
      version === 1 && JSON.stringify(parts) === value
  } catch {
    return false
  }
}

function validRequest(request) {
  if (!record(request) || !natural(request.requestId) || !natural(request.generation) ||
      !natural(request.revision) || !id(request.role) || !id(request.edge) ||
      !validWorld(request.planKey) || !id(request.binding) || !['press','exit'].includes(request.phase) ||
      !['hold','tap','toggle','assisted'].includes(request.mode) ||
      (request.mode === 'assisted' && (!natural(request.assistMs) || request.assistMs > 5000))) return false
  const input = request.input
  return record(input) && ['key','actor','hint','cue','cancel'].every(key => id(input[key])) &&
    Number.isInteger(input.cost) && input.cost >= -2147483648 && input.cost <= 2147483647 &&
    list(input.bindings,id) && input.bindings.length > 0 &&
    input.bindings.every((key,index) => input.bindings.indexOf(key) === index && key !== input.cancel) &&
    (request.phase === 'press' ? input.bindings.includes(request.binding) &&
      (input.blocked ?? null) === null : input.cancel === request.binding) &&
    sameRequest(request,input,request)
}

function signature(request) {
  const {planKey,edge,phase,mode,binding,input} = request
  return JSON.stringify([planKey,edge,phase,mode,mode === 'assisted' ? request.assistMs : null,
    binding,input.key,input.actor,input.hint,input.bindings,input.cost,input.blocked ?? null,
    input.cue,input.cancel])
}

function validCompletion(entry,action) {
  if (!record(entry) || !validRequest(entry.request) || !record(entry.receipt)) return false
  const {request,receipt} = entry
  const {input,edge,planKey,mode,binding} = request
  return action.planKey === planKey && request.revision < action.revision &&
    record(action.acceptedEdges) && own(action.acceptedEdges,edge) &&
    action.acceptedEdges[edge] === signature(request) && Object.keys(receipt).length === 12 &&
    receipt.remainingMs === 0 && receipt.planKey === planKey && receipt.edge === edge &&
    receipt.mode === mode && receipt.binding === binding && receipt.icon === input.cue &&
    (receipt.audio === null || receipt.audio === input.cue) &&
    ['key','actor','hint','cancel','cost'].every(key => receipt[key] === input[key])
}

// Only owner denials with a stable contract field can end a pending request.
// Transport errors and malformed local input remain retryable.
function denial(reason,field) {
  switch (reason) {
    case 'hidden_layer': return field === 'context.layer'
    case 'captured_input': return field === 'context.capture'
    case 'remap_cancelled': return field === 'context.remap'
    case 'binding_conflict':
      return ['context.remap','input.bindings','context.binding'].includes(field)
    case 'focus_changed': return field === 'input.actor'
    case 'busy':
    case 'unavailable':
    case 'locked':
    case 'insufficient': return field === 'input.blocked'
    case 'no_focus': return field === 'state.activePrompt' || field === 'state.returnFocus'
    case 'prompt_conflict': return ['input.key','input.actor','input.cancel'].includes(field)
    default: return false
  }
}

function validRefusal(entry,action) {
  return record(entry) && validRequest(entry.request) && record(entry.receipt) &&
    Object.keys(entry.receipt).length === 1 && denial(entry.reason,entry.receipt.field) &&
    entry.request.revision <= action.revision &&
    (!own(action,'planKey') || entry.request.planKey === action.planKey)
}

// A first refusal leaves the owner action untouched. Its saved request still
// binds this journal to the exact world, including on older unkeyed saves.
// Read this only after validating the entries and their data descriptors.
function journalWorld(state) {
  return state.action.planKey ?? state.refused?.[0]?.request.planKey ?? state.pending?.planKey
}

function validClient(state) {
  if (!record(state) || !record(state.action) || !natural(state.action.revision) ||
      !list(state.completed,entry => validCompletion(entry,state.action)) ||
      (own(state,'refused') && !list(state.refused,entry => validRefusal(entry,state.action)))) return false
  const pending = state.pending
  if (pending !== null && !validRequest(pending)) return false
  const planKey = journalWorld(state)
  const ids = Object.create(null)
  const edges = Object.create(null)
  for (const {request} of state.completed) {
    const identity = JSON.stringify([request.generation,request.requestId])
    if (own(ids,identity) || own(edges,request.edge)) return false
    ids[identity] = true
    edges[request.edge] = true
  }
  for (const {request} of state.refused ?? []) {
    const identity = JSON.stringify([request.generation,request.requestId])
    if (request.planKey !== planKey || own(ids,identity)) return false
    ids[identity] = true
  }
  return pending === null || (pending.revision === state.action.revision &&
    pending.planKey === planKey && (!own(state.action,'planKey') || pending.planKey === state.action.planKey) &&
    !own(ids,JSON.stringify([pending.generation,pending.requestId])) &&
    !own(edges,pending.edge) && !own(state.action.acceptedEdges ?? {},pending.edge))
}

function sameIdentity(request,context) {
  return request.requestId === context.requestId && request.generation === context.generation
}

function targetMatches(action,input,context,completed) {
  if (context.phase === 'exit') {
    const active = completed.find(entry => entry.request.edge === action.activePrompt?.edge)
    return !active || active.request.role === context.role
  }
  const scoped = scopedActionRequest(input,context)
  if (!Array.isArray(scoped.candidates)) return false
  const targets = scoped.candidates.filter(row => row.eligible === true && row.actor === input.actor)
  return targets.length === 1 && targets[0].role === context.role
}

// The receiver validates the envelope but returns a local denial before it
// compares reply.data. Verify the full refusal separately, including the
// unchanged owner history and the exact focus recovery. Never trust a reason
// or a field alone to release the correlation.
function exactData(actual,expected) {
  const pairs = [[actual,expected]]
  while (pairs.length) {
    const [a,b] = pairs.pop()
    if (b === null || typeof b !== 'object') {
      if (a !== b || !(b === null || typeof b === 'boolean' ||
          typeof b === 'string' || Number.isFinite(b))) return false
      continue
    }
    if (Array.isArray(b)) {
      if (!Array.isArray(a) || a.length !== b.length || !list(a,() => true)) return false
    } else if (!record(a) || !record(b)) return false
    const keys = Object.keys(b)
    if (Object.keys(a).length !== keys.length) return false
    for (const key of keys) {
      if (!own(a,key)) return false
      pairs.push([a[key],b[key]])
    }
  }
  return true
}

function replayEnvelope(request,reply,fail) {
  if (!record(reply) || reply.id !== request.requestId) return fail('stale_reply','reply.id')
  if (reply.generation !== request.generation) return fail('stale_reply','reply.generation')
  if (reply.planKey !== request.planKey) return fail('world_conflict','reply.planKey')
  if (reply.role !== request.role) return fail('role_conflict','reply.role')
  if (reply.schema !== 1) return fail('version_conflict','reply.schema')
  return null
}

export function intentDescribeAction(state,input,context) {
  const fail = (reason,field) => ({ok:false,next:state,events:[],reason,
    receipt:Object.freeze({field}),dispatch:false})
  if (!validClient(state)) return fail('invalid_state','state')
  if (!record(context)) return fail('invalid_context','context')
  if (!natural(context.requestId)) return fail('invalid_request','context.requestId')
  if (!natural(context.generation)) return fail('invalid_request','context.generation')
  if (!id(context.role)) return fail('invalid_role','context.role')
  const {action,pending,completed,refused = []} = state
  const old = completed.find(entry => sameIdentity(entry.request,context))
  const rejected = refused.find(entry => sameIdentity(entry.request,context))
  const prior = old ?? rejected
  if (prior && !sameRequest(prior.request,input,context))
    return fail('request_conflict','context.requestId')
  if (!prior && pending && !sameIdentity(pending,context))
    return fail('pending_request','context.requestId')
  if (!prior && pending && !sameRequest(pending,input,context))
    return fail('request_conflict','context.requestId')
  if (!prior && completed.some(entry => entry.request.edge === context.edge))
    return fail('edge_conflict','context.edge')
  if (prior && own(context,'reply')) {
    const error = replayEnvelope(prior.request,context.reply,fail)
    if (error) return error
  }
  if (rejected) return fail(rejected.reason,rejected.receipt.field)
  // The contract checks keyed actions. Before the first acceptance, enforce
  // the same boundary from the refusal journal without altering owner state.
  if (!own(action,'planKey') && refused.length && validWorld(context.planKey) &&
      context.planKey !== journalWorld(state)) return fail('world_conflict','context.planKey')
  const local = eligibleDescribeAction(action,input,context)
  const wrap = (result,next,dispatch = false) => ({ok:result.ok,next,events:[],
    reason:result.reason,receipt:result.receipt,dispatch})
  if (old) {
    if (!local.ok) return wrap(local,state)
    return wrap({...local,receipt:Object.freeze({...old.receipt})},state)
  }
  if (pending && own(context,'reply')) {
    const request = scopedActionRequest(input,context)
    const received = receiveDescribeAction(action,input,{...request,describeAction:eligibleDescribeAction})
    if (!received.ok) {
      if (local.ok || !denial(local.reason,local.receipt.field) ||
          received.reason !== local.reason || received.receipt.field !== local.receipt.field)
        return {...received,next:state,dispatch:false}
      if (!exactData(context.reply.data,local)) return fail('invalid_reply','reply.data')
      const entry = {request:pending,reason:received.reason,receipt:received.receipt}
      const next = {...state,action:received.next,pending:null,refused:[...refused,entry]}
      return {...received,next,dispatch:false}
    }
    if (!local.ok || local.receipt.remainingMs > 0 || local.next === action)
      return fail('unexpected_reply','context.reply')
    if (!targetMatches(action,input,context,completed)) return fail('role_conflict','context.role')
    const entry = {request:pending,receipt:received.receipt}
    const next = {...state,action:received.next,pending:null,completed:[...completed,entry]}
    return {...received,next,dispatch:false}
  }
  if (!local.ok) {
    // A local guard owns focus only. Keep the original operation until a
    // matching, fully verified owner result is available.
    return wrap(local,local.next === action ? state : {...state,action:local.next})
  }
  if (!targetMatches(action,input,context,completed)) return fail('role_conflict','context.role')
  if (context.phase === 'inspect' || local.receipt.remainingMs > 0) {
    if (own(context,'reply')) return fail('unexpected_reply','context.reply')
    return wrap(local,state)
  }
  // An imported owner history may predate the client journal.
  if (local.next === action) return wrap(local,state)
  if (pending) return wrap(local,state)
  if (own(context,'reply')) return fail('unexpected_reply','context.reply')
  const request = operation(input,context,action.revision)
  return wrap(local,{...state,pending:request},true)
}
