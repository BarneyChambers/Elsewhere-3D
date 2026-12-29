import { syncChooseRoutine } from './sync.js'

// Each owner serves one local presentation slot. Nothing here is shared
// between worlds, stored in LIFE history or used to publish a command.
function refusal(state, reason, field) {
  return { ok: false, next: state, events: [], reason, receipt: { field } }
}

function same(a, b) {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false
  if (Array.isArray(a) !== Array.isArray(b)) return false
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every(key => Object.hasOwn(b, key) && same(a[key], b[key]))
}

const copy = value => JSON.parse(JSON.stringify(value))

function binding(context) {
  const { authority, actor, payer, owner, phase } = context
  const result = { authority, actor, payer, owner, phase, binding: copy(context.binding) }
  if (Object.hasOwn(context, 'generation')) result.generation = context.generation
  return result
}

function validSession(session) {
  if (!session || typeof session.subscribe !== 'function' || typeof session.update !== 'function' ||
    typeof session.dispose !== 'function') return false
  if (session.actors === undefined && session.human === undefined) return true
  return typeof session.actors?.presentRoutine === 'function' && Boolean(session.human?.entry)
}

// A queued listener retains only its cell after retirement. In particular it
// cannot keep a human bundle, subscription, snapshot or renderer alive.
function listenerFor(cell) {
  return state => {
    const slot = cell.slot
    if (!slot || !slot.live || slot.delivering) return null
    slot.delivering = true
    try {
      // Read without a rig first. Invalid, repeated and superseded messages
      // must never move an existing body or touch a temporary scene handle.
      const preview = syncChooseRoutine(state, null, slot.context)
      if (!preview.ok) return preview
      const { receipt } = preview
      if (receipt.revision <= slot.delivered) return null
      const row = state.history[slot.initial.revision - 1]
      if (!row || !same(row.receipt, slot.initial)) {
        return refusal(state, 'receipt_mismatch', 'state.history')
      }
      if (slot.last && !same(state.history[slot.last.revision - 1]?.receipt, slot.last)) {
        return refusal(state, 'receipt_mismatch', 'state.history')
      }
      const session = slot.session
      const view = session.actors === undefined && session.human === undefined
        ? preview
        : syncChooseRoutine(state, null, slot.context, session.actors, session.human)
      if (!view.ok) return view
      if (!slot.live || cell.slot !== slot) return null
      slot.delivered = receipt.revision
      slot.last = copy(receipt)
      const update = { ok: true, events: [], reason: null, receipt: view.receipt, pose: view.pose }
      session.update(update)
      return update
    } finally {
      slot.delivering = false
    }
  }
}

function retire(cell) {
  const slot = cell?.slot
  if (!slot) return false
  cell.slot = null
  slot.live = false
  const { unsubscribe, session } = slot
  slot.unsubscribe = null
  slot.session = null
  slot.initial = null
  slot.last = null
  slot.context = null
  try {
    unsubscribe()
  } finally {
    // The session owns any transient handles and buffers, never the save or
    // a shared StreetActors instance. Release them even if detaching fails.
    session.dispose()
  }
  return true
}

// subscribe(listener) returns an unsubscribe function. Notifications carry
// complete acknowledged LIFE snapshots. update receives a detached view.
// dispose releases this session's resources. Supply actors and human together
// for fitted presentation. A replacement must have its own resource owner.
// The host separately resolves and commits via chooseRoutine or syncChooseRoutine.
function createOwner() {
  let current = null
  let changing = false

  function attach(state, input, context, session) {
    if (changing || current?.slot?.delivering) return refusal(state, 'session_busy', 'session')
    const result = syncChooseRoutine(state, input, context)
    if (!result.ok) return result
    if (!validSession(session)) return refusal(state, 'invalid_session', 'session')
    const scope = binding(context)
    const initial = copy(result.receipt)
    const receipt = {
      commandId: initial.commandId, revision: initial.revision, resident: initial.resident,
      generation: scope.generation ?? null
    }
    const attached = { ok: true, events: [], reason: null, receipt }
    const previous = current?.slot
    if (previous?.session === session) {
      if (same(previous.context, scope) && same(previous.initial, initial)) return attached
      return refusal(state, 'session_in_use', 'session')
    }
    const cell = { slot: null }
    const slot = {
      live: false, delivering: false, delivered: 0, initial, last: null,
      session, context: scope, unsubscribe: null
    }
    changing = true
    try {
      // Stage the new listener inertly. Synchronous emissions during setup
      // cannot publish an unacknowledged preview or replace a valid session.
      const listener = listenerFor(cell)
      try {
        slot.unsubscribe = session.subscribe(listener)
      } catch {
        session.dispose()
        return refusal(state, 'subscription_failed', 'session.subscribe')
      }
      if (typeof slot.unsubscribe !== 'function') {
        session.dispose()
        return refusal(state, 'subscription_failed', 'session.subscribe')
      }
      const old = current
      current = null
      cell.slot = slot
      try {
        retire(old)
      } catch (error) {
        retire(cell)
        throw error
      }
      current = cell
      slot.live = true
      return attached
    } finally {
      changing = false
    }
  }

  function exit() {
    if (changing || !current) return false
    changing = true
    const old = current
    current = null
    try {
      return retire(old)
    } finally {
      changing = false
    }
  }

  return { attach, exit }
}

// The zero-argument factory remains available to existing callers. Passing
// the local owner explicitly returns the attachment receipt directly through
// the exported adapter. Both forms use the same subscription and exit path.
export function releaseChooseRoutine(...args) {
  if (args.length === 0) return createOwner()
  const [state, input, context, session, owner] = args
  if (typeof owner?.attach !== 'function' || typeof owner.exit !== 'function') {
    return refusal(state, 'invalid_session', 'owner')
  }
  return owner.attach(state, input, context, session)
}
