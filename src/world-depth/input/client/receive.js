import {scopedActionRequest} from '../owner/eligible.js'

// Only the reply crosses the transport. The host supplies the accepted state,
// request identity, resolved role and trusted describeAction from ../contract.js.
// Keyboard, controller, map and world panels share the immutable receipt.
const record = value => value !== null && typeof value === 'object' &&
  [Object.prototype, null].includes(Object.getPrototypeOf(value))
const natural = value => Number.isSafeInteger(value) && value >= 0
const names = ['id', 'generation', 'schema', 'planKey', 'role', 'data']

function fields(value) {
  const keys = Reflect.ownKeys(value)
  return keys.every(k => typeof k === 'string' &&
    (Array.isArray(value) && k === 'length' ||
      (Object.hasOwn(Object.getOwnPropertyDescriptor(value, k), 'value') &&
       Object.prototype.propertyIsEnumerable.call(value, k))))
}

// Compare finite JSON without depending on insertion order or dropping extra
// fields during serialisation. The trusted owner's result bounds traversal.
function matches(actual, expected) {
  const stack = [[actual, expected]]
  while (stack.length) {
    const [a, b] = stack.pop()
    if (b === null || typeof b !== 'object') {
      if (a !== b || !(b === null || typeof b === 'boolean' ||
          typeof b === 'string' || Number.isFinite(b))) return false
      continue
    }
    if (Array.isArray(b)) {
      if (!Array.isArray(a) || a.length !== b.length || Object.keys(b).length !== b.length)
        return false
    } else if (!record(a) || !record(b)) return false
    const keys = Object.keys(b)
    if (!fields(a) || Object.keys(a).length !== keys.length) return false
    for (const k of keys) {
      if (!Object.hasOwn(a, k)) return false
      stack.push([a[k], b[k]])
    }
  }
  return true
}

// A denied remap closes the current prompt without accepting another edge.
// Use only the saved focus and bindings, never the proposed replacement.
function recoverFocus(state, input, request, role) {
  // A rejected edit owns only the matching prompt on a fresh press.
  // Retried edges, inspection and a different actor have no focus authority.
  if (!record(state) || !record(state.activePrompt) || !fields(input) ||
      !Object.hasOwn(state, 'returnFocus') || request.phase !== 'press' ||
      typeof request.edge !== 'string' || !request.edge.trim() ||
      state.planKey !== request.planKey || !record(state.acceptedEdges) ||
      !Object.hasOwn(state.acceptedEdges, state.activePrompt.edge) ||
      Object.hasOwn(state.acceptedEdges, request.edge) ||
      state.focus !== state.activePrompt.actor ||
      input.actor !== state.activePrompt.actor || input.key !== state.activePrompt.key ||
      !Array.isArray(request.candidates)) return state
  const targets = request.candidates.filter(c => c?.eligible === true && c.actor === input.actor)
  if (targets.length !== 1 || targets[0].role !== role) return state
  const next = {...state, focus: state.returnFocus}
  delete next.activePrompt
  delete next.returnFocus
  return next
}

export function receiveDescribeAction(state, input, context) {
  const refuse = (reason, field, actual) => ({
    ok: false, next: state, events: [], reason,
    receipt: Object.freeze(reason === 'version_conflict' ? {
      field, recovery: 'reload_matching_world', supportedSchema: 1,
      actualSchema: natural(actual) ? actual : null
    } : {field})
  })
  if (!record(context) || !record(context.reply) || !fields(context.reply))
    return refuse('invalid_reply', 'context.reply')
  const {reply, requestId, generation, role, describeAction, ...request} = context
  if (reply.schema !== 1) return refuse('version_conflict', 'reply.schema', reply.schema)
  if (!names.every(k => Object.hasOwn(reply, k)) || Object.keys(reply).length !== names.length ||
      !record(reply.data)) return refuse('invalid_reply', 'context.reply')
  if (!natural(requestId) || reply.id !== requestId) return refuse('stale_reply', 'reply.id')
  if (!natural(generation) || reply.generation !== generation)
    return refuse('stale_reply', 'reply.generation')
  if (typeof request.planKey !== 'string' || reply.planKey !== request.planKey ||
      (state?.planKey !== undefined && state.planKey !== request.planKey))
    return refuse('world_conflict', 'reply.planKey')
  if (typeof role !== 'string' || !role || role.trim() !== role || /[\r\n]/.test(role) ||
      reply.role !== role)
    return refuse('role_conflict', 'reply.role')
  if (typeof describeAction !== 'function') return refuse('missing_provider', 'context.describeAction')
  const scoped = scopedActionRequest(input, request)

  // An older peer can accept a shortcut that also dismisses the prompt.
  // Refuse primary and alternative overlaps before any command is exposed.
  if (record(input)) {
    const cancel = Object.getOwnPropertyDescriptor(input, 'cancel')?.value
    const bindings = Object.getOwnPropertyDescriptor(input, 'bindings')?.value
    if (typeof cancel === 'string' && Array.isArray(bindings) &&
        Object.keys(bindings).some(k => Object.getOwnPropertyDescriptor(bindings, k)?.value === cancel)) {
      const denied = refuse('binding_conflict', 'input.cancel')
      return {...denied, next: recoverFocus(state, input, scoped, role)}
    }
  }
  const local = describeAction(state, input, scoped)
  // Local capture and remap denials take precedence over a stale positive
  // reply. The owner restores the prior focus for a denied active prompt.
  if (!local.ok) return {...local, receipt: Object.freeze(local.receipt)}
  // Inspection, assisted holds and retries may have no event. Match the role
  // on the eligible candidate itself, even if an ineligible actor ID repeats.
  // Exit uses the saved prompt and can outlive removal of the actor.
  if (request.phase !== 'exit') {
    const targets = Array.isArray(scoped.candidates) ?
      scoped.candidates.filter(c => c?.eligible === true && c.actor === input.actor) : []
    if (targets.length !== 1 || targets[0].role !== role || local.events.some(e => e.role !== role))
      return refuse('role_conflict', 'reply.role')
  }

  if (!matches(reply.data, local)) {
    // A press acknowledgement may cross a reload. Verify its entire payload
    // against the accepted state and return the owner's event-free retry.
    const replay = request.phase === 'press' && !local.events.length &&
      Object.hasOwn(state.acceptedEdges ?? {}, request.edge) &&
      matches(reply.data, {...local, events: [
        {key: input.key, actor: input.actor, edge: request.edge, role}
      ]})
    if (!replay) return refuse('invalid_reply', 'reply.data')
  }
  return {...local, receipt: Object.freeze(local.receipt)}
}
