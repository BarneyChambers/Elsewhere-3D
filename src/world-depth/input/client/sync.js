import {describeAction} from '../contract.js'
import {scopedActionRequest} from '../owner/eligible.js'
import {presentDescribeAction} from './present.js'

// Durable recovery schema 1. Save detached copies of next, input, the original
// request and the returned receipt as lastReceipt. Keep the original source
// expectedRevision, filling an omitted revision from the source state.
// Remove BOTH reply and previousHeldMs. They belong to one live transition.
// For a waiting receipt, persist heldMs = assistMs - receipt.remainingMs.
// Unload can retain an earlier checkpoint even after calculating a later sample.
// For a completed press retain its actual heldMs and accepted edge history.
// Reopen those bytes with only lifecycle changed. A fresh advancing reply must
// supply previousHeldMs again, equal to the persisted checkpoint's heldMs.
// Never infer elapsed time or silently repair a malformed durable request.
const owns = (value, key) => Object.hasOwn(value, key)
const natural = value => Number.isSafeInteger(value) && value >= 0
const id = value => typeof value === 'string' && value.length > 0 &&
  value.trim() === value && !/[\r\n]/.test(value)

function record(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const parent = Object.getPrototypeOf(value)
  return parent === null || Object.getPrototypeOf(parent) === null
}

// Reject accessors, sparse arrays, non-JSON values and cycles before copying.
function data(value, parents = []) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true
  if (typeof value !== 'object') return Number.isFinite(value)
  if (parents.includes(value) || parents.length > 64) return false
  const array = Array.isArray(value)
  if (!array && !record(value)) return false
  const keys = Reflect.ownKeys(value)
  if (array && keys.length !== value.length + 1) return false
  const path = [...parents, value]
  for (const key of keys) {
    if (array && key === 'length') continue
    if (typeof key !== 'string') return false
    if (array && (!natural(Number(key)) || String(Number(key)) !== key || Number(key) >= value.length))
      return false
    const descriptor = Object.getOwnPropertyDescriptor(value, key)
    if (!descriptor.enumerable || !owns(descriptor, 'value') || !data(descriptor.value, path)) return false
  }
  return true
}

function copy(value) {
  return JSON.parse(JSON.stringify(value))
}

function refuse(state, reason, field) {
  return {
    ok: false, next: state, events: [], reason, receipt: Object.freeze({field}),
    view: {
      visible: false, available: false, status: 'denied',
      focus: Object.getOwnPropertyDescriptor(state ?? {}, 'focus')?.value ?? null,
      reason, field, text: reason, audio: null, panels: {}
    }
  }
}

function sameReceipt(saved, receipt) {
  if (!record(saved) || Object.keys(saved).length !== Object.keys(receipt).length) return false
  return Object.keys(receipt).every(key => owns(saved, key) && saved[key] === receipt[key])
}

function sameBindings(a, b) {
  return Array.isArray(a) && Array.isArray(b) && a.length === b.length &&
    a.every((key, index) => id(key) && key === b[index])
}

function collision(state, input) {
  if (input.bindings.includes(input.cancel)) return 'input.cancel'
  for (const [action, keys] of Object.entries(state.bindings)) {
    if (action !== input.key && Array.isArray(keys) && keys.some(binding => input.bindings.includes(binding)))
      return 'input.bindings'
  }
  return null
}

function targetMatches(scoped, input, role) {
  if (!Array.isArray(scoped.candidates)) return false
  const targets = scoped.candidates.filter(row => row.eligible && row.actor === input.actor)
  return targets.length === 1 && targets[0].role === role
}

// Check the envelope before a collision can close a matching prompt.
function bindingDenied(state, input, context, field) {
  const request = {...context, remap: 'conflict'}
  const scoped = scopedActionRequest(input, request)
  const local = describeAction(state, input, scoped)
  if (local.reason !== 'binding_conflict' || local.receipt.field !== 'context.remap')
    return refuse(state, local.reason ?? 'binding_conflict', local.receipt.field ?? field)
  const checked = presentDescribeAction(state, input, request)
  if (checked.reason !== 'binding_conflict') return checked
  const matching = targetMatches(scoped, input, context.role) && state.focus === input.actor
  return refuse(matching ? local.next : state, 'binding_conflict', field)
}

