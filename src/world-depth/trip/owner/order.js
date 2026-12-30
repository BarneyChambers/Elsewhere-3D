import {evaluateSettleJourney} from './evaluate.js'

// The caller declares one priority per complete leg. Larger values win.
// The trip is the candidate ID. No independent alias can change the tie.
// Keep the authenticated command separate from the alternatives. Only the
// original payload can be submitted, even if another offer ranks first.
function ownData(value, key) {
  const descriptor = Object.getOwnPropertyDescriptor(value, key)
  return descriptor?.enumerable && Object.hasOwn(descriptor, 'value')
}

function candidateRecord(row) {
  if (row === null || typeof row !== 'object' || Array.isArray(row)) return false
  if (Reflect.ownKeys(row).length !== 3 ||
      !['id', 'priority', 'input'].every(key => ownData(row, key))) return false
  if (typeof row.id !== 'string' || !row.id.length ||
      !Number.isSafeInteger(row.priority) || row.priority < 0) return false
  const input = row.input
  return input !== null && typeof input === 'object' && !Array.isArray(input) &&
    ownData(input, 'trip') && input.trip === row.id
}

function compareCandidates(a, b) {
  if (a.priority !== b.priority) return a.priority > b.priority ? -1 : 1
  if (a.id === b.id) return 0
  return a.id < b.id ? -1 : 1
}

function orderedRecords(candidates) {
  if (!Array.isArray(candidates) || Reflect.ownKeys(candidates).length !== candidates.length + 1) {
    return {error: ['invalid_candidate', 'candidates']}
  }
  const records = []
  for (let i = 0; i < candidates.length; i++) {
    if (!ownData(candidates, i) || !candidateRecord(candidates[i])) {
      return {error: ['invalid_candidate', 'candidates']}
    }
    records.push(candidates[i])
  }
  // Check uniqueness independently of priority. Ambiguous declarations are
  // invalid even when a higher ranked offer would otherwise be selected.
  const ids = records.map(row => row.id).sort()
  for (let i = 1; i < ids.length; i++) {
    if (ids[i] === ids[i - 1]) return {error: ['duplicate_candidate', 'candidates.id']}
  }
  return {records: records.sort(compareCandidates)}
}

function sameLeg(a, b) {
  for (const key of ['trip', 'carrier', 'from', 'to', 'hold', 'phase']) {
    if (a[key] !== b[key]) return false
  }
  return ['party', 'loads'].every(key => a[key].length === b[key].length &&
    a[key].every((value, index) => value === b[key][index]))
}

/**
 * Order alternatives against the same manifest, host scope, clearance and
 * admitted clock. Omit candidates for a single authenticated itinerary.
 * Each candidate is {id: input.trip, priority: unsigned safe integer, input}.
 * Alternatives are inspection requests only. Contract refusals exclude an
 * offer. The highest eligible priority wins, then the least UTF-16 trip ID.
 * Unique IDs make the order total without consuming a random draw.
 *
 * The caller must already have bound the winning input to its command.
 * A different winner requires a fresh host decision. Never rewrite a
 * committing command or silently substitute a passenger, hold or load.
 * A saved command resolves from its journal before considering new offers.
 * The existing three-argument API and contract receipts remain unchanged.
 */
export function orderSettleJourney(state, input, context, candidates) {
  if (candidates === undefined) return evaluateSettleJourney(state, input, context)

  // Validate the original request before reading its fields or attempting
  // any alternative. Evaluation is pure. An unpublished proposal is safe
  // to discard, and a committed retry must survive a changed offer list.
  const requested = evaluateSettleJourney(state, input, context)
  if (!requested.ok || requested.receipt.revision <= state.revision) return requested

  const refuse = (reason, field) => ({
    ok: false, next: state, events: [], reason,
    receipt: {field, previous: state.history.length
      ? JSON.parse(JSON.stringify(state.history.at(-1).receipt)) : null}
  })
  const ordered = orderedRecords(candidates)
  if (ordered.error) return refuse(...ordered.error)

  for (const row of ordered.records) {
    const command = {...context.command, target: row.id, payload: row.input}
    const inspection = {...context, phase: 'inspect', command}
    const offer = evaluateSettleJourney(state, row.input, inspection)
    if (!offer.ok) continue
    // Never let a different action phase compete with this command. In
    // particular a cancellation cannot outrank an intended departure.
    if (row.input.phase !== input.phase) continue
    if (row.id !== input.trip) return refuse('candidate_not_selected', 'input.trip')
    if (!sameLeg(row.input, input)) return refuse('candidate_conflict', 'candidates.input')
    return requested
  }
  return refuse('no_candidate', 'candidates')
}
