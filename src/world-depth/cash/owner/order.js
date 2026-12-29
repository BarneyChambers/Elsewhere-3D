import { evaluatePostLedger } from './evaluate.js'

// A single command retains the CASH contract. For a host decision, supply
// an array of { priority, input } records sharing one authorised context.
// Larger integer priorities run first. The request is the candidate ID.
// Distinct IDs give a total UTF-16 order without consuming a random draw.
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const own = (value, key) => Object.hasOwn(value, key)

function compare(left, right) {
  if (left.priority !== right.priority) return left.priority > right.priority ? -1 : 1
  const a = left.input.request
  const b = right.input.request
  return a < b ? -1 : a > b ? 1 : 0
}

function candidateError(rows) {
  if (!rows.length) return ['missing_candidate', 'candidates']
  // Validate by category so multiple malformed rows cannot make the refusal
  // depend on their arrival positions. Never reorder the host's array.
  for (const row of rows) {
    if (!record(row) || !own(row, 'input') || !own(row, 'priority') ||
        Object.keys(row).length !== 2 || !record(row.input)) {
      return ['invalid_candidate', 'candidates']
    }
  }
  for (const row of rows) {
    if (!Number.isSafeInteger(row.priority)) return ['invalid_priority', 'candidates.priority']
  }
  for (const { input } of rows) {
    if (!own(input, 'request') || typeof input.request !== 'string' || !input.request.length) {
      return ['invalid_id', 'input.request']
    }
  }
  return null
}

export function orderPostLedger(state, input, context) {
  if (!Array.isArray(input)) return evaluatePostLedger(state, input, context)
  const refuse = (reason, field) => ({
    ok: false, next: state, events: [], reason, receipt: { field }
  })
  const error = candidateError(input)
  if (error) return refuse(...error)

  // A host cannot assign two priorities or payloads to the same decision ID.
  // Reject ambiguous batches before any proposal can be selected.
  const ids = input.map(row => row.input.request).sort()
  for (let i = 1; i < ids.length; i++) {
    if (ids[i] === ids[i - 1]) return refuse('duplicate_request', 'input.request')
  }

  // Each evaluation starts from the same immutable logical snapshot. The
  // evaluator checks the complete hold, journal, access, price and capacity.
  // A retry is eligible too: its read receipt prevents a second purchase.
  // Only the winner's proposal escapes. If none qualify, preserve the first
  // ranked contract refusal, including its field and original state identity.
  const ranked = input.slice().sort(compare)
  let refusal
  for (const row of ranked) {
    const result = evaluatePostLedger(state, row.input, context)
    if (result.ok) return result
    if (!refusal) refusal = result
  }
  return refusal
}
