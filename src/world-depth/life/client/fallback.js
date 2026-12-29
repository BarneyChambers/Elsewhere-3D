import { syncChooseRoutine } from './sync.js'

// A report slot buys the expanded pose and descriptive copy. Zero slots
// retain the animation sample and the complete detached LIFE receipt. The
// simulation's near/far reservation is independent of this local budget.
function condensed(pose) {
  const { visible, motion, clip, seconds, durationMs, progress, available } = pose
  return { visible, motion, clip, seconds, durationMs, progress, available }
}

// Read-only consumer. The host commits chooseRoutine separately. An explicit
// input previews or retries its command. Null reopens the active saved row.
// As in syncChooseRoutine, only an acknowledged row can reach StreetActors.
// Keep renderer handles outside the serialised command and its receipt.
export function fallbackChooseRoutine(state, input, context, budget, actors, human) {
  if (!Number.isSafeInteger(budget) || budget < 0) {
    return { ok: false, next: state, events: [], reason: 'invalid_budget', receipt: { field: 'budget' } }
  }
  const view = syncChooseRoutine(state, input, context, actors, human)
  if (!view.ok) return view
  const { receipt, pose } = view
  const full = budget > 0
  return {
    ok: true,
    events: [],
    reason: null,
    sourceId: receipt.commandId,
    receipt,
    detail: full ? 'full' : 'condensed',
    pose: full ? pose : condensed(pose)
  }
}
