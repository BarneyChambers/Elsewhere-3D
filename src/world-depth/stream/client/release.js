import {syncSetResidency} from './sync.js'

// The three-argument operation is also usable without a live subscription.
// No listener, retained buffer or transport identifier enters the save.
export function releaseSetResidency(state, input, context) {
  return syncSetResidency(state, input, context)
}

const copy = value => JSON.parse(JSON.stringify(value))
const id = value => typeof value === 'string' && value.length > 0
const epochNumber = value => Number.isInteger(value) && value >= 0 && value <= 4294967295

function failure(state, reason, field) {
  return {ok: false, next: state, events: [], reason, receipt: {field}}
}

// A queued callback retains only its revocable dispatch slot. Severing the
// slot releases the consumer, its snapshot and in-flight allocations.
function listenerFor(slot) {
  return (input, context) => slot.dispatch ? slot.dispatch(input, context) : null
}

function sameSector(left, right) {
  return left[0] === right[0] && left[1] === right[1]
}

// Both saves have passed the owner's data checks. A JSON reader can change
// object key order without changing the history. Array order is significant.
function sameSnapshot(left, right) {
  if (left === right) return true
  if (!left || !right || typeof left !== 'object' || typeof right !== 'object' ||
      Array.isArray(left) !== Array.isArray(right)) return false
  const keys = Object.keys(left)
  return keys.length === Object.keys(right).length &&
    keys.every(key => Object.hasOwn(right, key) && sameSnapshot(left[key], right[key]))
}

function sameAttachment(current, port, result) {
  if (!current || current.port !== port || result.sync.disposition === 'committed') return false
  const p = result.presentation
  return sameSector(current.sector, p.sector) &&
    current.state.planKey === p.planKey && current.state.revision === p.revision &&
    sameSnapshot(current.state, result.next)
}

// Remove all work from ownership before calling host code. Attempt every
// disposer even if one fails, then report the first failure to the caller.
function drain(actions) {
  let failed = false
  let first
  for (const action of actions) {
    try {
      action()
    } catch (error) {
      if (!failed) first = error
      failed = true
    }
  }
  if (failed) throw first
}

function retire(current, transferred) {
  current.slot.dispatch = null
  const actions = [current.unsubscribe]
  for (const item of current.pending) {
    actions.push(item.buffer)
    if (item !== transferred) actions.push(item.temporary)
  }
  current.pending.length = 0
  current.state = null
  current.port = null
  current.unsubscribe = null
  drain(actions)
}

// The owner alone transfers a bundle. A staged buffer can go away after
// upload, while the matching temporary handle has become the live bundle.
// Newer reservations retire older work even if old collision remains.
function reconcilePending(current, result) {
  const actions = []
  const remaining = []
  const p = result.presentation
  for (const item of current.pending) {
    const bound = result.events.some(event => event.type === 'bind' &&
      event.handle === item.handle && event.epoch === item.epoch)
    if (bound) {
      actions.push(item.buffer)
    } else if (p.status === 'released' || (p.epoch !== null &&
        (item.epoch < p.epoch || (item.epoch === p.epoch && p.status !== 'pending')))) {
      actions.push(item.buffer, item.temporary)
    } else {
      remaining.push(item)
    }
  }
  current.pending = remaining
  return actions
}

// A discard receipt returns sender-owned work. Both entry paths use the
// same fence. A matching handle in a different snapshot, sector or epoch
// cannot authorize cleanup. Only the locally checked receipt is consulted.
function discard(current, input, result) {
  const handles = result.receipt.discard
  if (!current || !Array.isArray(handles) || handles.length !== 1 ||
      !sameSnapshot(current.state, result.next)) return
  const epoch = Object.getOwnPropertyDescriptor(input, 'epoch')
  const sector = Object.getOwnPropertyDescriptor(input, 'sector')
  if (!epoch || !Object.hasOwn(epoch, 'value') || !sector ||
      !Object.hasOwn(sector, 'value') || !sameSector(current.sector, sector.value)) return
  const index = current.pending.findIndex(item => item.handle === handles[0] &&
    item.epoch === epoch.value)
  if (index < 0) return
  const [item] = current.pending.splice(index, 1)
  drain([item.buffer, item.temporary])
}