// A remap and its press are one proposal. Keep the old save for rollback.
function stageBinding(state, input, context) {
  const {key, bindings} = input
  if (!record(state.bindings) || !id(key) || !owns(state.bindings, key) ||
      !sameBindings(context.rebindFrom, state.bindings[key]) ||
      context.phase !== 'press' || context.expectedRevision !== state.revision)
    return refuse(state, 'binding_conflict', 'context.rebindFrom')
  if (!Array.isArray(bindings) || !bindings.length || !bindings.every(id) ||
      bindings.some((binding, index) => bindings.indexOf(binding) !== index))
    return refuse(state, 'invalid_binding', 'input.bindings')
  const field = collision(state, input)
  if (field) return bindingDenied(state, input, context, field)
  const local = describeAction(state, input, scopedActionRequest(input, context))
  if (!local.ok && !(local.reason === 'binding_conflict' && local.receipt.field === 'input.bindings'))
    return refuse(local.next, local.reason, local.receipt.field)
  return {ok: true, next: {...state, bindings: {...state.bindings, [key]: [...bindings]}}}
}

// An ordinary press may omit its revision. Both issue and receipt-only recovery
// bind that omission to the same validated source revision, including zero.
function denialReceipt(state, input, request, reason, field) {
  const {planKey, edge, requestId, generation, role, phase, mode, binding,
    assistMs, heldMs, layer, capture, remap, rebindFrom, expectedRevision} = request
  const {key, actor, hint, bindings, cost, blocked, cue, cancel} = input
  const intent = JSON.stringify([phase, mode, assistMs ?? null, heldMs ?? null,
    binding, key, actor, hint, bindings, cost, blocked ?? null, cue, cancel,
    layer, capture, remap, rebindFrom ?? null, expectedRevision ?? state.revision])
  return Object.freeze({denied: true, field, reason, planKey, edge, requestId,
    generation, role, revision: state.revision, focus: state.focus, intent})
}

const denialReasons = ['binding_conflict', 'remap_cancelled', 'hidden_layer',
  'captured_input', 'busy', 'locked', 'insufficient', 'unavailable', 'focus_changed']

// Re-evaluate the refusal using the saved bindings and the scoped owner.
// A denial receipt cannot grant focus authority over a newly opened prompt.
function localDenial(state, input, request) {
  if (request.phase !== 'press' || !natural(request.requestId) ||
      !natural(request.generation) || !id(request.role) || !id(request.edge) ||
      owns(state, 'activePrompt') || owns(state, 'returnFocus') ||
      (record(state.acceptedEdges) && owns(state.acceptedEdges, request.edge))) return null
  const scoped = scopedActionRequest(input, request)
  const local = describeAction(state, input, scoped)
  if (!local.ok && !denialReasons.includes(local.reason)) return null
  if (!targetMatches(scoped, input, request.role)) return null
  const editing = owns(request, 'rebindFrom')
  if (editing && (request.expectedRevision !== state.revision ||
      !owns(state.bindings, input.key) || !sameBindings(request.rebindFrom, state.bindings[input.key])))
    return null
  let reason = local.reason
  let field = local.receipt.field
  if (input.bindings.includes(input.cancel)) {
    reason = 'binding_conflict'
    field = 'input.cancel'
  } else if (editing && request.layer === 'world' && !request.capture && request.remap === 'ready') {
    const conflict = collision(state, input)
    if (conflict) {
      reason = 'binding_conflict'
      field = conflict
    } else {
      const staged = {...state, bindings: {...state.bindings, [input.key]: input.bindings}}
      const checked = describeAction(staged, input, scoped)
      if (checked.ok || !['binding_conflict', 'busy', 'locked', 'insufficient',
        'unavailable', 'focus_changed'].includes(checked.reason)) return null
      reason = checked.reason
      field = checked.receipt.field
    }
  }
  if (!reason || !field) return null
  return denialReceipt(state, input, request, reason, field)
}

