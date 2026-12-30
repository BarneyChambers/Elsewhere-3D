import { eventsRestoreLedger } from './events.js'

// The SAVE envelope and the ordering journal have independent revisions.
// There is no established schema-0 SAVE payload. Leave its discriminator
// intact so the contract supplies the same pinned-build refusal as for any
// other unsupported envelope or independently versioned change.
const currentSchema = 1
const previousJournalRevision = 6

// The ordering owner recognises the revision-6 checkpoint by its two
// top-level journal copies. It validates their complete shapes, equality,
// ranking and published history before moving them into the two slots.
// Inspect these fields only after a successful, state-changing evaluation.
function projectedJournal(state, next) {
  if (!Object.hasOwn(state, 'decisions') || !Object.hasOwn(state, 'decisionProof')) return false
  const retained = next.slots[state.active]
  const published = next.slots[next.active]
  return retained.decisionVersion === 1 && published.decisionVersion === 1 &&
    retained.decisionProof.seq === retained.seq && published.decisionProof.seq === published.seq
}

export function migrateRestoreLedger(state, input, context) {
  // Delegate the original request without reading unvalidated accessors,
  // stripping unknown fields or changing candidate selection. The contract
  // checks the exact envelope revision before applying any change.
  const result = eventsRestoreLedger(state, input, context)
  if (!result.ok || result.next === state) return result
  if (result.receipt.schema !== currentSchema || !projectedJournal(state, result.next)) return result

  // The closed migrations array records cross-generator copies only. Keep
  // this separate format record with the full export and its original source.
  // Re-evaluating that source reproduces the log without another publication.
  const retained = result.next.slots[state.active]
  const published = result.next.slots[result.next.active]
  const entry = Object.freeze({
    version: 1,
    kind: 'save.decision_journal',
    fromRevision: previousJournalRevision,
    toDecisionVersion: published.decisionVersion,
    world: retained.world,
    baseDigest: retained.baseDigest,
    lead: retained.lead,
    fromSeq: retained.seq,
    toSeq: published.seq,
    retainedEntries: retained.decisions.length,
    publishedEntries: published.decisions.length,
    last: result.receipt.last
  })
  return {...result, migrationLog: Object.freeze([entry])}
}
