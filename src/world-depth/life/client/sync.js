import { chooseRoutine } from '../contract.js'
import { presentChooseRoutine } from './present.js'

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  [Object.getPrototypeOf({}), null].includes(Object.getPrototypeOf(value))

// The owner reads ordinary data directly. Reject accessors, holes and cycles
// before passing a reopened snapshot or interrupted command to it.
function portable(value, parents = []) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true
  if (typeof value === 'number') return Number.isSafeInteger(value)
  const array = Array.isArray(value)
  if (array ? Object.getPrototypeOf(value) !== Object.getPrototypeOf([]) : !record(value)) return false
  if (parents.length >= 64 || parents.includes(value)) return false
  const keys = Object.keys(value)
  if (Reflect.ownKeys(value).length !== keys.length + (array ? 1 : 0)) return false
  if (array && keys.length !== value.length) return false
  parents.push(value)
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i]
    if (array && key !== String(i)) return false
    const descriptor = Object.getOwnPropertyDescriptor(value, key)
    if (!descriptor || !Object.hasOwn(descriptor, 'value') || !portable(descriptor.value, parents)) return false
  }
  parents.pop()
  return true
}

function same(left, right) {
  if (left === right) return true
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object') return false
  if (Array.isArray(left) !== Array.isArray(right)) return false
  const keys = Object.keys(left)
  return keys.length === Object.keys(right).length &&
    keys.every(key => Object.hasOwn(right, key) && same(left[key], right[key]))
}

// A null input reopens the active receipt for one bound resident. Only the
// host identity, binding and streaming generation come from the new consumer.
// An explicit command instead retries the exact outstanding transaction.
function resume(state, context) {
  if (!Array.isArray(state.routines) || !Array.isArray(state.history)) return null
  const active = state.routines.find(row => row?.resident === context.binding?.entity)
  if (!record(active) || !Number.isSafeInteger(active.revision) || active.revision < 1) return null
  const row = state.history[active.revision - 1]
  if (!record(row) || !record(row.input) || !same(row.receipt, active)) return null
  const { commandId, revision, actor, payer, planKey, resident, gameMs, weather, tier } = active
  const command = {
    id: commandId, kind: 'chooseRoutine', actor, payer, world: planKey,
    target: resident, revision: revision - 1, payload: row.input
  }
  return {
    input: row.input,
    context: { ...context, command, clock: { planKey, gameMs }, tier, weather }
  }
}

// The host atomically saves next and publishes events. A newly resolved
// command has a detached preview only. Supply the acknowledged snapshot and
// the local StreetActors/human pair to mount or remount the accepted body.
// No scene object, acknowledgement cache or mutable cursor enters the save.
export function syncChooseRoutine(state, input, context, actors, human) {
  const refuse = (reason, field) => ({ ok: false, next: state, events: [], reason, receipt: { field } })
  if (!record(state) || !portable(state)) return refuse('invalid_state', 'state')
  if (!record(context)) return refuse('invalid_context', 'context')
  if (Object.hasOwn(context, 'human')) return refuse('invalid_context', 'context.human')
  if (!portable(context)) return refuse('invalid_context', 'context')
  if (state.schema !== 1) return refuse('unknown_version', 'state.schema')
  if (context.binding?.schema !== 1) return refuse('unknown_version', 'context.binding.schema')
  if (context.binding.planKey !== state.planKey) return refuse('wrong_world', 'context.binding.planKey')
  if (context.phase !== 'commit') return refuse('invalid_phase', 'context.phase')
  if (context.authority !== 'host') return refuse('guest', 'context.authority')
  for (const key of ['actor', 'payer', 'owner']) {
    if (context[key] !== state[key]) return refuse('wrong_owner', 'context.' + key)
  }
  const tagged = [state, context, context.binding].some(item => Object.hasOwn(item, 'generation'))
  if (tagged && (!Number.isSafeInteger(state.generation) || state.generation < 0 ||
    context.generation !== state.generation ||
    (Object.hasOwn(context.binding, 'generation') && context.binding.generation !== state.generation))) {
    return refuse('stale_generation', 'context.generation')
  }
  const exchange = { ...context }
  delete exchange.lastReceipt
  let request = { input, context: exchange }
  if (input === null) {
    for (const key of ['command', 'clock', 'tier', 'weather']) {
      if (Object.hasOwn(exchange, key)) return refuse('invalid_context', 'context.' + key)
    }
    request = resume(state, exchange)
    if (!request) return refuse('missing_routine', 'state.routines')
  } else if (!record(input) || !portable(input)) {
    return refuse('invalid_input', 'input')
  }
  const result = chooseRoutine(state, request.input, request.context)
  if (!result.ok) return result
  if (Object.hasOwn(context, 'lastReceipt') && !same(context.lastReceipt, result.receipt)) {
    return refuse('receipt_mismatch', 'context.lastReceipt')
  }
  // Replaying a superseded command retains its historical receipt at the
  // owner. The presenter rejects it before it can replace the active body.
  const acknowledged = result.events.length === 0
  const view = acknowledged
    ? presentChooseRoutine(state, result, request.context, actors, human)
    : presentChooseRoutine(state, result, request.context)
  if (!view.ok) return view
  return { ...result, pose: view.pose }
}
