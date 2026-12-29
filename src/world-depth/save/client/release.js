import { syncRestoreLedger } from './sync.js'

// Transport callbacks retain one revocable cell. Clear it before invoking
// removal code, including when registration fails after a synchronous push.
function forwardingCell() {
  let dispatch = null
  return {
    notify: (...args) => dispatch ? dispatch(...args) : false,
    bind: fn => { dispatch = fn },
    clear: () => { dispatch = null }
  }
}

function drain(releases) {
  let failed = false
  let failure
  while (releases.length) {
    const release = releases.pop()
    try {
      release()
    } catch (error) {
      if (!failed) failure = error
      failed = true
    }
  }
  if (failed) throw failure
}

// Validate while the transport still owns its arguments. A source can reuse
// those buffers immediately after notify returns. Only published, reconciled
// results are eligible for presentation after registration commits.
function registration(cell, context) {
  const pending = []
  cell.bind((state, input, reply, ...saved) => {
    const result = syncRestoreLedger(state, input, context, reply, ...saved)
    if (result.ok && result.next === state) {
      pending.push({...result, next: JSON.parse(JSON.stringify(state))})
    }
    return result
  })
  return pending
}

// Each controller belongs to a single presentation owner. Tokens distinguish
// even two profiles that have reopened the same checkpoint and world key.
function controller() {
  let current = null
  let changing = false

  function retire() {
    if (!current) return false
    const entry = current
    current = null
    entry.cell.clear()
    const remove = entry.remove
    entry.remove = null
    try {
      remove()
    } finally {
      drain(entry.releases)
    }
    return true
  }

  function exit() {
    if (changing) return false
    changing = true
    try {
      return retire()
    } finally {
      changing = false
    }
  }

  // Public handles do not retain attach's arguments or disposed resources.
  function handle(token, sync) {
    return Object.freeze({
      ok: true,
      sync,
      exit: () => current?.token === token && exit(),
      retain(value, dispose) {
        if (changing || current?.token !== token || typeof dispose !== 'function') return false
        current.releases.push(() => dispose(value))
        return true
      }
    })
  }

  function invalid(state, field) {
    return {
      ok: false,
      next: state,
      events: [],
      reason: 'invalid_session',
      receipt: Object.freeze({field, recovery: 'preserve_original'})
    }
  }

  function listener(token, profile, context, initial, update) {
    let sequence = initial
    function deliver(result) {
      if (current?.token !== token) return false
      if (BigInt(result.sync.seq) <= BigInt(sequence)) return result
      // Advance before calling the consumer so a reentrant duplicate cannot
      // deliver the publication twice.
      sequence = result.sync.seq
      update(profile, result)
      return result
    }
    function notify(state, input, reply, ...saved) {
      if (current?.token !== token) return false
      // An explicitly missing reply must never become a local read.
      const result = syncRestoreLedger(state, input, context, reply, ...saved)
      if (!result.ok || result.next !== state) return result
      return deliver(result)
    }
    return {deliver, notify}
  }

  function attach(profile, state, input, context, subscribe, update) {
    if (changing) return invalid(state, 'session')
    if (typeof profile !== 'string' || !profile.length) return invalid(state, 'profile')
    if (typeof subscribe !== 'function') return invalid(state, 'subscribe')
    if (typeof update !== 'function') return invalid(state, 'update')
    const opened = syncRestoreLedger(state, input, context)
    if (!opened.ok) return opened
    if (opened.next !== state) return invalid(state, 'state.active')
    const bound = JSON.parse(JSON.stringify(context))
    const token = {}
    const cell = forwardingCell()
    const pending = registration(cell, bound)
    const active = listener(token, profile, bound, opened.sync.seq, update)
    let committed = false
    changing = true
    try {
      // Keep the old listener live until the replacement has a remover.
      // Registration and removal can both synchronously publish a new head.
      const remove = subscribe(cell.notify)
      if (typeof remove !== 'function') return invalid(state, 'subscribe')
      try {
        retire()
      } catch (error) {
        cell.clear()
        remove()
        throw error
      }
      current = {token, cell, remove, releases: []}
      cell.bind(active.notify)
      committed = true
    } finally {
      changing = false
      if (!committed) {
        cell.clear()
        pending.length = 0
      }
    }
    // Updates can replace or exit the session. The same token and sequence
    // guard covers these queued results and subsequent transport callbacks.
    try {
      for (const result of pending) active.deliver(result)
    } catch (error) {
      if (current?.token === token) exit()
      throw error
    } finally {
      pending.length = 0
    }
    return handle(token, opened.sync)
  }

  return Object.freeze({attach, exit})
}

// Ledger calls preserve B06's omitted versus explicitly absent reply. A
// call without arguments creates an isolated session lifecycle owner.
export function releaseRestoreLedger(...args) {
  return args.length ? syncRestoreLedger(...args) : controller()
}