function recoverDenial(state, input, request) {
  const invalid = () => refuse(state, 'invalid_receipt', 'context.lastReceipt')
  if (owns(request, 'reply') || owns(request, 'previousHeldMs')) return invalid()
  const receipt = localDenial(state, input, request)
  if (!receipt) return invalid()
  const saved = request.lastReceipt
  if (!sameReceipt(saved, receipt)) {
    // Revision 12 encoded an omitted ordinary revision as null in the intent.
    // Rebuild that exact older format from trusted fields. Its separate revision
    // and every other receipt field must still match the current refusal.
    if (owns(request, 'rebindFrom')) return invalid()
    const intent = JSON.parse(receipt.intent)
    intent[intent.length - 1] = null
    if (!sameReceipt(saved, {...receipt, intent: JSON.stringify(intent)})) return invalid()
  }
  return {...refuse(state, receipt.reason, receipt.field), receipt: Object.freeze(saved)}
}

// A verified assisted checkpoint can be cancelled locally after a lost reply.
function finishDenial(source, input, request, result, operation, verifiedWait = false) {
  const unchanged = {...result, next: source, view: {...result.view, focus: source.focus ?? null}}
  if (!denialReasons.includes(result.reason)) return operation === 'unload' ? unchanged : result
  if (!verifiedWait && (!owns(request, 'reply') || owns(request, 'lastReceipt'))) return unchanged
  if (owns(request, 'reply')) {
    const envelope = request.reply
    if (!record(envelope) || envelope.schema !== 1 || !record(envelope.data) ||
        Object.keys(envelope).length !== 6 || envelope.id !== request.requestId ||
        envelope.generation !== request.generation || envelope.role !== request.role ||
        envelope.planKey !== request.planKey) return unchanged
  }
  const next = result.next
  if (owns(source, 'activePrompt') && (source.focus !== input.actor ||
      source.activePrompt?.actor !== input.actor || source.activePrompt?.key !== input.key ||
      source.activePrompt?.cancel !== input.cancel || next.focus !== source.returnFocus)) return unchanged
  const receipt = localDenial(next, input, request)
  if (!receipt || receipt.reason !== result.reason || receipt.field !== result.receipt.field)
    return unchanged
  return {...refuse(next, result.reason, receipt.field), receipt}
}

function pendingPress(context) {
  return context.phase === 'press' && context.mode === 'assisted' &&
    record(context.lastReceipt) && natural(context.lastReceipt.remainingMs) &&
    context.lastReceipt.remainingMs > 0
}

// The owner receipt binds world, edge, actor, action, label, shortcut and cost.
// Bind the remaining request identity and both timing samples separately. Equal
// remaining durations do not identify the same physical hold. Keep the existing
// edit format and all committed owner receipts unchanged.
function waitingReceipt(input, context, receipt, heldMs) {
  const {rebindFrom, expectedRevision, requestId, generation, role, assistMs} = context
  const intent = JSON.stringify([rebindFrom ?? null, input.bindings, expectedRevision,
    requestId, generation, role, assistMs, heldMs, input.blocked ?? null])
  return Object.freeze(owns(context, 'rebindFrom')
    ? {...receipt, editIntent: intent}
    : {...receipt, waitIntent: intent})
}

// A checkpoint is read-only. Validate the historical sample against the owner
// before consulting current capture, layer or cancellation guards.
function checkWaiting(state, input, context, heldMs) {
  if (!pendingPress(context) || context.expectedRevision !== state.revision ||
      !natural(heldMs) || !natural(context.heldMs) || heldMs > context.heldMs ||
      (record(state.acceptedEdges) && owns(state.acceptedEdges, context.edge))) return null
  const request = scopedActionRequest(input, {...context, heldMs})
  const local = describeAction(state, input, request)
  if (!local.ok || local.next !== state || local.events.length || !local.receipt.remainingMs ||
      !sameReceipt(context.lastReceipt, waitingReceipt(input, context, local.receipt, heldMs))) return null
  return local
}

