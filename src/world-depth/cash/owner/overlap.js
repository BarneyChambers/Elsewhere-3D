import { resumePostLedger } from './resume.js'

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const own = Object.hasOwn
const command = ['request', 'wallet', 'source', 'sink', 'item', 'quantity', 'amount', 'state']
const identity = ['planKey', 'schema', 'role', 'entity', 'slot']
const version = ['game', 'atlas', 'pin', 'generator']

function different(left, right, keys) {
  return keys.find(key => left[key] !== right[key] || own(left, key) !== own(right, key))
}

// A proposal contains the original read snapshot, command and host quote.
// It carries no staged balances or events into the new transaction. A host
// must explicitly reread and submit the current revision to try again.
function checkProposal(state, input, context, proposal) {
  const refuse = (reason, field) => ({ ok: false, next: state, events: [], reason, receipt: { field } })
  if (!record(proposal) || !record(proposal.state) || !record(proposal.input) || !record(proposal.context)) {
    return refuse('invalid_proposal', 'context.proposal')
  }
  const original = proposal.context
  if (own(original, 'proposal') || original.authority !== 'host' || context.authority !== 'host') {
    return refuse('invalid_proposal', 'context.proposal.context')
  }
  if (original.phase !== undefined && original.phase !== 'commit' && original.phase !== 'inspect') {
    return refuse('invalid_phase', 'context.proposal.context.phase')
  }
  if (proposal.state.planKey !== state.planKey || original.seed !== context.seed ||
      !record(original.pair) || different(original.pair, context.pair, version)) {
    return refuse('version_conflict', 'context.proposal.context.pair')
  }
  if (original.expectedRevision !== proposal.state.revision || original.expectedRevision > context.expectedRevision) {
    return refuse('revision_conflict', 'context.proposal.context.expectedRevision')
  }
  const changed = different(proposal.input, input, command)
  if (changed) return refuse('request_conflict', 'input.' + changed)
  const term = different(original, context, ['payer', 'target', 'reason', 'mode'])
  if (term) return refuse('request_conflict', 'context.' + term)
  if (!record(original.identity)) return refuse('invalid_proposal', 'context.proposal.context.identity')
  const binding = different(original.identity, context.identity, identity)
  if (binding) return refuse('request_conflict', 'context.identity.' + binding)

  // Reproduce the read through the accepted owner. An old inspection is
  // evidence of intent only. Live access, price and capacity are checked
  // separately on the latest snapshot, even for a disjoint purchase.
  const inspected = resumePostLedger(proposal.state, proposal.input, { ...original, phase: 'inspect' })
  if (!inspected.ok) return refuse(inspected.reason, inspected.receipt.field)
  return null
}

// A portable title can be nested. Keep it independent of an editable save
// while leaving legal ownership entirely with the title authority.
function copyData(value) {
  if (Array.isArray(value)) return value.map(copyData)
  if (!record(value)) return value
  return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, copyData(entry)]))
}

// Each invocation resolves one host command. Competing reads use inspect
// at the same revision. Publish one result, then pass its next snapshot to
// the other command. A stale write fails before any new hold is exposed.
// A fresh quote can carry its original proposal for a bound recomputation.
export function overlapPostLedger(state, input, context) {
  const current = resumePostLedger(state, input, context)
  if (!current.ok) return current
  if (own(context, 'proposal')) {
    const conflict = checkProposal(state, input, context, context.proposal)
    if (conflict) return conflict
  }
  // Inspections and lost acknowledgements are reads. Preserve their exact
  // receipt, snapshot identity and empty event list, including after undo.
  if (current.next === state) return current
  const next = { ...current.next }
  if (own(next, 'title')) next.title = copyData(next.title)
  return { ...current, next }
}
