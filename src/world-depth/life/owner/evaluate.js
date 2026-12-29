import { GENERATOR_ID } from '../../../../Elsewhere/src/revision.js'
import { eligibleChooseRoutine } from './eligible.js'
import { schemaChooseRoutine } from './schema.js'

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value)

// Copy plain saved data without invoking user accessors or freezing the caller.
// Nested arrays, places and history entries must belong to this evaluation too.
function snapshot(value, stack = new Set()) {
  if (value === null || ['string', 'boolean', 'number', 'undefined'].includes(typeof value)) return value
  const array = Array.isArray(value)
  if ((array && Object.getPrototypeOf(value) !== Array.prototype) ||
      (!array && (!record(value) || ![Object.prototype, null].includes(Object.getPrototypeOf(value)))) ||
      stack.has(value) || stack.size >= 64) throw Error('Invalid routine snapshot')
  stack.add(value)
  const rows = []
  for (const name of Object.keys(value)) {
    const field = Object.getOwnPropertyDescriptor(value, name)
    if (!Object.hasOwn(field, 'value') || (array && name !== String(rows.length))) {
      throw Error('Invalid routine field')
    }
    const item = snapshot(field.value, stack)
    rows.push(array ? item : [name, item])
  }
  if ((array && rows.length !== value.length) || Reflect.ownKeys(value).length !== rows.length + (array ? 1 : 0)) {
    throw Error('Invalid routine snapshot')
  }
  stack.delete(value)
  return Object.freeze(array ? rows : Object.fromEntries(rows))
}

// A commit-phase response is a candidate delta. Only the host may publish
// its next revision, reservations and event together. Inspection and retries
// keep the exact caller state and do not propose another event.
export function evaluateChooseRoutine(state, input, context, stage = 'resolved') {
  const refuse = (reason, field) => ({ ok: false, next: state, events: [], reason, receipt: { field } })
  let prior, request, host
  try { prior = snapshot(state) } catch { return refuse('invalid_state', 'state') }
  try { request = snapshot(input) } catch { return refuse('invalid_input', 'input') }
  try { host = snapshot(context) } catch { return refuse('invalid_context', 'context') }
  // A ranked host command must pass the same binding selection as commit.
  // Run it only on the frozen data above. Direct evaluation still receives a
  // resolved binding and keeps its original schema-1 checks and field paths.
  const restore = result => result.next === prior ? { ...result, next: state } : result
  const ranked = stage === 'order' ? eligibleChooseRoutine(prior, request, host) : null
  if (ranked && (ranked.ok || Array.isArray(host?.binding) ||
      [prior, host, host?.binding].some(row => record(row) && Object.hasOwn(row, 'generation')))) {
    return restore(ranked)
  }
  // Retained, untagged single bindings have their own refusal details.
  // Recover those details on failure without overriding a host rejection.
  if (!record(prior)) return refuse('invalid_state', 'state')
  if (!record(host) || host.authority !== 'host') return refuse('guest', 'context.authority')
  for (const name of ['actor', 'payer', 'owner']) {
    if (host[name] !== prior[name]) return refuse('wrong_owner', 'context.' + name)
  }
  if (prior.schema !== 1) return refuse('unknown_version', 'state.schema')
  if (typeof prior.planKey !== 'string' || !prior.planKey.startsWith('["' + GENERATOR_ID + '",')) {
    return refuse('wrong_world', 'state.planKey')
  }
  // CLOCK mode is distinct from activation policy. A retained game and
  // other populations continue through their existing owners.
  if (prior.mode !== 'explore' || host.mode !== prior.mode || host.clock?.mode !== prior.mode) {
    return refuse('wrong_mode', 'context.mode')
  }
  if (host.clock.policy !== 'exploration') return refuse('wrong_mode', 'context.clock.policy')
  if (Object.hasOwn(prior, 'generation') || Object.hasOwn(host, 'generation')) {
    if (!Number.isSafeInteger(prior.generation) || prior.generation < 0 || host.generation !== prior.generation) {
      return refuse('stale_generation', 'context.generation')
    }
  }
  if (record(host.binding) && Object.hasOwn(host.binding, 'generation') &&
      (prior.generation === undefined || host.binding.generation !== prior.generation)) {
    return refuse('stale_generation', 'context.binding.generation')
  }
  const resolved = schemaChooseRoutine(prior, request, host)
  return restore(ranked && resolved.ok ? ranked : resolved)
}
