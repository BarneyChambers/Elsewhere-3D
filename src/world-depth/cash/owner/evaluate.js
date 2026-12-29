import { schemaPostLedger } from './schema.js'

// Snapshot plain save data without freezing the host's live accounts or
// reopened receipts. Keep strings and numbers intact for contract validation.
function snapshot(value) {
  if (value === null || typeof value !== 'object') return value
  const copy = Array.isArray(value)
    ? value.map(snapshot)
    : Object.fromEntries(Object.entries(value).map(([key, child]) => [key, snapshot(child)]))
  return Object.freeze(copy)
}

// The contract acquires resources in owner order and calculates the complete
// journal, stock transfer and events together. Only the host publishes them.
// A refusal, inspection or retry must retain the caller's exact state identity.
export function evaluatePostLedger(state, input, context) {
  const prior = snapshot(state)
  const result = schemaPostLedger(prior, input, context)
  if (!result.ok || result.next === prior) {
    return { ...result, next: state }
  }

  // Seal the newly staged branches as well as the detached prior branches.
  // The contract already seals the receipt and its paired posting lines.
  const next = snapshot(result.next)
  const events = snapshot(result.events)
  return { ...result, next, events }
}
