import {syncSettleJourney} from './sync.js'

const copy = value => JSON.parse(JSON.stringify(value))
const methods = ['listen', 'unlisten', 'dispose', 'update']

function obsolete() {
  return {ok: false, events: [], reason: 'inactive_session', receipt: {field: 'session'}}
}

function refusal(state, reason, field) {
  return {ok: false, next: state, events: [], reason, receipt: {field}}
}

// Ports own their external subscription and any temporary native handles.
// Capture their methods once. Never invoke accessors while checking a port.
function readPort(port) {
  if (!port || typeof port !== 'object' || Array.isArray(port)) return null
  const result = {}
  for (const key of methods) {
    const descriptor = Object.getOwnPropertyDescriptor(port, key)
    if (!descriptor || typeof descriptor.value !== 'function') return null
    result[key] = descriptor.value.bind(port)
  }
  return result
}

// A queued notification retains only this cell once its entry is detached.
function listenerFor(cell) {
  return reply => {
    if (!cell.deliver) return obsolete()
    return cell.deliver(reply, false)
  }
}

function detach(entry) {
  entry.cell.deliver = null
  const {port, listener} = entry
  entry.request = null
  entry.port = null
  entry.source = null
  entry.listener = null
  try {
    port.unlisten(listener)
  } finally {
    port.dispose()
  }
}

// Both the one-shot consumer and the live subscription use this same
// read-only operation. Only an explicit recovery can omit the envelope.
function resolve(state, input, context, reply, recovering) {
  if (!recovering && reply === undefined) return refusal(state, 'invalid_reply', 'reply')
  const result = syncSettleJourney(state, input, context, reply)
  if (!result.ok) return result
  if (context.phase !== 'commit') return refusal(state, 'invalid_phase', 'context.phase')
  return result
}

/**
 * With no arguments, open one controller per consumer lifetime. With a
 * request, consume a single envelope or recover the omitted reply from the
 * authenticated checkpoint. Neither path publishes a settlement event.
 *
 * Each attachment transfers a fresh port to the controller. listen registers
 * a callback, unlisten removes that exact callback and dispose releases the
 * port's buffers and handles. update receives a detached replacement display.
 * These synchronous port methods must not throw. A rejected attachment
 * leaves its port with the caller.
 *
 * A valid response consumes the attachment before update runs. A refused
 * response leaves it available for a corrected envelope. Call exit when
 * leaving the consumer, even with a pending reservation.
 */
export function releaseSettleJourney(...request) {
  if (request.length) {
    const [state, input, context, reply] = request
    if (request.length > 4) return refusal(state, 'invalid_request', 'request')
    return resolve(state, input, context, reply, request.length === 3)
  }
  let active = null
  let closed = false
  let changing = false

  function remove() {
    const previous = active
    active = null
    if (previous) detach(previous)
  }

  function deliver(entry, reply, recovering) {
    if (closed || changing || entry !== active) return obsolete()
    const {state, input, context} = entry.request
    const result = resolve(state, input, context, reply, recovering)
    // Refusals contain the receiver's state. Protect the retained request
    // from subsequent edits to a rejected envelope's response.
    if (!result.ok) return {...result, next: copy(state)}
    if (closed || entry !== active) return obsolete()
    const update = entry.port.update
    changing = true
    try {
      remove()
    } finally {
      changing = false
    }
    if (closed) return obsolete()
    update(copy(result))
    return result
  }

  function attach(state, input, context, port) {
    if (closed || changing) return obsolete()
    // Validate the complete request before replacing any existing listener.
    const checked = resolve(state, input, context, undefined, true)
    if (!checked.ok) return checked
    const connection = readPort(port)
    if (!connection) return refusal(state, 'invalid_port', 'port')
    if (active && active.source === port) return refusal(state, 'port_in_use', 'port')
    const snapshot = copy({state, input, context})
    const cell = {deliver: null}
    const entry = {request: snapshot, port: connection, source: port, cell, listener: listenerFor(cell)}
    cell.deliver = (reply, recovering) => deliver(entry, reply, recovering)
    changing = true
    try {
      remove()
      if (closed) return obsolete()
      active = entry
    } finally {
      changing = false
    }
    // A listener can synchronously receive an already available reply.
    try {
      connection.listen(entry.listener)
    } catch (error) {
      if (active === entry) remove()
      throw error
    }
    return {ok: true, events: [], reason: null, receipt: {
      commandId: snapshot.context.command.id, revision: snapshot.context.command.revision
    }}
  }

  function recover() {
    if (!active || changing || closed) return obsolete()
    return deliver(active, undefined, true)
  }

  function exit() {
    if (closed) return
    closed = true
    remove()
  }

  return {attach, recover, exit}
}
