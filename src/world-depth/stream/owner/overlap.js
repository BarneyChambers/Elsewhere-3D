import {resumeSetResidency} from './resume.js'

// The host owns one accepted slot per (planKey, sector). A proposal is a
// detached A09 checkpoint, never a replacement for that slot. Resolve each
// proposal against the latest accepted slot immediately before publication.
// Other slots can advance independently. No projected event is published.
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const own = (value, name) => Object.hasOwn(value, name)
const sameSector = (a, b) => Array.isArray(a) && Array.isArray(b) &&
  a.length === 2 && b.length === 2 && a[0] === b[0] && a[1] === b[1]

function refuse(state, reason, field) {
  return {ok: false, next: state, events: [], reason, receipt: {field}}
}

// A checkpoint is untrusted until the previous owner has reconciled the
// payload, revision, receipt, previous journal entry and accepted ownership.
// Only the host's current plan may be used for a bound placement.
function unpack(proposal, plan) {
  if (!record(proposal) || !own(proposal, 'streamPending')) return null
  const pending = proposal.streamPending
  if (!record(pending) || !record(pending.input) || !record(pending.context)) return null
  const context = {...pending.context}
  if (plan !== undefined) context.plan = plan
  return {input: pending.input, context}
}

function protectedHandle(state, handle) {
  if (state.stream?.active?.handle === handle || state.streamPending?.entry?.handle === handle) return true
  const journal = state.stream?.journal
  return Array.isArray(journal) && journal.some(entry => entry?.handle === handle)
}

// A malformed or foreign proposal is never evidence of ownership. Forward a
// discard only when the current sector owner has classified that handle as
// sender-owned. In particular an older proposal cannot dispose the winner.
function rejection(state, result) {
  const {reason, receipt} = result
  const failure = refuse(state, reason, receipt.field)
  if (receipt.discard && receipt.discard.every(handle => !protectedHandle(state, handle))) {
    failure.receipt.discard = receipt.discard.slice()
  }
  return failure
}

// Single-command callers retain the contract signature, including inspection,
// recovery from a saved checkpoint and retrieval of historical receipts.
export function overlapSetResidency(state, input, context) {
  return resumeSetResidency(state, input, context)
}

// Inspection and exact retries already have a final read-only result. Only
// a fresh mutation yields a pending receipt and a checkpoint to resolve.
overlapSetResidency.propose = function propose(state, input, context) {
  return resumeSetResidency.checkpoint(state, input, context)
}

overlapSetResidency.resolve = function resolve(state, proposal, plan) {
  const request = unpack(proposal, plan)
  if (!request) return refuse(state, 'invalid_state', 'state.streamPending')
  if (!record(state) || state.planKey !== proposal.planKey) {
    return refuse(state, 'version_conflict', 'state.planKey')
  }
  const {input, context} = request
  if (state.stream && !sameSector(state.stream.sector, input.sector)) {
    return refuse(state, 'target_conflict', 'state.stream.sector')
  }

  // First validate the saved proposal on its original base. Its calculated
  // events and next state are private. Never replay them into current state.
  const original = resumeSetResidency(proposal, input, context)
  if (!original.ok) {
    return refuse(state, original.reason, original.receipt.field)
  }
  if (original.next === proposal || original.receipt.id !== context.id ||
      original.receipt.revision !== proposal.revision + 1) {
    return refuse(state, 'invalid_state', 'state.streamPending')
  }

  // Reread policy, references, generation and the journal together. An exact
  // retry may precede later commands. A stale observer list is a complete
  // selection, so rebasing its revision would silently undo the winner.
  const current = resumeSetResidency(state, input, context)
  if (!current.ok) return rejection(state, current)
  if (current.next === state) return current

  // A second checkpoint may already occupy this slot. The resume owner has
  // just verified that it is the same command. For an otherwise free slot,
  // check that its accepted tail and last receipt still match the proposal.
  // This also rejects a divergent save at the same numeric revision.
  if (!own(state, 'streamPending')) {
    const checked = resumeSetResidency({...state, streamPending: proposal.streamPending}, input, context)
    if (!checked.ok) return rejection(state, checked)
    return checked
  }
  return current
}