function recover(state, input, context, accepted) {
  const {lastReceipt, requestId, generation, role} = context
  if (!natural(requestId)) return refuse(state, 'stale_reply', 'reply.id')
  if (!natural(generation)) return refuse(state, 'stale_reply', 'reply.generation')
  if (!id(role)) return refuse(state, 'role_conflict', 'reply.role')
  if (!accepted && context.phase !== 'inspect')
    return refuse(state, 'invalid_receipt', 'context.lastReceipt')
  const local = describeAction(state, input, scopedActionRequest(input, context))
  if (!local.ok) return refuse(state, local.reason, local.receipt.field)
  if (local.events.length || local.next !== state || !sameReceipt(lastReceipt, local.receipt))
    return refuse(state, 'invalid_receipt', 'context.lastReceipt')
  return presentLocal(state, input, context, local)
}

function previousMatches(input, context, receipt) {
  const {previousHeldMs, heldMs, assistMs, lastReceipt} = context
  const previous = {...receipt, remainingMs: assistMs - previousHeldMs}
  return pendingPress(context) && natural(previousHeldMs) && natural(heldMs) &&
    previousHeldMs <= heldMs && previousHeldMs < assistMs &&
    sameReceipt(lastReceipt, waitingReceipt(input, context, previous, previousHeldMs))
}

function inactive(state, receipt, status) {
  return {
    ok: true, next: state, events: [], reason: null, receipt,
    view: {
      visible: false, available: false, status, focus: state.focus,
      text: '', panels: {}, audio: null
    }
  }
}

// The edge signature identifies a cancelled operation without accepting it.
function cancellation(state, request, proposal) {
  const {planKey, edge, requestId, generation, role} = request
  return Object.freeze({
    cancelled: true, planKey, edge, requestId, generation, role,
    revision: state.revision, signature: proposal.next.acceptedEdges[edge],
    rebindFrom: owns(request, 'rebindFrom') ? JSON.stringify(request.rebindFrom) : null,
    heldMs: request.heldMs ?? null
  })
}

function closeInterruptedExit(source, request, proposal, status) {
  const next = {...source, focus: proposal.next.focus}
  delete next.activePrompt
  delete next.returnFocus
  const receipt = Object.freeze({
    ...cancellation(source, request, proposal),
    promptEdge: source.activePrompt.edge, focus: next.focus,
    expectedRevision: source.revision
  })
  return inactive(next, receipt, status)
}

function recoverExit(state, input, request, status) {
  const invalid = () => refuse(state, 'invalid_receipt', 'context.lastReceipt')
  const saved = request.lastReceipt
  if (owns(request, 'rebindFrom') || !record(state.acceptedEdges) ||
      state.planKey !== request.planKey || saved.revision !== state.revision) return invalid()
  // Revision 6 saved the original open prompt. Migrate a validated copy.
  if (owns(state, 'activePrompt')) {
    if (owns(saved, 'promptEdge') || !owns(state, 'returnFocus')) return invalid()
    const local = describeAction(state, input, request)
    if (!local.ok || local.events.length || local.next.revision !== state.revision + 1 ||
        input.bindings.includes(input.cancel) ||
        !sameReceipt(saved, cancellation(state, request, local))) return invalid()
    return closeInterruptedExit(state, request, local, status)
  }
  if (owns(state, 'returnFocus') || !id(saved.promptEdge) ||
      !owns(state.acceptedEdges, saved.promptEdge) || saved.focus !== state.focus) return invalid()
  const activePrompt = {key: input.key, actor: input.actor, cancel: input.cancel, edge: saved.promptEdge}
  const open = {...state, activePrompt, focus: input.actor, returnFocus: state.focus}
  const local = describeAction(open, input, request)
  if (!local.ok || local.events.length || local.next.revision !== state.revision + 1 ||
      input.bindings.includes(input.cancel)) return invalid()
  const closed = closeInterruptedExit(open, request, local, status)
  // Preserve validated historical receipts with an omitted revision encoded as null.
  if (!sameReceipt(saved, closed.receipt) &&
      !sameReceipt(saved, {...closed.receipt, expectedRevision: null})) return invalid()
  return inactive(state, Object.freeze(saved), status)
}

