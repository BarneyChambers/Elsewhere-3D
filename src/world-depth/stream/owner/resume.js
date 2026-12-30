import {commitSetResidency} from './commit.js'

// The host can save resumeSetResidency.checkpoint(...).next before publishing
// a calculation. Its revision, journal, ownership and lastReceipt remain the
// accepted ones. Resume with that save alone, or resubmit the original command
// with the current atlas plan for a bound placement. Never save a plan, a
// projected stream, an event queue or a graphics object in the pending record.
const own = (value, name) => Object.hasOwn(value, name)
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const versions = ['game', 'atlas', 'pin', 'generator']
const samePair = (a, b) => record(a) && record(b) && versions.every(name =>
  typeof a[name] === 'string' && a[name].length > 0 && a[name] === b[name])

function copy(value) {
  if (Array.isArray(value)) return value.map(copy)
  if (!record(value)) return value
  return Object.fromEntries(Object.entries(value).map(([key, child]) => [key, copy(child)]))
}

function same(a, b) {
  if (a === b) return true
  if (Array.isArray(a)) {
    return Array.isArray(b) && a.length === b.length &&
      a.every((value, index) => own(b, index) && same(value, b[index]))
  }
  if (!record(a) || !record(b)) return false
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every(key => own(b, key) && same(a[key], b[key]))
}

// A compact save may omit occupancy gauges. Derive them from the accepted
// bundle, never from requested bytes. The commit owner reconciles the bundle
// and any supplied gauges with the journal before the result can escape.
function reopen(state) {
  if (!record(state)) return state
  const accepted = {...state}
  delete accepted.streamPending
  const stream = state.stream
  if (!record(stream) || !record(stream.visit)) return accepted
  const bytes = stream.active?.bytes ?? 0
  const retained = stream.active ? 1 : 0
  accepted.stream = {
    ...stream,
    cacheBytes: own(stream, 'cacheBytes') ? stream.cacheBytes : bytes,
    visit: {
      ...stream.visit,
      cacheBytes: own(stream.visit, 'cacheBytes') ? stream.visit.cacheBytes : bytes,
      retainedObjects: own(stream.visit, 'retainedObjects') ? stream.visit.retainedObjects : retained
    }
  }
  return accepted
}

function refuse(state, reason, field, discard) {
  const receipt = {field}
  if (discard) receipt.discard = discard
  return {ok: false, next: state, events: [], reason, receipt}
}

function tail(state) {
  const journal = state.stream?.journal
  return Array.isArray(journal) ? journal.at(-1) ?? null : null
}

// Decode the exact canonical payload written by the previous owner. This
// records measured deltas even when no observer or bundle changes. Defaults
// are explicit so a later change to a caller's defaults cannot alter replay.
function command(payload, id, seed, pair) {
  let row
  try {
    row = JSON.parse(payload)
  } catch {
    return null
  }
  if (!Array.isArray(row) || row.length !== 18) return null
  const [payer, target, expectedRevision, phase, sector, bounds, lod, consumers,
    epoch, bytes, interactions, approaches, skippedInteractive, mainThreadStalls,
    handle, frame, ground, binding] = row
  const input = {sector, bounds, lod, consumers, epoch, bytes}
  const context = {
    pair, seed, id, payer, target, expectedRevision, phase,
    interactions, approaches, skippedInteractive, mainThreadStalls
  }
  if (handle !== null) context.handle = handle
  if (frame !== null) context.frame = frame
  if (ground !== null) context.ground = ground
  if (binding !== null) context.binding = binding
  return {input, context}
}

function pendingError(state, pending) {
  const invalid = () => refuse(state, 'invalid_state', 'state.streamPending')
  if (!record(pending) || pending.schema !== 1 || !record(pending.context) ||
      !record(pending.entry) || !record(pending.entry.receipt) ||
      typeof pending.entry.payload !== 'string' || !record(pending.pair)) return invalid()
  if (pending.planKey !== state.planKey ||
      pending.planKey !== JSON.stringify([pending.pair.generator, pending.seed, 'world', 1])) {
    return refuse(state, 'version_conflict', 'state.planKey')
  }
  if (pending.revision !== state.revision) return refuse(state, 'revision_conflict', 'state.revision')
  if (!same(pending.previous, tail(state)) || !same(pending.lastReceipt, state.lastReceipt ?? null)) {
    return invalid()
  }
  const {entry} = pending
  const saved = command(entry.payload, entry.receipt.id, pending.seed, pending.pair)
  if (!saved || !same(saved.input, pending.input) || !same(saved.context, pending.context) ||
      saved.context.expectedRevision !== pending.revision || entry.receipt.revision !== pending.revision + 1 ||
      saved.context.phase === 'inspect' || entry.handle !== (saved.context.handle ?? null)) return invalid()
  return null
}

// A rejected competing ready reply must not dispose the pending command's
// own handle. The accepted journal protects every already published handle.
function rejected(state, result, pending) {
  if (pending?.entry.handle && result.receipt.discard?.includes(pending.entry.handle)) {
    return refuse(state, result.reason, result.receipt.field)
  }
  return {...result, next: state}
}

function apply(state, input, context, staging) {
  const hasPending = record(state) && own(state, 'streamPending')
  const pending = hasPending ? state.streamPending : null
  if (hasPending) {
    const error = pendingError(state, pending)
    if (error) return error
    if (input === undefined && context === undefined) {
      input = pending.input
      context = pending.context
    }
  }
  const accepted = reopen(state)
  const result = commitSetResidency(accepted, input, context)
  if (!result.ok) return rejected(state, result, pending)
  // Preserve the host's exact save on inspection and historical replay,
  // including any unrelated unpublished work. No new checkpoint is needed.
  if (result.next === accepted) return {...result, next: state}
  const entry = tail(result.next)
  if (pending) {
    const discard = context.phase === 'ready' && context.handle !== pending.entry.handle
      ? [context.handle] : undefined
    if (!samePair(context.pair, pending.pair)) {
      return refuse(state, 'version_conflict', 'context.pair', discard)
    }
    if (entry.receipt.id !== pending.entry.receipt.id || entry.payload !== pending.entry.payload) {
      return refuse(state, 'command_conflict', 'context.id', discard)
    }
    if (!same(entry, pending.entry)) return refuse(state, 'invalid_state', 'state.streamPending', discard)
  }
  if (!staging) return result
  const pair = Object.fromEntries(versions.map(name => [name, context.pair[name]]))
  const saved = command(entry.payload, entry.receipt.id, context.seed, pair)
  const streamPending = {
    schema: 1,
    planKey: state.planKey,
    revision: state.revision,
    lastReceipt: state.lastReceipt ?? null,
    previous: tail(state),
    pair,
    seed: context.seed,
    entry,
    input: saved.input,
    context: saved.context
  }
  // This receipt describes a checkpoint only. No projected receipt replaces
  // the host's last committed receipt until the resumed transition succeeds.
  return {
    ok: true,
    next: copy({...accepted, streamPending}),
    events: [],
    reason: null,
    receipt: {id: context.id, revision: state.revision, pending: true}
  }
}

export function resumeSetResidency(state, input, context) {
  return apply(state, input, context, false)
}

resumeSetResidency.checkpoint = function checkpoint(state, input, context) {
  return apply(state, input, context, true)
}
