import {refuseSetResidency} from './refuse.js'

const maxU32 = 4294967295

// All arithmetic follows contract validation. In particular, do not use
// bitwise conversions for unsigned counters or signed sector coordinates.
// A zero-byte bundle still owns a collision handle and counts as one object.
function visitDelta(before, after) {
  const entering = after !== null && after.number !== before?.number
  const priorTotals = entering ? null : before
  return {
    visits: (after?.number ?? 0) - (before?.number ?? 0),
    skippedInteractive: (after?.skippedInteractive ?? 0) - (priorTotals?.skippedInteractive ?? 0),
    mainThreadStalls: (after?.mainThreadStalls ?? 0) - (priorTotals?.mainThreadStalls ?? 0),
    retainedObjects: (after?.retainedObjects ?? 0) - (before?.retainedObjects ?? 0),
    cacheBytes: (after?.cacheBytes ?? 0) - (before?.cacheBytes ?? 0)
  }
}

// Remaining capacity is measured on the proposed save, including an
// unchanged save on inspection or committed replay. An old receipt can
// describe an earlier visit and must never rewind the current revision.
function remainingCapacity(record, receipt) {
  const visit = record.proposedVisit
  const revision = Math.max(record.revision, receipt.revision)
  return {
    revision: maxU32 - revision,
    visits: maxU32 - (visit?.number ?? 0),
    skippedInteractive: maxU32 - (visit?.skippedInteractive ?? 0),
    mainThreadStalls: maxU32 - (visit?.mainThreadStalls ?? 0),
    cacheBytes: maxU32 - (visit?.cacheBytes ?? 0)
  }
}

// Read-only adapter. The accepted owner checks the complete command,
// including pending generations, pinned observers and cumulative overflow.
// Keep its exact refusal, recovery and sender-owned discard list intact.
// Only the host can publish setResidency and its keyed effects.
export function limitsSetResidency(state, input, context) {
  const result = refuseSetResidency(state, input, context)
  if (!result.ok) return result

  const {record, receipt} = result
  const limits = {
    delta: visitDelta(record.visit, record.proposedVisit),
    remaining: remainingCapacity(record, receipt)
  }
  return {...result, limits}
}
