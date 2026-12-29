import { visibilityChooseRoutine } from './visibility.js'

const integer = value => Number.isSafeInteger(value) && value >= 0
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value)

// Compare the entire request, including clock, tier, payload and binding. A
// transaction ID by itself cannot identify a retry with a changed payload.
function same(a, b, depth = 0) {
  if (a === b) return true
  if (depth >= 64 || !a || !b || typeof a !== 'object' || typeof b !== 'object' ||
      Array.isArray(a) !== Array.isArray(b)) return false
  const keys = Object.keys(a)
  if (keys.length !== Object.keys(b).length) return false
  for (const key of keys) {
    const left = Object.getOwnPropertyDescriptor(a, key)
    const right = Object.getOwnPropertyDescriptor(b, key)
    if (!left || !right || !Object.hasOwn(left, 'value') || !Object.hasOwn(right, 'value') ||
        !same(left.value, right.value, depth + 1)) return false
  }
  return true
}

function waiting(status) {
  return { ok: false, status, events: [], reason: null, view: null, cosmetic: false }
}

function superseded() {
  return { ok: false, status: 'superseded', events: [], reason: 'superseded',
    receipt: { field: 'request' }, view: null, cosmetic: false }
}

function hidden() {
  return { ok: false, status: 'rejected', events: [], reason: 'hidden',
    receipt: { field: 'visibility' }, view: null, cosmetic: false }
}

// The caller retains the latest requested context alongside its authoritative
// snapshot. A published retry can still address the active routine even after
// commands for other residents have advanced the global revision.
function current(state, request, human) {
  const command = request.command
  const binding = request.binding
  if (!record(command) || !record(binding) || !integer(command.revision) ||
      !integer(state.revision) || !integer(state.generation) ||
      state.generation !== request.generation || request.generation !== human?.entry?.generation ||
      state.planKey !== human.entry.planKey || command.world !== state.planKey ||
      binding.planKey !== state.planKey || request.clock?.planKey !== state.planKey ||
      command.target !== human.entry.id || binding.entity !== command.target ||
      (Object.hasOwn(binding, 'generation') && binding.generation !== state.generation)) return false
  const installed = human.entry.routine
  if (installed && (installed.planKey !== state.planKey || installed.resident !== command.target ||
      !integer(installed.revision) || installed.revision > command.revision + 1 ||
      (installed.revision === command.revision + 1 && installed.commandId !== command.id))) return false
  if (command.revision === state.revision) return integer(command.revision + 1)
  if (command.revision > state.revision || !Array.isArray(state.routines)) return false
  const active = state.routines.find(row => row?.resident === command.target)
  return active?.commandId === command.id && active?.revision === command.revision + 1
}

// Cosmetic sampling is optional. A bad or exhausted frame budget never
// suppresses a validated position, a clip change, a refusal or a demotion.
function sample(paint) {
  if (paint === undefined || paint === null) return true
  if (!record(paint) || !integer(paint.frame) || !integer(paint.interval) || paint.interval === 0) return false
  if (paint.previous === null) return true
  return integer(paint.previous) && paint.frame >= paint.previous && paint.frame - paint.previous >= paint.interval
}

// Trusted renderer arguments: state is the current owner snapshot, request is
// the newest dispatched context, reply is {context,result} from the completed
// operation. Keep these separate while awaiting delivery. Null request and
// null reply mean idle. A superseded delivery leaves the installed view alone.
// Replace the projection on resolution or rejection. Only optional cosmetic
// work uses the frame budget. The host alone publishes chooseRoutine.next.
export function progressChooseRoutine(human, state, request, reply, reader, paint) {
  if (request === null) return reply === null ? waiting('idle') : superseded()
  if (!record(state) || !record(request)) return hidden()
  if (!current(state, request, human)) return superseded()
  if (reply === null) return waiting('pending')
  if (!record(reply) || !record(reply.context) || !record(reply.result)) return hidden()
  if (!same(request, reply.context)) return superseded()
  const view = visibilityChooseRoutine(human, state, reply.result, request, reader)
  if (!view.ok) {
    const rejection = { ok: false, status: 'rejected', events: [], reason: view.reason,
      receipt: { field: view.receipt.field }, view: null, cosmetic: false }
    if (view.action) rejection.action = { kind: view.action.kind }
    return rejection
  }
  return { ok: true, status: 'resolved', events: [], reason: null, view,
    cosmetic: Boolean(view.pose && view.placement) && sample(paint) }
}
