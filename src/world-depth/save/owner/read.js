import { schemaRestoreLedger } from './schema.js'

// Read only the ledger envelope. Check descriptors through the schema owner
// before copying so an absent field or accessor keeps its original refusal.
function readEnvelope(input) {
  const changes = input.changes.map(change => Object.freeze({
    schema: change.schema,
    seq: change.seq,
    id: change.id,
    target: change.target,
    lead: change.lead,
    kind: change.kind,
    subject: change.subject,
    amount: change.amount
  }))
  return Object.freeze({
    world: input.world,
    schema: input.schema,
    seq: input.seq,
    baseDigest: input.baseDigest,
    receipts: Object.freeze(input.receipts.slice()),
    changes: Object.freeze(changes),
    lead: input.lead
  })
}

// The schema owner delegates checkpoint validation and staging to the SAVE
// contract. A refusal or an already accepted slice retains the caller's state.
// For a new slice, rebuild the proposal from the detached value record. Only
// the caller can publish it. Neither read consults presentation or storage.
export function readRestoreLedger(state, input, context) {
  const checked = schemaRestoreLedger(state, input, context)
  if (!checked.ok || checked.next === state) return checked
  const record = readEnvelope(input)
  return schemaRestoreLedger(state, record, context)
}
