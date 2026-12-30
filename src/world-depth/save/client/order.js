import { progressRestoreLedger } from './progress.js'

// The caller owns a transient cursor for the current private reader. Attach
// reader by reference to the returned order before the next dispatch. Never
// serialize that reference, accept it over the wire or store it in a slot.
// On reopen start with null and the published checkpoint as the baseline.
// A null order means leave the existing cursor alone.
const freeze = Object.freeze
const none = freeze([])

function read(record, key) {
  if (!record || typeof record !== 'object') return undefined
  const field = Object.getOwnPropertyDescriptor(record, key)
  return field?.enumerable && Object.hasOwn(field, 'value') ? field.value : undefined
}

function sequence(value) {
  if (Number.isSafeInteger(value)) return value >= 0 && !Object.is(value, -0)
  return typeof value === 'string' && /^[1-9][0-9]{15,19}$/.test(value) &&
    BigInt(value) > 9007199254740991n && BigInt(value) <= 18446744073709551615n
}

function cursorFor(cursor, anchor, base, published) {
  if (cursor === null) return {seq:published, until:null}
  if (Array.isArray(cursor) || read(cursor, 'reader') !== anchor ||
      Reflect.ownKeys(cursor).length !== 3) return null
  const seq = read(cursor, 'seq')
  const until = read(cursor, 'until')
  if (!sequence(seq) || BigInt(seq) < BigInt(base) || BigInt(seq) > BigInt(published)) return null
  if (until !== null && (!sequence(until) || BigInt(until) <= BigInt(seq))) return null
  return {seq, until}
}

function output(view, order = null, checkpoint = false, display = none) {
  return freeze({...view, order:order && freeze(order), checkpoint, display:freeze(display)})
}

function stale() {
  return output({
    ok:false, status:'superseded', events:none, reason:'superseded',
    receipt:freeze({field:'cursor'}), local:null, shared:null, owner:null, cosmetic:false
  })
}

// A gap can be reported before the binding adapter checks the native anchor.
// Recheck a read of the selected slot with the same context before requesting
// anything. A missing host transition cannot stand in for that checkpoint.
function inspect(state, request, anchor) {
  const slot = read(request, 'slot')
  const input = {
    schema:read(slot, 'schema'), world:read(slot, 'world'), seq:read(slot, 'seq'),
    baseDigest:read(slot, 'baseDigest'), lead:read(slot, 'lead'), receipts:[], changes:[]
  }
  const local = {reader:anchor, slot, mode:'local', input, context:read(request, 'context')}
  return progressRestoreLedger(state, local, anchor, {request:local})
}

function missing(state, request, anchor, cursor, view) {
  const checked = inspect(state, request, anchor)
  if (!checked.ok || checked.status !== 'resolved') return output(checked)
  const seq = checked.shared.seq
  const base = read(read(read(request, 'context'), 'base'), 'seq')
  const prior = cursorFor(cursor, anchor, base, seq)
  if (!prior) return stale()
  const target = read(read(request, 'input'), 'seq')
  // Do not infer an absent revision from a malformed or backward slice.
  // Only the storage owner can supply the complete missing prefix. Retain
  // one outstanding request across duplicate and overlapping deliveries.
  if (!sequence(target) || BigInt(target) <= BigInt(seq)) return output(view)
  const outstanding = prior.until !== null && BigInt(prior.until) > BigInt(seq)
  const until = outstanding && BigInt(prior.until) > BigInt(target) ? prior.until : target
  return output(view, {seq:prior.seq, until}, !outstanding)
}

// A staged result is not publication. After storage verifies the inactive
// slot and swaps the marker, dispatch a fresh read against that checkpoint.
// Only the resolved, validated publication may advance the display cursor.
// Display contains public revision numbers only. Keep the rest of the
// progress result local, including personal progress and recovery choices.
export function orderRestoreLedger(state, request, anchor, delivery = null, cursor = null) {
  if (cursor !== null && (!anchor || typeof anchor !== 'object' || read(cursor, 'reader') !== anchor)) {
    return stale()
  }
  const view = progressRestoreLedger(state, request, anchor, delivery)
  if (!view.ok) {
    if (view.reason === 'sequence_gap') return missing(state, request, anchor, cursor, view)
    return output(view)
  }
  if (!view.shared) return output(view)
  const published = view.shared.seq
  const base = read(read(read(request, 'context'), 'base'), 'seq')
  const prior = cursorFor(cursor, anchor, base, published)
  if (!prior) return stale()
  if (view.status !== 'resolved') return output(view, prior)

  const display = []
  if (BigInt(published) > BigInt(prior.seq)) {
    // The contract has reconstructed the entire selected prefix against
    // its base. Use the original u64 representations, including strings.
    const changes = read(read(request, 'slot'), 'changes')
    const start = Number(BigInt(prior.seq) - BigInt(base))
    for (let i = start; i < changes.length; i++) {
      display.push(freeze({schema:changes[i].schema, seq:changes[i].seq}))
    }
  }
  const until = prior.until !== null && BigInt(prior.until) > BigInt(published) ? prior.until : null
  return output(view, {seq:published, until}, false, display)
}
