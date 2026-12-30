import { fallbackRestoreLedger } from './fallback.js'
import { unavailableRestoreLedger } from './unavailable.js'

const freeze = Object.freeze

// Only the owning reader receives history. As in the fallback report, the
// shared subrecord is the entire public projection. No presentation data is
// written into either slot or used to decide whether a save may be opened.
function publishedSummary(slot) {
  return freeze({
    schema: slot.schema,
    seq: slot.seq,
    last: slot.receipts.at(-1) ?? null,
    count: slot.receipts.length,
    cargo: slot.shared.count,
    visits: slot.progress.visits
  })
}

// These are the supported frames already checked by the recovery owner.
// Never render the unverified original of a recovery or migration request.
function acceptedInput(frame, checked) {
  if (checked.readFrame) return checked.readFrame.input
  if (checked.migration) return frame.reference
  switch (frame.mode) {
    case 'check_published_checkpoint':
      return frame.inspection.input
    case 'resume_from_checkpoint':
    case 'open_pinned_version':
    case 'migrate_explicit_copy':
      return frame.frame.input
    default:
      return frame.input
  }
}

function requestSummary(input, receipt, publishedCount) {
  const length = input.changes.length
  const kind = !length ? 'inspect' : receipt.count > publishedCount ? 'stage' :
    receipt.count < publishedCount ? 'historical' : 'acknowledge'
  return freeze({
    kind,
    schema: receipt.schema,
    seq: receipt.seq,
    first: length ? input.changes[0].seq : null,
    length,
    last: receipt.last,
    count: receipt.count
  })
}

// Keep the requested receipt in view even when a delayed host reply names
// an older change. Fill remaining space from the newest verified records.
// Indices refer to the validated log, so decimal u64s need no conversion.
function selectedIndices(length, request, limit) {
  const selected = []
  const focus = request.count - 1
  if (focus >= 0) selected.push(focus)
  for (let index = length - 1; index >= 0 && selected.length < limit; index--) {
    if (index !== focus) selected.push(index)
  }
  return selected.sort((a, b) => b - a)
}

function entry(change, receipt, requested, consequence) {
  return freeze({
    schema: change.schema,
    seq: change.seq,
    id: change.id,
    requested,
    status: consequence ? 'published' : 'staged',
    input: freeze({
      lead: change.lead,
      target: change.target,
      kind: change.kind,
      subject: change.subject,
      amount: change.amount
    }),
    receipt,
    consequence
  })
}

// Walk backwards from the actual published totals. An unpublished write
// has no observed effect, including when its bytes occupy the inactive slot.
// The initiating ID ties the receipt and the affected projection together.
function timeline(published, candidate, request, limit) {
  const indices = selectedIndices(candidate.changes.length, request, limit)
  const entries = []
  let cargo = published.shared.count
  let visits = published.progress.visits
  let cursor = published.changes.length - 1
  const start = request.count - request.length
  for (const index of indices) {
    const change = candidate.changes[index]
    let consequence = null
    if (index < published.changes.length) {
      while (cursor > index) {
        const later = published.changes[cursor]
        if (later.kind === 'cargo.add') cargo -= later.amount
        else visits -= later.amount
        cursor--
      }
      const shared = change.kind === 'cargo.add'
      const after = shared ? cargo : visits
      consequence = freeze({
        cause: change.id,
        field: shared ? 'shared.count' : 'progress.visits',
        before: after - change.amount,
        after
      })
    }
    entries.push(entry(change, candidate.receipts[index],
      index >= start && index < request.count, consequence))
  }
  return freeze(entries.reverse())
}

export function historyRestoreLedger(state, frame, anchor, reader, budget) {
  const report = fallbackRestoreLedger(state, frame, anchor, reader, budget)
  // Preserve the exact upstream refusal and its privacy boundary. In
  // particular, never inspect a frame on behalf of an unbound reader.
  if (!report.ok) return report

  // Reuse the recovery owner's validated proposal, never a supplied host
  // slot. The fallback intentionally omits the private receipt and log.
  const checked = unavailableRestoreLedger(state, frame, anchor)
  if (!checked.ok) return fallbackRestoreLedger(state, frame, anchor, reader, budget)
  const published = state.slots[checked.published]
  const candidate = checked.next.slots[checked.next.active]
  const input = acceptedInput(frame, checked)
  const request = requestSummary(input, checked.receipt, published.receipts.length)
  const entries = timeline(published, candidate, request, budget === 0 ? 1 : 6)
  const history = freeze({
    published: publishedSummary(published),
    request,
    entries,
    omitted: candidate.changes.length - entries.length,
    migrations: state.migrations.length
  })
  return freeze({...report, history})
}
