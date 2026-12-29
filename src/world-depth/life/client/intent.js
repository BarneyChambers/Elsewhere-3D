import { chooseRoutine } from '../contract.js'
import { receiveChooseRoutine } from './receive.js'

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  [Object.getPrototypeOf({}), null].includes(Object.getPrototypeOf(value))
const copy = value => JSON.parse(JSON.stringify(value))

// Requests can come from portable saves. Do not invoke accessors, flatten
// sparse lists or silently change a non-JSON value during the handoff.
function portable(value, path = []) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true
  if (typeof value === 'number') return Number.isSafeInteger(value)
  const array = Array.isArray(value)
  if (array ? Object.getPrototypeOf(value) !== Object.getPrototypeOf([]) : !record(value)) return false
  if (path.length >= 64 || path.includes(value)) return false
  const keys = Object.keys(value)
  if (Reflect.ownKeys(value).length !== keys.length + (array ? 1 : 0)) return false
  if (array && keys.length !== value.length) return false
  path.push(value)
  for (let index = 0; index < keys.length; index++) {
    const key = keys[index]
    if (array && key !== String(index)) return false
    const item = Object.getOwnPropertyDescriptor(value, key)
    if (!item || !Object.hasOwn(item, 'value') || !portable(item.value, path)) return false
  }
  path.pop()
  return true
}

function same(left, right) {
  if (left === right) return true
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object') return false
  if (Array.isArray(left) !== Array.isArray(right)) return false
  const keys = Object.keys(left)
  return keys.length === Object.keys(right).length && keys.every(key =>
    Object.hasOwn(right, key) && same(left[key], right[key]))
}

// Keep only the host's LIFE envelope. In particular no presentation handles,
// controls or interaction metadata travel with a saved pending command.
function envelope(context) {
  const { authority, actor, payer, owner, phase, tier, weather, clock, binding, command } = context
  const request = {
    authority, actor, payer, owner, phase, tier, weather,
    clock: { planKey: clock.planKey, gameMs: clock.gameMs },
    binding: { schema: binding.schema, planKey: binding.planKey, entity: binding.entity, role: binding.role },
    command: {
      id: command.id, kind: command.kind, actor: command.actor, payer: command.payer,
      world: command.world, target: command.target, revision: command.revision, payload: copy(command.payload)
    }
  }
  if (Object.hasOwn(context, 'generation')) request.generation = context.generation
  if (Object.hasOwn(binding, 'generation')) request.binding.generation = binding.generation
  return request
}

function queued(request, dispatch) {
  return {
    ok: true, events: [], reason: null, status: dispatch ? 'send' : 'waiting', dispatch,
    receipt: { commandId: request.command.id }, request
  }
}

function completed(status, receipt, pose, request) {
  // Only an owner-verified live routine may drive StreetActors.presentRoutine.
  // After publication the caller passes the unchanged owner result, its prior
  // snapshot and this detached envelope. A pending or superseded intention
  // cannot position a second actor or rewind the current one.
  const done = { ok: true, events: [], reason: null, status, dispatch: false, request: null, receipt, pose }
  if (pose) done.presentation = copy(request)
  return done
}

// The caller retains request separately from the authoritative LIFE snapshot.
// Pass it back as pending until the host supplies its response against that
// snapshot. Only dispatch=true asks the transport to send a command. A lost
// acknowledgement can also be recovered from the published owner history.
export function intentChooseRoutine(state, input, context, pending = null, response = null) {
  const refuse = (reason, field) => ({ ok: false, next: state, events: [], reason, receipt: { field } })
  if (!record(state) || !portable(state)) return refuse('invalid_state', 'state')
  if (!record(input) || !portable(input)) return refuse('invalid_input', 'input')
  if (!record(context)) return refuse('invalid_context', 'context')
  if (Object.hasOwn(context, 'human')) return refuse('invalid_context', 'context.human')
  if (!portable(context)) return refuse('invalid_context', 'context')
  if (context.phase !== 'commit') return refuse('invalid_phase', 'context.phase')
  if (pending !== null && (!record(pending) || !portable(pending) || !record(pending.command))) {
    return refuse('invalid_pending', 'pending')
  }
  if (response !== null && pending === null) return refuse('unexpected_response', 'response')
  if (pending !== null && pending.command.id !== context.command?.id) {
    return refuse('request_pending', 'context.command.id')
  }
  if (pending !== null && (!record(context.clock) || !record(context.binding) || !record(context.command) ||
    !record(context.command.payload) || !same(pending, envelope(context)) || !same(input, pending.command.payload))) {
    return refuse('id_conflict', 'context.command.id')
  }

  // The owner alone resolves legality and reservations. A local calculation
  // is disposable. Never expose its candidate state or events as a publication.
  const resolved = chooseRoutine(state, input, context)
  if (response !== null) {
    const received = receiveChooseRoutine(state, response, pending)
    if (!received.ok) return received
    return completed('acknowledged', received.receipt, received.pose, pending)
  }
  if (!resolved.ok) return resolved
  const request = envelope(context)
  const checked = receiveChooseRoutine(state, resolved, request)
  if (!checked.ok) {
    // An exact old command remains replayable after a newer routine. Its
    // receipt is useful to the sender but must never rewind the current rig.
    if (checked.reason === 'stale_routine' && resolved.events.length === 0) {
      return completed('historical', copy(resolved.receipt), null)
    }
    return checked
  }
  if (resolved.events.length === 0) return completed('reused', checked.receipt, checked.pose, request)
  return queued(request, pending === null)
}