function recoverCancellation(state, input, request, accepted, operation) {
  const invalid = () => refuse(state, 'invalid_receipt', 'context.lastReceipt')
  if (accepted || owns(request, 'reply') || owns(request, 'previousHeldMs') ||
      !natural(request.requestId) || !natural(request.generation) || !id(request.role) ||
      !['press', 'exit'].includes(request.phase) || request.layer !== 'world' ||
      request.capture !== false || request.remap !== 'ready') return invalid()
  const status = operation === 'unload' ? 'unloaded' : 'cancelled'
  if (request.phase === 'exit') return recoverExit(state, input, request, status)
  let working = state
  if (owns(request, 'rebindFrom')) {
    const staged = stageBinding(state, input, request)
    if (!staged.ok) return invalid()
    working = staged.next
  }
  const scoped = scopedActionRequest(input, request)
  const local = describeAction(working, input, scoped)
  if (!local.ok || local.next.revision !== state.revision + 1 ||
      input.bindings.includes(input.cancel)) return invalid()
  if (!targetMatches(scoped, input, request.role) ||
      local.events.length !== 1 || local.events[0].role !== request.role) return invalid()
  const receipt = cancellation(state, request, local)
  if (!sameReceipt(request.lastReceipt, receipt)) return invalid()
  return inactive(state, receipt, status)
}

// Both ordinary holds and remaps were waiting under ready guards. Historical
// validation must succeed even when the requested next operation is denial.
function resumeWaiting(source, action, request, advancing) {
  const invalid = () => refuse(source, 'invalid_receipt', 'context.lastReceipt')
  const editing = owns(request, 'rebindFrom')
  if (!pendingPress(request) || !natural(request.expectedRevision) ||
      !natural(request.requestId) || !natural(request.generation) || !id(request.role) ||
      !owns(request.lastReceipt, editing ? 'editIntent' : 'waitIntent')) return invalid()
  const heldMs = advancing ? request.previousHeldMs : request.heldMs
  const historical = {...request, layer: 'world', capture: false, remap: 'ready'}
  let working = source
  if (editing) {
    const staged = stageBinding(source, action, {...historical, heldMs})
    if (!staged.ok) return invalid()
    working = staged.next
  }
  const checked = checkWaiting(working, action, historical, heldMs)
  if (!checked || action.bindings.includes(action.cancel) ||
      !targetMatches(scopedActionRequest(action, historical), action, request.role)) return invalid()
  return {ok: true, next: working, local: checked}
}

function presentLocal(working, action, request, local) {
  const {requestId, generation, planKey, role} = request
  const reply = {id: requestId, generation, schema: 1, planKey, role, data: local}
  return presentDescribeAction(working, action, {...request, reply})
}

