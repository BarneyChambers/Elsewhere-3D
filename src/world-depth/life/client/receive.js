import { chooseRoutine } from '../contract.js'
import { GENERATOR_ID } from '../../../../Elsewhere/src/revision.js'

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value) &&
  [Object.prototype, null].includes(Object.getPrototypeOf(value))

// Inspect descriptors before reading values. Arrays must be ordinary dense JSON arrays.
function data(value, path = new Set()) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true
  if (typeof value === 'number') return Number.isSafeInteger(value)
  const array = Array.isArray(value)
  if (array ? Object.getPrototypeOf(value) !== Array.prototype : !record(value)) return false
  if (path.has(value) || path.size >= 64) return false
  const keys = Object.keys(value)
  if (Reflect.ownKeys(value).length !== keys.length + (array ? 1 : 0)) return false
  if (array && keys.length !== value.length) return false
  path.add(value)
  for (let i = 0; i < keys.length; i++) {
    const key = keys[i]
    if (array && key !== String(i)) return false
    const descriptor = Object.getOwnPropertyDescriptor(value, key)
    if (!descriptor || !Object.hasOwn(descriptor, 'value') || !data(descriptor.value, path)) return false
  }
  path.delete(value)
  return true
}

function same(a, b) {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every(key => Object.hasOwn(b, key) && same(a[key], b[key]))
}

function worldKey(key) {
  if (typeof key !== 'string') return false
  try {
    const parts = JSON.parse(key)
    if (!Array.isArray(parts) || parts.length !== 4) return false
    const [generator, seed, kind, version] = parts
    return generator === GENERATOR_ID && typeof seed === 'string' &&
      seed.length >= 1 && seed.length <= 80 && seed.trim() === seed && !/[\r\n]/u.test(seed) &&
      kind === 'world' && version === 1 && JSON.stringify(parts) === key
  } catch {
    return false
  }
}

// Schema 1 exchanges without a streaming generation use the world binding and
// command revision. When a host supplies a generation it must match its snapshot.
function generationMatches(state, context, next) {
  const tagged = [state, context, context.binding, next].some(item => Object.hasOwn(item, 'generation'))
  if (!tagged) return true
  const generation = state.generation
  return Number.isSafeInteger(generation) && generation >= 0 && context.generation === generation &&
    next.generation === generation &&
    (!Object.hasOwn(context.binding, 'generation') || context.binding.generation === generation)
}

// This reader returns a detached pose for the presentation owner. It never
// receives a scene, installs an actor or publishes a transaction.
export function receiveChooseRoutine(state, result, context) {
  const refuse = (reason, field) => ({ ok: false, next: state, events: [], reason, receipt: { field } })
  if (!record(state) || !data(state)) return refuse('invalid_state', 'state')
  if (!record(context)) return refuse('invalid_context', 'context')
  if (Object.hasOwn(context, 'human')) return refuse('invalid_context', 'context.human')
  if (!data(context)) return refuse('invalid_context', 'context')
  if (!record(result) || !data(result)) return refuse('invalid_result', 'result')
  if (state.schema !== 1) return refuse('unknown_version', 'state.schema')
  if (context.binding?.schema !== 1) return refuse('unknown_version', 'context.binding.schema')
  if (result.next?.schema !== 1) return refuse('unknown_version', 'next.schema')
  if (!Array.isArray(result.events)) return refuse('invalid_result', 'events')
  for (let i = 0; i < result.events.length; i++) {
    if (result.events[i]?.version !== 1) return refuse('unknown_version', `events[${i}].version`)
  }
  const world = state.planKey
  if (!worldKey(world)) return refuse('wrong_world', 'state.planKey')
  if (context.binding.planKey !== world) return refuse('wrong_world', 'context.binding.planKey')
  if (context.clock?.planKey !== world) return refuse('wrong_world', 'context.clock.planKey')
  if (context.command?.world !== world) return refuse('wrong_world', 'context.command.world')
  if (result.next.planKey !== world) return refuse('wrong_world', 'next.planKey')
  if (!generationMatches(state, context, result.next)) return refuse('stale_generation', 'context.generation')
  if (context.phase !== 'commit') return refuse('invalid_phase', 'context.phase')
  const input = context.command.payload
  if (!record(input)) return refuse('invalid_input', 'context.command.payload')
  if (result.ok === true) {
    const receipt = result.receipt
    if (!record(receipt)) return refuse('invalid_result', 'receipt')
    if (receipt.planKey !== world) return refuse('wrong_world', 'receipt.planKey')
    if (receipt.resident !== context.binding.entity || receipt.resident !== input.resident) {
      return refuse('wrong_role', 'receipt.resident')
    }
    if (receipt.role !== context.binding.role) return refuse('wrong_role', 'receipt.role')
  }
  // Re-resolve with the owner to check the entire envelope, including historical
  // journeys, reservations, budgets and the event-free duplicate response.
  const resolved = chooseRoutine(state, input, context)
  if (!same(result, resolved)) return refuse('invalid_result', 'result')
  if (!resolved.ok) return resolved
  const active = resolved.next.routines.filter(item => item.resident === input.resident)
  if (active.length !== 1 || !same(active[0], resolved.receipt)) return refuse('stale_routine', 'receipt.revision')
  const receipt = JSON.parse(JSON.stringify(resolved.receipt))
  const { resident, role, wardrobe, tier, activity, place, door, socket, side, edge, elapsedMs, from, to, redirected } = receipt
  const motion = { travel: 'walk', return: 'walk', work: 'work', visit: 'visit', rest: 'sleep', recover: 'rest' }
  if (!Object.hasOwn(motion, activity)) return refuse('invalid_result', 'receipt.activity')
  const pose = {
    world, resident, role, wardrobe, visible: tier === 'near', activity, motion: motion[activity],
    place, door, socket, side, edge, elapsedMs, from, to, redirected
  }
  return { ok: true, events: [], reason: null, receipt, pose }
}
