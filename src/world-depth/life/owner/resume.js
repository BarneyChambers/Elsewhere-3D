import { commitChooseRoutine } from './commit.js'

// The host saves the committed LIFE state and the pending command together.
// An inspection never publishes an event or reserves a second body. The
// checkpoint deliberately excludes the proposed receipt, route lookup,
// availability, budget counts and every other derived scheduling result.
const version = 1
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const copy = value => JSON.parse(JSON.stringify(value))
const data = (value, name) => {
  const field = Object.getOwnPropertyDescriptor(value, name)
  return field?.enumerable && Object.hasOwn(field, 'value')
}
const keys = (value, names) => record(value) && [Object.prototype, null].includes(Object.getPrototypeOf(value)) &&
  Reflect.ownKeys(value).length === names.length &&
  names.every(name => data(value, name))

// Compare portable records independent of insertion order. Array order is
// significant for a walk and for the host's eligible binding candidates.
function same(a, b) {
  if (a === b) return true
  if (Array.isArray(a)) {
    // Array length alone cannot detect a hidden field or a missing edge.
    return Array.isArray(b) && Object.getPrototypeOf(b) === Array.prototype &&
      a.length === b.length && Reflect.ownKeys(b).length === b.length + 1 &&
      a.every((item, index) => data(b, index) && same(item, b[index]))
  }
  if (!record(a) || !record(b)) return false
  const names = Object.keys(a)
  return keys(b, names) && names.every(name => same(a[name], b[name]))
}

// Keep only the host facts read by the accepted owner. A candidate set can
// include unrelated rows, so retain the resolved binding instead of saving
// the full streamed population. Eligibility is checked again on every call.
function facts(context, receipt) {
  const { authority, mode, actor, payer, owner, tier, weather, clock, command } = context
  const binding = { schema: 1, planKey: receipt.planKey, entity: receipt.resident, role: receipt.role }
  const saved = {
    authority, mode, actor, payer, owner, phase: 'commit', tier, weather,
    clock: { mode: clock.mode, policy: clock.policy, planKey: clock.planKey, gameMs: clock.gameMs },
    binding,
    command: {
      id: command.id, kind: command.kind, actor: command.actor, payer: command.payer,
      world: command.world, target: command.target, revision: command.revision,
      payload: copy(command.payload)
    }
  }
  if (Object.hasOwn(context, 'generation')) {
    saved.generation = context.generation
    binding.generation = context.generation
  }
  return saved
}

export function resumeChooseRoutine(state, input, context) {
  const refuse = (reason, field) => ({ ok: false, next: state, events: [], reason, receipt: { field } })
  const resuming = record(context) && Object.hasOwn(context, 'pending')
  // Resolve against the actual host scope and current graph first. The
  // contract owns validation order, including historic command conflicts.
  // Inspection provides a fresh calculation without constructing a commit.
  const committing = resuming && context.phase === 'commit'
  const checked = commitChooseRoutine(state, input, committing ? { ...context, phase: 'inspect' } : context)
  if (!checked.ok) return checked
  if (!resuming && context.phase === 'commit') return checked

  const receipt = checked.receipt
  const saved = facts(context, receipt)
  if (resuming) {
    const pending = context.pending
    if (!record(pending) || !data(pending, 'version') || pending.version !== version) {
      return refuse('unknown_version', 'context.pending.version')
    }
    if (!keys(pending, ['version', 'revision', 'input', 'context'])) {
      return refuse('invalid_pending', 'context.pending')
    }
    // The command's base revision remains authoritative after publication.
    // An old retry can therefore recover its original receipt even after
    // other commands have advanced the current state.
    if (pending.revision !== context.command.revision) {
      return refuse('stale_revision', 'context.pending.revision')
    }
    if (!same(input, pending.input)) return refuse('pending_mismatch', 'context.pending.input')
    if (!same(saved, pending.context)) return refuse('pending_mismatch', 'context.pending.context')
    if (committing) return commitChooseRoutine(state, input, context)
  }

  // Already committed inspections have no unpublished work to reconstruct.
  if (receipt.revision <= state.revision) return checked
  return {
    ...checked,
    pending: { version, revision: state.revision, input: copy(input), context: saved }
  }
}
