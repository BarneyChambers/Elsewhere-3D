import { secondaryChooseRoutine } from './secondary.js'

const id = value => typeof value === 'string' && value.length > 0 &&
  value.trim() === value && !/[\r\n]/.test(value)
const count = value => Number.isSafeInteger(value) && value >= 0

// Read only enumerable data properties. A stale UI object must never execute
// an accessor while reconciling a selection or deciding what to present.
function fields(value, names) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false
  const base = Object.getPrototypeOf(value)
  if (base !== null && base !== Object.getPrototypeOf({})) return false
  if (Reflect.ownKeys(value).length !== names.length) return false
  return names.every(name => {
    const d = Object.getOwnPropertyDescriptor(value, name)
    return d?.enumerable && Object.hasOwn(d, 'value')
  })
}

function list(rows, residents) {
  if (!Array.isArray(rows) || Object.getPrototypeOf(rows) !== Object.getPrototypeOf([]) ||
    rows.length > residents.length || Reflect.ownKeys(rows).length !== rows.length + 1) return false
  const ids = []
  for (let i = 0; i < rows.length; i++) {
    const d = Object.getOwnPropertyDescriptor(rows, String(i))
    if (!d?.enumerable || !Object.hasOwn(d, 'value')) return false
    const row = d.value
    if (!fields(row, ['resident', 'label', 'location']) || !id(row.resident) ||
      !id(row.label) || !id(row.location) || ids.includes(row.resident) ||
      !residents.some(person => person.resident === row.resident)) return false
    ids.push(row.resident)
  }
  return true
}

// The pending value is an opaque reference to a host command, never a
// dispatchable request. A regenerated view can keep the same resident while
// discarding a reference issued against an earlier streaming generation.
function pendingError(pending, resident) {
  if (pending === null) return false
  return !fields(pending, ['id', 'target', 'revision']) || !id(pending.id) ||
    !id(pending.target) || pending.target !== resident || !count(pending.revision)
}

// The current list is the complete selectable set, independent of its visible
// viewport. Its parent is the residents entry, represented by a null resident.
// Supply the original host snapshot and the acknowledged primary envelope.
// With five arguments this adapter is a detached, event-free reader. Only a
// post-publication renderer may additionally pass its StreetActors and human.
export function focusChooseRoutine(state, result, context, primary, view, actors = null, human = null) {
  const decision = secondaryChooseRoutine(state, result, context, primary)
  if (!decision.ok) return decision
  const refuse = (reason, field) => ({ ok: false, next: state, events: [], reason, receipt: { field } })
  if (!fields(view, ['world', 'generation', 'resident', 'pending', 'rows'])) {
    return refuse('invalid_focus', 'view')
  }
  if (view.world !== decision.pose.world) return refuse('wrong_world', 'view.world')
  const generation = state.generation ?? null
  if (generation === null ? view.generation !== null : !count(view.generation) || view.generation > generation) {
    return refuse('stale_generation', 'view.generation')
  }
  if (view.resident !== null && !id(view.resident)) return refuse('invalid_focus', 'view.resident')
  if (!list(view.rows, state.residents)) return refuse('invalid_focus', 'view.rows')
  if (pendingError(view.pending, view.resident)) return refuse('invalid_focus', 'view.pending')

  const index = view.rows.findIndex(row => row.resident === view.resident)
  const row = index < 0 ? null : view.rows[index]
  const removed = !row && view.resident !== null
  const pending = view.pending
  const retained = row && pending && generation === view.generation &&
    pending.revision === result.next.revision &&
    !result.next.history.some(item => item.receipt.commandId === pending.id)
  const focus = {
    world: view.world,
    generation,
    entry: row ? 'resident' : 'residents',
    resident: row?.resident ?? null,
    index: row ? index : null,
    label: row?.label ?? null,
    location: row?.location ?? null,
    explanation: removed ? 'selected_resident_removed' : null,
    pending: retained ? { id: pending.id, target: pending.target, revision: pending.revision } : null
  }
  const output = { ...decision, focus, dispatch: false, request: null }
  if (actors === null && human === null) return output
  // The presentation target remains the validated command subject even when
  // the user's focus is elsewhere. Never rebind it to a replacement row.
  const presentation = secondaryChooseRoutine(state, result, context, primary, actors, human)
  if (!presentation.ok) return presentation
  return { ...output, presentation }
}