// One session belongs to one host viewport. subscribe returns an unsubscribe
// function. publish accepts a detached save and ordered effects together.
// The initial installation result and opaque token go directly to the caller.
// A replacement can also return cleanupError from the retired session. The
// returned token still owns the new subscription and can always close it.
// Releasing a sector leaves the viewport available for the next visit.
releaseSetResidency.session = function session() {
  let active = null
  let changing = false

  function dispatch(token, input, context) {
    const current = active
    if (!current || current.token !== token || changing) return null
    changing = true
    try {
      // Keep the attachment's sector fence even before the first ready.
      const result = releaseSetResidency(copy(current.state), input, context)
      if (!result.ok) {
        discard(current, input, result)
        return result
      }
      if (!sameSector(current.sector, result.presentation.sector)) {
        return failure(copy(current.state), 'target_conflict', 'input.sector')
      }
      if (result.sync.disposition !== 'committed') return result
      const transferred = result.events.find(event => event.type === 'bind')
      if (transferred && current.pending.some(item => item.handle === transferred.handle &&
          item.epoch !== transferred.epoch)) {
        return failure(copy(current.state), 'handle_conflict', 'context.handle')
      }
      const next = copy(result.next)
      const update = copy(result)
      // A host failure before acceptance leaves the previous revision,
      // receipt and staged work intact for an unchanged retry.
      current.port.publish(update)
      current.state = next
      drain(reconcilePending(current, result))
      return result
    } finally {
      changing = false
    }
  }

  function attach(port, state, input, context) {
    if (changing) return failure(state, 'session_busy', 'session')
    let result = releaseSetResidency(state, input, context)
    if (!result.ok) {
      // A delayed completion can be delivered during reconnection. Keep
      // the old port installed and revoke the matched work before invoking
      // either disposer. The same refusal can then be retried safely.
      if (active && result.receipt.discard && port &&
          typeof port.subscribe === 'function' && typeof port.publish === 'function') {
        changing = true
        try {
          discard(active, input, result)
        } finally {
          changing = false
        }
      }
      return result
    }
    if (!port || typeof port.subscribe !== 'function' || typeof port.publish !== 'function') {
      return failure(state, 'invalid_session', 'session.port')
    }
    // Subscription identity changes when a window reconnects. The accepted
    // journal belongs to the world and sector, independent of that port.
    const sameStream = active && active.state.planKey === result.next.planKey &&
      sameSector(active.sector, result.presentation.sector)
    const baseMatches = sameStream && sameSnapshot(active.state, state)
    if (sameStream) {
      const live = active.state
      const conflict = () => failure(state, 'revision_conflict', 'state.revision')
      if (result.next.revision === live.revision && !sameSnapshot(result.next, live)) {
        return conflict()
      }
      const accepted = live.stream?.journal.find(row => row.receipt.id === context.id)
      if (result.sync.disposition === 'committed' && accepted) {
        // Verify the entire command with the owner, including generation and
        // payer. Preserve newer state when an older packet arrives late.
        const local = {}
        for (const key of Object.keys(context)) {
          if (!['requestId', 'generation', 'role', 'reply'].includes(key)) local[key] = context[key]
        }
        const replay = releaseSetResidency(copy(live), input, local)
        if (!replay.ok || replay.sync.disposition !== 'acknowledged' || replay.events.length ||
            replay.receipt.revision !== result.receipt.revision) return conflict()
        result = replay
      } else if (result.sync.disposition === 'committed' && !baseMatches) {
        // A fresh release or bind owns only the resources of its exact base.
        // Revision N+1 alone says nothing about which copy of N was used.
        return conflict()
      }
      if (sameAttachment(active, port, result)) return {ok: true, token: active.token, result}
    }
    // Only a new bind calculated from this exact snapshot can transfer a
    // staged allocation. A restored snapshot or another visit may name the
    // same handle. Leave ownership with the caller until it can disambiguate.
    const resident = result.next.stream?.active
    const staged = resident && active?.pending.find(item => item.handle === resident.handle)
    if (staged && (staged.epoch !== resident.epoch ||
        !sameSector(active.sector, result.presentation.sector) ||
        !result.events.some(e => e.type === 'bind' && e.handle === staged.handle && e.epoch === staged.epoch) ||
        !baseMatches)) {
      return failure(state, 'handle_conflict', 'context.handle')
    }
    // An inspection or an acknowledgement cannot advance a live stream.
    // Load a different save into a new session, after closing this one.
    if (sameStream && result.sync.disposition !== 'committed' &&
        result.next.revision !== active.state.revision) {
      return failure(state, 'revision_conflict', 'state.revision')
    }
    changing = true
    try {
      const token = Object.freeze({})
      const slot = {dispatch: null}
      const next = {
        port, token, slot, state: copy(result.next), sector: result.presentation.sector.slice(),
        pending: [], unsubscribe: null
      }
      const unsubscribe = port.subscribe(listenerFor(slot))
      if (typeof unsubscribe !== 'function') return failure(state, 'invalid_session', 'session.unsubscribe')
      next.unsubscribe = unsubscribe
      const previous = active
      active = next
      slot.dispatch = (request, envelope) => dispatch(token, request, envelope)
      if (previous) {
        try {
          retire(previous, staged)
        } catch (cleanupError) {
          // The old slot is already revoked and all of its disposers have
          // been attempted. Preserve access to the installed replacement.
          return {ok: true, token, result, cleanupError}
        }
      }
      return {ok: true, token, result}
    } finally {
      changing = false
    }
  }

  // A false return leaves ownership with the caller. Late completions can
  // be staged for disposal before forwarding the actual stale reply.
  function stage(token, epoch, handle, buffer, temporary) {
    if (changing || !active || active.token !== token || !epochNumber(epoch) || !id(handle) ||
        typeof buffer !== 'function' || typeof temporary !== 'function' ||
        active.pending.some(item => item.handle === handle) ||
        active.state.stream?.journal.some(entry => entry.handle === handle)) return false
    active.pending.push({epoch, handle, buffer, temporary})
    return true
  }

  function snapshot(token) {
    return active && active.token === token ? copy(active.state) : null
  }

  function exit(token) {
    if (changing || !active || active.token !== token) return false
    changing = true
    try {
      const previous = active
      active = null
      retire(previous)
      return true
    } finally {
      changing = false
    }
  }

  return {attach, stage, snapshot, exit}
}
