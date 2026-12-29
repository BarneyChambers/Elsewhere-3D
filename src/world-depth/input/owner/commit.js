import {eligibleDescribeAction} from './eligible.js'

// The host publishes next and its events together. No command is dispatched
// while resolving focus, waiting for assistance or preparing a save.
const owns = (value, key) => Object.hasOwn(value, key)
const revision = value => Number.isSafeInteger(value) && value >= 0
const id = value => typeof value === 'string' && value.length > 0 &&
  value.trim() === value && !/[\r\n]/.test(value)

// Copy only JSON data. Inspect descriptors before reading values so a bad
// extension to the saved settings cannot run code during publication.
function snapshot(value, parents = []) {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return value
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined
  if (!value || typeof value !== 'object' || parents.includes(value)) return undefined
  const array = Array.isArray(value)
  const keys = Reflect.ownKeys(value)
  if (array && keys.length !== value.length + 1) return undefined
  if (!array) {
    const parent = Object.getPrototypeOf(value)
    if (parent !== null && Object.getPrototypeOf(parent) !== null) return undefined
  }
  const result = array ? [] : {}
  parents.push(value)
  for (let i = 0; i < (array ? value.length : keys.length); i++) {
    const key = array ? i : keys[i]
    if (!array && typeof key !== 'string') return undefined
    const field = Object.getOwnPropertyDescriptor(value, key)
    if (!field?.enumerable || !owns(field, 'value')) return undefined
    const item = snapshot(field.value, parents)
    if (item === undefined) return undefined
    Object.defineProperty(result, key, {value: item, enumerable: true, writable: true, configurable: true})
  }
  parents.pop()
  return result
}

// acceptedEdges remains in the contract's original wire format. The journal
// adds the original revision, selection and audio decision for new commits.
// A legacy save has no journal and keeps its existing edge signatures.
function historyOf(state) {
  if (!owns(state, 'inputCommits')) return []
  const history = state.inputCommits
  if (!Array.isArray(history) || !state.acceptedEdges || history.length > state.revision) return null
  const seen = Object.create(null)
  let previous = -1
  for (const entry of history) {
    if (!entry || typeof entry !== 'object' || Array.isArray(entry) ||
        Object.keys(entry).length !== 5 || !revision(entry.revision) ||
        entry.revision <= previous || entry.revision >= state.revision ||
        typeof entry.muted !== 'boolean' ||
        !(entry.version === null || revision(entry.version)) ||
        !Array.isArray(entry.command) || entry.command.length !== 14) return null
    const [plan, edge, phase] = entry.command
    if (plan !== state.planKey || !id(edge) || owns(seen, edge) ||
        !owns(state.acceptedEdges, edge) ||
        state.acceptedEdges[edge] !== JSON.stringify(entry.command) ||
        (phase === 'press' ? !id(entry.role) : phase !== 'exit' || entry.role !== null)) return null
    seen[edge] = true
    previous = entry.revision
  }
  return history
}

function savedReceipt(entry) {
  const [planKey, edge, , mode, , binding, key, actor, hint, , cost, , icon, cancel] = entry.command
  return Object.freeze({remainingMs: 0, planKey, key, actor, edge, mode, binding,
    hint, cancel, cost, icon, audio: entry.muted ? null : icon})
}

export function commitDescribeAction(state, input, context) {
  const refuse = (reason, field) => ({
    ok: false, next: state, events: [], reason, receipt: Object.freeze({field})
  })
  // Eligibility and the schema own all contract receipts, including rejected
  // remaps and malformed retries. A proposal is private until all checks pass.
  const proposal = eligibleDescribeAction(state, input, context)
  if (!proposal.ok && proposal.next === state &&
      (proposal.reason.startsWith('invalid_') || proposal.reason === 'missing_field' ||
       proposal.reason === 'unknown_field' || proposal.reason === 'world_conflict' ||
       proposal.reason === 'edge_conflict')) return proposal
  const original = snapshot(state)
  if (!original || typeof original !== 'object' || Array.isArray(original))
    return refuse('invalid_state', 'state')
  const history = historyOf(original)
  if (!history) return refuse('invalid_history', 'state.inputCommits')

  // Validate before publishing even a denial that would restore focus.
  // Inspect is read-only. Every press and exit carries its original revision,
  // including an assisted press and an edge delivered again after a reload.
  const command = context.phase !== 'inspect'
  const supplied = owns(context, 'expectedRevision')
  if (command && !supplied) return refuse('invalid_revision', 'context.expectedRevision')
  const expected = supplied ? context.expectedRevision : undefined
  if (supplied && !revision(expected)) return refuse('invalid_revision', 'context.expectedRevision')
  const replay = command && original.acceptedEdges && owns(original.acceptedEdges, context.edge)
  const stored = replay && history.find(entry => entry.command[1] === context.edge)
  // Legacy signatures can still close an active prompt on a fresh edge. They
  // contain no original revision, so never certify a retry from one alone.
  if (supplied && (replay ? !stored || stored.revision !== expected : expected !== original.revision))
    return refuse('revision_conflict', 'context.expectedRevision')
  if (owns(context, 'activeVersion') && !revision(context.activeVersion))
    return refuse('invalid_focus', 'context.candidates')
  if (!proposal.ok) {
    // A matching denial may close a prompt. It cannot consume an edge or
    // change the bindings, preferences or command revision.
    if (proposal.next === state) return proposal
    const next = snapshot(proposal.next)
    return next ? {...proposal, next} : refuse('invalid_state', 'state')
  }
  if (replay) {
    if (stored.version !== (context.activeVersion ?? null))
      return refuse('edge_conflict', 'context.edge')
    return {...proposal, next: original, receipt: savedReceipt(stored)}
  }
  // Inspection and partial holds deliberately leave no durable transaction.
  if (proposal.next === state) return {...proposal, next: original}
  const next = snapshot(proposal.next)
  if (!next || next.revision !== original.revision + 1 ||
      !owns(next.acceptedEdges, context.edge)) return refuse('invalid_state', 'state.revision')
  const entry = {
    revision: original.revision,
    role: context.phase === 'press' ? proposal.events[0].role : null,
    muted: original.settings.muted,
    version: context.activeVersion ?? null,
    command: JSON.parse(next.acceptedEdges[context.edge])
  }
  next.inputCommits = [...history, entry]
  return {ok: true, next, events: proposal.events.map(event => ({...event})),
    reason: null, receipt: savedReceipt(entry)}
}