export function syncDescribeAction(state, input, context) {
  if (!record(state) || !data(state)) return refuse(state, 'invalid_state', 'state')
  if (!record(input) || !data(input)) return refuse(state, 'invalid_input', 'input')
  if (!record(context) || !data(context)) return refuse(state, 'invalid_reply', 'context.reply')
  const source = copy(state)
  const action = copy(input)
  const request = copy(context)
  const operation = owns(request, 'lifecycle') ? request.lifecycle : 'reload'
  if (!['reload', 'unload', 'reconnect'].includes(operation))
    return refuse(source, 'invalid_lifecycle', 'context.lifecycle')
  if (owns(request, 'controller') && typeof request.controller !== 'boolean')
    return refuse(source, 'invalid_controller', 'context.controller')
  if (owns(source, 'planKey') && source.planKey !== request.planKey)
    return refuse(source, 'world_conflict', 'reply.planKey')
  const accepted = request.phase !== 'inspect' && id(request.edge) &&
    record(source.acceptedEdges) && owns(source.acceptedEdges, request.edge)
  if (owns(request, 'expectedRevision')) {
    const revision = request.expectedRevision
    if (!natural(revision) || !natural(source.revision) || revision > source.revision ||
        (!accepted && revision !== source.revision))
      return refuse(source, 'revision_conflict', 'context.expectedRevision')
  }
  if (record(request.lastReceipt) && owns(request.lastReceipt, 'denied'))
    return recoverDenial(source, action, request)
  if (record(request.lastReceipt) && owns(request.lastReceipt, 'cancelled'))
    return recoverCancellation(source, action, request, accepted, operation)
  const advancing = owns(request, 'previousHeldMs')
  const hasReply = owns(request, 'reply')
  const hasReceipt = owns(request, 'lastReceipt')
  // A previous sample is meaningful only on a live, verified transition.
  // A durable record must use the sample belonging to its own lastReceipt.
  if (advancing && (!hasReply || !pendingPress(request)))
    return refuse(source, 'invalid_receipt', 'context.lastReceipt')
  let working = source
  let checkpoint = null
  let verified = null
  const editing = owns(request, 'rebindFrom') && !accepted
  if (!accepted && hasReceipt && (editing || request.phase === 'press')) {
    const resumed = resumeWaiting(source, action, request, advancing)
    if (!resumed.ok) return resumed
    working = resumed.next
    verified = resumed.local
    checkpoint = Object.freeze(request.lastReceipt)
  } else if (editing) {
    if (!hasReply) return refuse(source, 'invalid_reply', 'context.reply')
    if (request.layer === 'world' && request.capture === false && request.remap === 'ready') {
      const staged = stageBinding(source, action, request)
      if (!staged.ok) return finishDenial(source, action, request, staged, operation)
      working = staged.next
    }
  }
  let result
  if (hasReply) {
    result = presentDescribeAction(working, action, request)
  } else if (verified) {
    result = presentLocal(working, action, request, verified)
  } else if (hasReceipt) {
    result = recover(source, action, request, accepted)
  } else {
    return refuse(source, 'invalid_reply', 'context.reply')
  }
  if (!result.ok) {
    if (working !== source) result = {...result, next: {...result.next, bindings: source.bindings}}
    return finishDenial(source, action, request, result, operation, verified !== null)
  }
  const waiting = !accepted && request.mode === 'assisted' && request.phase === 'press' &&
    result.receipt.remainingMs > 0 && result.events.length === 0 &&
    result.next === working && working.revision === source.revision
  if (waiting && !owns(request, 'expectedRevision')) request.expectedRevision = source.revision
  const current = waiting ? waitingReceipt(action, request, result.receipt, request.heldMs) : result.receipt
  if (hasReceipt && !(advancing ? previousMatches(action, request, result.receipt) :
      sameReceipt(request.lastReceipt, current)))
    return refuse(source, 'invalid_receipt', 'context.lastReceipt')
  if (waiting) {
    // An unpublished advancement retains the preceding sample and old bindings.
    if (operation === 'unload') return inactive(source, checkpoint ?? current, 'unloaded')
    return {...result, next: source, receipt: current}
  }
  if (editing && (result.events.length !== 1 || result.next.revision !== source.revision + 1))
    return refuse(source, 'binding_conflict', 'context.rebindFrom')
  if (operation !== 'unload') return result
  const unpublished = !accepted && result.next.revision !== source.revision
  if (unpublished && request.phase === 'exit')
    return closeInterruptedExit(source, request, result, 'unloaded')
  const receipt = checkpoint ?? (unpublished ? cancellation(source, request, result) : result.receipt)
  return inactive(source, receipt, 'unloaded')
}
