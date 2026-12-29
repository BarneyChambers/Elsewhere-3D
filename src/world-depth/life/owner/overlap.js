import { resumeChooseRoutine } from './resume.js'

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value)

// A contender is another host request { input, context } at the same base.
// The caller orders the two proposals. Only the first can be published by
// this call. A disjoint loser needs a new host command at the new revision.
// Never rewrite a command revision or carry a reservation across the reread.
export function overlapChooseRoutine(state, input, context) {
  if (!record(context) || !Object.hasOwn(context, 'contender')) {
    return resumeChooseRoutine(state, input, context)
  }
  const refuse = (reason, field) => ({ ok: false, next: state, events: [], reason, receipt: { field } })
  const { contender, ...primary } = context
  if (!['inspect', 'commit'].includes(primary.phase)) {
    return resumeChooseRoutine(state, input, primary)
  }
  const left = resumeChooseRoutine(state, input, { ...primary, phase: 'inspect' })
  if (!left.ok) return left
  // An acknowledged ID recovers its original receipt even if the other
  // resident has moved or the graph has changed since the first proposal.
  if (left.receipt.revision <= state.revision) return left
  if (!record(contender) || !Object.hasOwn(contender, 'input') || !record(contender.context) ||
    Object.hasOwn(contender.context, 'contender')) {
    return refuse('invalid_contender', 'context.contender')
  }
  const other = contender.context
  if (other.phase !== 'commit') return refuse('invalid_phase', 'context.contender.context.phase')
  const right = resumeChooseRoutine(state, contender.input, { ...other, phase: 'inspect' })
  if (!right.ok) return right
  if (right.receipt.commandId === left.receipt.commandId) {
    return refuse('id_conflict', 'context.contender.context.command.id')
  }
  if (right.receipt.revision <= state.revision) {
    return refuse('stale_revision', 'context.contender.context.command.revision')
  }
  if (primary.phase === 'inspect') return { ...left, contender: right.pending }

  // Both pending records were resolved from the same original revision.
  // Retain the original authority and payload for the second read. Inspection
  // makes the reread side-effect free even if a future owner changes policy.
  const winner = resumeChooseRoutine(state, input, { ...primary, pending: left.pending })
  if (!winner.ok) return winner
  const reread = resumeChooseRoutine(winner.next, contender.input, {
    ...other, phase: 'inspect', pending: right.pending
  })
  if (reread.ok || reread.reason !== 'stale_revision' ||
    reread.receipt.field !== 'context.command.revision' || reread.next !== winner.next || reread.events.length) {
    return refuse('unresolved_overlap', 'context.contender')
  }
  const a = winner.receipt
  const b = right.receipt
  return {
    ...winner,
    overlap: {
      base: state.revision,
      revision: winner.next.revision,
      winner: a.commandId,
      rejected: b.commandId,
      shared: {
        resident: a.resident === b.resident,
        door: a.door === b.door,
        socket: a.socket === b.socket
      },
      refusal: { ok: reread.ok, events: reread.events, reason: reread.reason, receipt: reread.receipt }
    }
  }
}
