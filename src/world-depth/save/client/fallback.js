import { visibilityRestoreLedger } from './visibility.js'

function invalidBudget() {
  return Object.freeze({
    ok: false,
    events: Object.freeze([]),
    reason: 'invalid_budget',
    receipt: Object.freeze({field: 'budget'}),
    local: null,
    shared: null,
    owner: null
  })
}

function row(label, value) {
  // A u64 sequence can already be a canonical decimal string.
  return Object.freeze({label, value: String(value)})
}

function reportRows(view) {
  return Object.freeze([
    row('Published change', view.shared.seq),
    row('Requested change', view.receipt.seq),
    row('Companion visits', view.owner.visits),
    row('Save schema', view.shared.schema)
  ])
}

// Budget counts optional report slots. Both tiers use the same private
// reader binding and the same published marker. A request can describe a
// pending change or acknowledge a receipt older than the published head.
// Only the shared subrecord may be forwarded outside the owning profile.
export function fallbackRestoreLedger(state, frame, anchor, reader, budget) {
  if (!Number.isSafeInteger(budget) || budget < 0) return invalidBudget()

  const view = visibilityRestoreLedger(state, frame, anchor, reader)
  if (!view.ok) return view

  // Read the source only after visibility has verified the native anchor.
  // With no report slot, skip all row and display string allocation.
  const sourceId = anchor.baseDigest
  if (budget === 0) {
    return Object.freeze({...view, sourceId, detail: 'condensed'})
  }
  return Object.freeze({
    ...view,
    sourceId,
    detail: 'full',
    rows: reportRows(view)
  })
}
