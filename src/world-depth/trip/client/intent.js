import {settleJourney} from '../contract.js'
import {receiveSettleJourney} from './receive.js'

// Save this client checkpoint alongside the host manifest. A pending request
// owns its original authenticated observation until the matching reply arrives.
// The host alone publishes journey events and debits the fare account.
const record = value => value !== null && typeof value === 'object' &&
  !Array.isArray(value) && [null, Object.getPrototypeOf({})].includes(Object.getPrototypeOf(value))

function field(value, key) {
  const d = Object.getOwnPropertyDescriptor(value, key)
  return d?.enumerable && Object.hasOwn(d, 'value') ? d.value : undefined
}

function shape(value, keys) {
  return record(value) && Reflect.ownKeys(value).length === keys.length &&
    keys.every(key => field(value, key) !== undefined)
}

// Descend only along the shape of a locally validated command or receipt.
function same(expected, actual) {
  if (expected === null || typeof expected !== 'object') return expected === actual
  const array = Array.isArray(expected)
  if (array) {
    if (!Array.isArray(actual) || Object.getPrototypeOf(actual) !== Object.getPrototypeOf([]) ||
        actual.length !== expected.length) return false
  } else if (!record(actual)) return false
  const keys = Object.keys(expected)
  return Reflect.ownKeys(actual).length === keys.length + Number(array) &&
    keys.every(key => same(expected[key], field(actual, key)))
}

const copy = value => JSON.parse(JSON.stringify(value))

// Reopen through the owner, including its journal recovery and timetable
// checks. Legacy checkpoints may already have spent their unrecorded retry.
// They can still receive an acknowledgement without another submission.
function reopen(manifest, pending) {
  const legacy = shape(pending, ['context', 'receipt'])
  if (!legacy && (!shape(pending, ['context', 'receipt', 'retried']) ||
      typeof pending.retried !== 'boolean')) return null
  const {context, receipt} = pending
  if (!record(context) || field(context, 'phase') !== 'commit') return null
  const command = field(context, 'command')
  if (!record(command)) return null
  const result = settleJourney(manifest, field(command, 'payload'), context)
  if (!result.ok || result.events.length !== 1 || !same(result.receipt, receipt)) return null
  return result
}

function queued(next, status, send) {
  const {id, revision} = next.pending.context.command
  // The transport reads the exact command from next.pending.context. Persist
  // the returned checkpoint before dispatching either submission.
  const events = send ? [{kind: 'submitJourney', id, revision}] : []
  return {ok: true, next, events, reason: null, receipt: {commandId: id, revision, status}}
}

// A host that already committed the command returns a journal replay with
// zero events. Check that reply against the independently reconstructed
// post-command manifest. B01 still validates the entire envelope and result.
function acknowledge(manifest, pinned, proposal, reply) {
  const input = pinned.command.payload
  const result = receiveSettleJourney(manifest, input, pinned, reply)
  if (result.ok || result.reason !== 'result_mismatch') return result
  const replay = receiveSettleJourney(proposal.next, input, pinned, reply)
  if (!replay.ok || replay.events.length || !same(proposal.receipt, replay.receipt)) return result
  // Derive choices through the same decoder as a first delivery. The
  // reconstructed event has already been published by the host.
  const original = {schema: 1, planKey: manifest.planKey, role: manifest.role,
    generation: manifest.epoch, id: pinned.command.id, data: proposal}
  const decoded = receiveSettleJourney(manifest, input, pinned, original)
  if (!decoded.ok) return result
  return {...replay, view: decoded.view}
}

/**
 * state = {manifest, pending: null | {context, receipt, retried}}.
 * Both riding modes submit one phase with their admitted CLOCK position.
 * trigger starts a command, refresh reopens it, retry spends its single
 * redelivery, and ack consumes a B01 envelope. Save next before transport.
 * A subsequent intention needs a fresh host ID and the current revision.
 */
export function intentSettleJourney(state, input, context, action = 'trigger', reply) {
  const fail = (reason, path) => ({ok: false, next: state, events: [], reason,
    receipt: {field: path}})
  const unchanged = result => ({...result, next: state, events: []})
  if (!shape(state, ['manifest', 'pending'])) return fail('invalid_state', 'state')
  if (!['trigger', 'refresh', 'retry', 'ack'].includes(action)) {
    return fail('invalid_action', 'action')
  }
  if (action !== 'ack' && reply !== undefined) return fail('unexpected_reply', 'reply')
  const {manifest, pending} = state
  if (pending !== null) {
    const proposal = reopen(manifest, pending)
    if (!proposal) return fail('invalid_pending', 'state.pending')
    const pinned = pending.context
    if (!same(pinned, context) || !same(pinned.command.payload, input)) {
      return fail('intent_conflict', 'context.command')
    }
    if (action !== 'ack') {
      if (action !== 'retry' || field(pending, 'retried') !== false) {
        return queued(state, 'waiting', false)
      }
      const next = copy({manifest, pending: {...pending, retried: true}})
      return queued(next, 'retry', true)
    }
    const result = acknowledge(manifest, pinned, proposal, reply)
    if (!result.ok) return unchanged(result)
    return {...result, next: {manifest: result.next, pending: null}}
  }

  // Journal lookup precedes fresh dispatch. A lost acknowledgement after
  // publication returns the original receipt even on a later checkpoint.
  const result = settleJourney(manifest, input, context)
  if (!result.ok) return unchanged(result)
  if (context.phase !== 'commit') return fail('invalid_phase', 'context.phase')
  if (!result.events.length) {
    if (action === 'ack') {
      const checked = receiveSettleJourney(manifest, input, context, reply)
      return unchanged(checked)
    }
    return unchanged(result)
  }
  if (action !== 'trigger') return fail('no_pending', 'state.pending')
  // The proposal is private. Its simulated debit, new frame and history row
  // must never leak into the manifest before acceptance.
  const next = copy({manifest, pending: {context, receipt: result.receipt, retried: false}})
  return queued(next, 'pending', true)
}
