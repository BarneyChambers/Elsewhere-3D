import { orderChooseRoutine } from './order.js'

// The host publishes this delta with next. A receipt may describe a much
// older revision on replay, so it cannot by itself authorize a new fact.
export function eventsChooseRoutine(state, input, context) {
  const result = orderChooseRoutine(state, input, context)
  if (!result.ok || result.next === state) return { ...result, events: [] }

  // Ordering resolves at most one command. Read the accepted row, not the
  // requested destination or the first candidate in the caller's array.
  const { next } = result
  const { receipt } = next.history.at(-1)
  const event = {
    id: JSON.stringify([next.planKey, 'routine', receipt.commandId]),
    cause: receipt.commandId,
    owner: next.owner,
    kind: 'routine',
    subjects: [receipt.resident, receipt.place],
    gameMs: receipt.gameMs,
    version: 1,
    detail: {
      activity: receipt.activity,
      tier: receipt.tier,
      redirected: receipt.redirected,
      revision: next.revision
    }
  }
  return { ...result, events: [event] }
}
