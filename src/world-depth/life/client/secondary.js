import { receiveChooseRoutine } from './receive.js'

// Compare the detached first consumer against the validated owner projection.
// Inspect descriptors so a malformed presentation cannot run a getter, add
// hidden fields or turn a sparse list into a different saved value.
function agrees(value, expected) {
  if (expected === null || typeof expected !== 'object') return value === expected
  if (!value || typeof value !== 'object') return false
  const array = Array.isArray(expected)
  if (Array.isArray(value) !== array) return false
  const base = Object.getPrototypeOf(value)
  if (array ? base !== Object.getPrototypeOf([]) : base !== null && base !== Object.getPrototypeOf({})) return false
  const keys = Object.keys(expected)
  if (Reflect.ownKeys(value).length !== keys.length + (array ? 1 : 0)) return false
  if (array && value.length !== expected.length) return false
  for (const key of keys) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key)
    if (!descriptor?.enumerable || !Object.hasOwn(descriptor, 'value') ||
      !agrees(descriptor.value, expected[key])) return false
  }
  return true
}

function ownValue(record, key) {
  if (!record || typeof record !== 'object') return undefined
  const descriptor = Object.getOwnPropertyDescriptor(record, key)
  return descriptor && Object.hasOwn(descriptor, 'value') ? descriptor.value : undefined
}

// Pass the original pre-publication snapshot, the unchanged host result and
// the presentation envelope returned by intentChooseRoutine. On a refusal
// use the original command context. The four-argument form is a pure reader.
// A renderer can supply its existing StreetActors and fitted human separately
// after publication. Only StreetActors owns the scene and the resident slot.
export function secondaryChooseRoutine(state, result, context, primary, actors = null, human = null) {
  const decision = receiveChooseRoutine(state, result, context)
  if (!decision.ok) return decision
  const refuse = (reason, field) => ({ ok: false, next: state, events: [], reason, receipt: { field } })
  const status = ownValue(primary, 'status')
  if (status !== 'acknowledged' && status !== 'reused') return refuse('invalid_intent', 'primary.status')
  if (status === 'reused' && result.events.length !== 0) return refuse('invalid_intent', 'primary.status')
  if (!agrees(ownValue(primary, 'presentation'), context)) return refuse('invalid_intent', 'primary.presentation')
  if (!agrees(ownValue(primary, 'receipt'), decision.receipt)) return refuse('invalid_intent', 'primary.receipt')
  if (!agrees(ownValue(primary, 'pose'), decision.pose)) return refuse('invalid_intent', 'primary.pose')
  const expected = {
    ok: true, events: [], reason: null, status, dispatch: false, request: null,
    receipt: decision.receipt, pose: decision.pose, presentation: context
  }
  if (!agrees(primary, expected)) return refuse('invalid_intent', 'primary')
  if (actors === null && human === null) return decision
  if (typeof actors?.presentRoutine !== 'function') return refuse('missing_presenter', 'actors.presentRoutine')
  if (!human?.entry) return refuse('missing_rig', 'context.human.entry')
  // Retain the renderer's own generation, duplicate, geometry and rig checks.
  // Never install a second body or derive motion from the clock here.
  return actors.presentRoutine(human, state, result, context)
}
