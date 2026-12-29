/**
 * Passenger, vehicle and cargo transfer proposal. The host publishes the
 * returned snapshot and its event atomically. This aggregate owns one
 * carrier, its driver, its travelling group and one payer's fare account.
 * An occupied service has a separate driver seat. The required driver
 * field is null for an unattended service (e.g. the scheduled shuttle).
 * People and serialised loads
 * exist once in the manifest. Their common frame is the safe stop until
 * lock, the carrier until landing, then the actual arrival stop.
 *
 * All eight input fields are required, non-null enumerable data fields.
 * IDs are nonempty opaque strings, compared exactly within the saved world.
 * trip identifies one leg for its lifetime. carrier identifies the vehicle.
 * party is the ordered passenger ID array, actor first, including dependents.
 * loads is the ordered cargo ID array, possibly empty. from is the current
 * safe stop ID. to is the reserved destination ID. hold is a unique fare
 * and clearance reservation ID. phase is reserved, locked, moving, landed,
 * released or cancelled. Cancellation is available only before commitment.
 *
 * State is a version 1 host manifest plus an append-only command journal.
 * The mode owner supplies routes with absolute lockMs and arrivalMs for
 * this mode, quoted fare and a guaranteed alternate (possibly the origin).
 * Each directed stop pair has one offer. A later timetable needs a new
 * manifest checkpoint retaining the original journal. startMs is absolute
 * game time since Monday midnight. All times, admitted ticks, revisions,
 * epochs, currency minor units, passenger seats and whole kg are unsigned
 * safe integers. Cargo kg is positive. No conversion of legacy clocks.
 *
 * Context is authenticated by the caller. binding is the four-field ID
 * exchange projection of the resolved travel target. clock is the current
 * completed CLOCK position {mode,gameMs,tick,pending:null}. clear is the
 * current primary landing clearance. The alternate remains reserved. A
 * pending calendar page must finish before another trip command. The same
 * itinerary accepts admitted real-time and simulated calendar positions.
 * Inspect proposes the same receipt without changing state or emitting.
 * Retry with the original command ID, revision and payload, even after
 * restoring a later save. Never resubmit a cancelled trip as a new leg.
 *
 * Schedule a CLOCK departure at lockMs. Stop a simulated ride at that
 * deadline to commit the leg before continuing. Reservation and voluntary
 * cancellation close at lockMs. A new charge is possible only at lockMs.
 * After that instant, a saved reservation with no accepted lock has missed
 * departure. Reconcile it with released, which returns the unspent hold at
 * the source. Its receipt records departure_missed. An accepted lock always
 * resumes through moving and landed, even after the planned arrival time.
 * termsFrom is the zero-based history index of the first pinned offer.
 * Existing version 1 journals have no such field. Keep those rows intact
 * on upgrade. Fresh rows include the accepted route and scope so rebuilding
 * a lock cannot silently replace its timetable, fare or fallback stop.
 */
const fields = ['trip', 'carrier', 'party', 'loads', 'from', 'to', 'hold', 'phase']
const phases = ['reserved', 'locked', 'moving', 'landed', 'released', 'cancelled']
const modes = ['explore', 'survival', 'horde']
const stateFields = ['schema', 'planKey', 'actor', 'payer', 'owner', 'epoch', 'role', 'target',
  'mode', 'carrier', 'driver', 'seats', 'capacity', 'people', 'cargo', 'origin', 'funds',
  'startMs', 'routes', 'history', 'revision', 'balance', 'stop', 'active']
const contextFields = ['actor', 'payer', 'owner', 'epoch', 'authority', 'phase', 'binding',
  'clock', 'clear', 'command']
const commandFields = ['id', 'world', 'actor', 'payer', 'kind', 'target', 'revision', 'payload']
const id = x => typeof x === 'string' && x.length > 0
const count = x => Number.isSafeInteger(x) && x >= 0
const record = x => x !== null && typeof x === 'object' && !Array.isArray(x) &&
  [null, Object.getPrototypeOf({})].includes(Object.getPrototypeOf(x))
const data = (x, k) => {
  const d = Object.getOwnPropertyDescriptor(x, k)
  return d?.enumerable && Object.hasOwn(d, 'value')
}
const shape = (x, keys) => record(x) && Reflect.ownKeys(x).length === keys.length &&
  keys.every(k => data(x, k))
const copy = x => JSON.parse(JSON.stringify(x))

function list(x, valid) {
  if (!Array.isArray(x) || Object.getPrototypeOf(x) !== Array.prototype ||
      Reflect.ownKeys(x).length !== x.length + 1) return false
  for (let i = 0; i < x.length; i++) {
    if (!data(x, i) || !valid(x[i])) return false
  }
  return true
}

// Only the newly computed, bounded structure drives descent into saved data.
function same(expected, actual) {
  if (Array.isArray(expected)) {
    return list(actual, () => true) && expected.length === actual.length &&
      expected.every((v, i) => same(v, actual[i]))
  }
  if (!record(expected)) return expected === actual
  const keys = Object.keys(expected)
  return shape(actual, keys) && keys.every(k => same(expected[k], actual[k]))
}

function world(key) {
  if (!id(key)) return false
  try {
    const tuple = JSON.parse(key)
    if (!Array.isArray(tuple)) return false
    const [generator, seed] = tuple
    return id(generator) && id(seed) && seed.length <= 80 && seed.trim() === seed &&
      !/[\r\n]/.test(seed) && key === JSON.stringify([generator, seed, 'world', 1])
  } catch {
    return false
  }
}

function inputError(input) {
  if (!record(input)) return ['invalid_input', 'input']
  for (const k of fields) {
    if (!data(input, k)) return ['missing_field', 'input.' + k]
  }
  if (!shape(input, fields)) return ['unknown_field', 'input']
  for (const k of ['trip', 'carrier', 'from', 'to', 'hold']) {
    if (!id(input[k])) return ['invalid_id', 'input.' + k]
  }
  if (!phases.includes(input.phase)) return ['invalid_phase', 'input.phase']
  if (input.from === input.to) return ['same_stop', 'input.to']
  const seen = [input.carrier]
  for (const k of ['party', 'loads']) {
    const values = input[k]
    if (!list(values, () => true) || (k === 'party' && !values.length)) {
      return ['invalid_list', 'input.' + k]
    }
    for (let i = 0; i < values.length; i++) {
      const field = 'input.' + k + '[' + i + ']'
      if (!id(values[i])) return ['invalid_id', field]
      if (seen.includes(values[i])) return ['duplicate_entity', field]
      seen.push(values[i])
    }
  }
  return null
}

function validRoute(r) {
  return shape(r, ['from', 'to', 'alternate', 'fare', 'lockMs', 'arrivalMs']) &&
    [r.from, r.to, r.alternate].every(id) && r.from !== r.to && r.alternate !== r.to &&
    [r.fare, r.lockMs, r.arrivalMs].every(count) && r.arrivalMs > r.lockMs
}

function stateError(s) {
  const pinned = record(s) && Object.hasOwn(s, 'termsFrom')
  if (!shape(s, pinned ? [...stateFields, 'termsFrom'] : stateFields) || s.schema !== 1) {
    return ['invalid_state', 'state']
  }
  if (pinned && (!count(s.termsFrom) || s.termsFrom >= s.revision)) {
    return ['invalid_history', 'state.termsFrom']
  }
  if (!world(s.planKey)) return ['wrong_world', 'state.planKey']
  if (!modes.includes(s.mode)) return ['invalid_mode', 'state.mode']
  for (const k of ['actor', 'payer', 'owner', 'role', 'target', 'carrier', 'driver', 'origin', 'stop']) {
    if (k === 'driver' && s.driver === null) continue
    if (!id(s[k])) return ['invalid_id', 'state.' + k]
  }
  for (const k of ['epoch', 'seats', 'capacity', 'funds', 'startMs', 'revision', 'balance']) {
    if (!count(s[k])) return ['invalid_counter', 'state.' + k]
  }
  if (!list(s.people, id) || s.people[0] !== s.actor) return ['invalid_party', 'state.people']
  if (!list(s.cargo, c => shape(c, ['id', 'serial', 'kg']) && id(c.id) && id(c.serial) &&
    count(c.kg) && c.kg > 0)) return ['invalid_load', 'state.cargo']
  const entities = [s.carrier, ...s.people, ...s.cargo.map(c => c.id)]
  if (s.driver !== null) entities.push(s.driver)
  if (entities.some((v, i) => entities.indexOf(v) !== i)) return ['duplicate_entity', 'state']
  if (s.cargo.some((v, i) => s.cargo.findIndex(c => c.serial === v.serial) !== i)) {
    return ['duplicate_serial', 'state.cargo']
  }
  if (!list(s.routes, validRoute)) return ['invalid_route', 'state.routes']
  if (s.routes.some((r, i) => s.routes.findIndex(a => a.from === r.from && a.to === r.to) !== i)) {
    return ['ambiguous_route', 'state.routes']
  }
  if (!list(s.history, record) || s.history.length !== s.revision) {
    return ['invalid_history', 'state.history']
  }
  return null
}

function contextError(s, input, c) {
  if (!shape(c, contextFields)) return ['invalid_context', 'context']
  if (c.authority !== 'host') return ['invalid_authority', 'context.authority']
  if (!['inspect', 'commit'].includes(c.phase)) return ['invalid_phase', 'context.phase']
  for (const k of ['actor', 'payer', 'owner', 'epoch']) {
    if (c[k] !== s[k]) return ['wrong_' + k, 'context.' + k]
  }
  const binding = {schema: 1, planKey: s.planKey, role: s.role, entity: s.target}
  if (!same(binding, c.binding)) return ['wrong_role', 'context.binding']
  if (typeof c.clear !== 'boolean') return ['invalid_clearance', 'context.clear']
  const p = c.clock
  if (!shape(p, ['mode', 'gameMs', 'tick', 'pending']) || !count(p.gameMs) || !count(p.tick)) {
    return ['invalid_clock', 'context.clock']
  }
  if (p.mode !== s.mode) return ['mode_conflict', 'context.clock.mode']
  if (p.pending !== null) return ['pending_clock', 'context.clock.pending']
  const cmd = c.command
  if (!shape(cmd, commandFields) || !id(cmd.id) || !count(cmd.revision)) {
    return ['invalid_command', 'context.command']
  }
  if (cmd.world !== s.planKey) return ['wrong_world', 'context.command.world']
  if (cmd.actor !== s.actor) return ['wrong_actor', 'context.command.actor']
  if (cmd.payer !== s.payer) return ['wrong_payer', 'context.command.payer']
  if (cmd.kind !== 'settleJourney') return ['wrong_kind', 'context.command.kind']
  if (cmd.target !== input.trip) return ['wrong_target', 'context.command.target']
  if (!same(input, cmd.payload)) return ['payload_mismatch', 'context.command.payload']
  return null
}

function reserveError(s, current, input, route, row, used, historical) {
  if (current.active) return ['busy', 'input.carrier']
  if (used.some(r => r.input.trip === input.trip)) return ['trip_used', 'input.trip']
  if (used.some(r => r.input.hold === input.hold)) return ['hold_used', 'input.hold']
  if (input.from !== current.stop) return ['wrong_source', 'input.from']
  if (!route) return ['unknown_route', 'input.to']
  if (row.gameMs > route.lockMs || (!historical && row.gameMs === route.lockMs)) {
    return ['departure_missed', 'context.clock.gameMs']
  }
  if (!row.clear) return ['landing_unavailable', 'context.clear']
  if (input.party.length > s.seats) return ['seat_capacity', 'input.party']
  let remaining = s.capacity
  for (const cargo of s.cargo) {
    if (cargo.kg > remaining) return ['load_capacity', 'input.loads']
    remaining -= cargo.kg
  }
  if (route.fare > current.balance) return ['insufficient_fare', 'input.hold']
  return null
}

function missedRelease(active, input, row) {
  return active.phase === 'reserved' && input.phase === 'released' && row.gameMs > active.lockMs
}

function transitionError(active, input, row, historical) {
  if (!active) return ['no_reservation', 'input.trip']
  for (const k of ['trip', 'hold', 'from', 'to']) {
    if (active[k] !== input[k]) return ['itinerary_conflict', 'input.' + k]
  }
  if (input.phase === 'cancelled') {
    if (active.phase !== 'reserved' || (!historical && row.gameMs >= active.lockMs)) {
      return ['committed_leg', 'input.phase']
    }
    return null
  }
  if (missedRelease(active, input, row)) return null
  if (phases.indexOf(input.phase) !== phases.indexOf(active.phase) + 1) {
    return ['invalid_transition', 'input.phase']
  }
  if (input.phase === 'locked') {
    if (row.gameMs < active.lockMs) return ['waiting', 'context.clock.gameMs']
    if (!historical && row.gameMs > active.lockMs) {
      return ['departure_missed', 'context.clock.gameMs']
    }
    if (!row.clear) return ['landing_unavailable', 'context.clear']
  }
  if (input.phase === 'landed' && row.gameMs < active.arrivalMs) {
    return ['waiting', 'context.clock.gameMs']
  }
  return null
}

// Reconstruct from immutable manifest and accepted observations. A history
// row contains no nested snapshot. Replay also checks the cached position.
// The historical flag is internal and never comes from a command or context.
function apply(s, current, row, used, historical = false) {
  const {input, gameMs, tick, clear} = row
  const {trip, carrier, party, loads, from, to, hold, phase} = input
  if (gameMs < current.gameMs || tick < current.tick) {
    return {error: ['clock_regression', 'context.clock']}
  }
  if (carrier !== s.carrier) return {error: ['wrong_carrier', 'input.carrier']}
  if (!same(s.people, party)) return {error: ['party_conflict', 'input.party']}
  if (!same(s.cargo.map(c => c.id), loads)) return {error: ['load_conflict', 'input.loads']}
  let {active, stop, balance} = current
  let charged = 0
  let missed = false
  if (phase === 'reserved') {
    const route = s.routes.find(r => r.from === from && r.to === to)
    const error = reserveError(s, current, input, route, row, used, historical)
    if (error) return {error}
    active = {...route, trip, hold, phase, held: route.fare}
  } else {
    const error = transitionError(active, input, row, historical)
    if (error) return {error}
    missed = missedRelease(active, input, row)
    if (phase === 'locked') {
      charged = active.held
      balance -= charged
      active = {...active, held: 0}
    }
    if (phase === 'landed') stop = clear ? active.to : active.alternate
    active = phase === 'cancelled' || phase === 'released' ? null : {...active, phase}
  }
  const revision = current.revision + 1
  const frame = phase === 'locked' || phase === 'moving' ? 'carrier' : 'stop'
  const receipt = {commandId: row.id, revision, trip, hold, carrier, driver: s.driver,
    party, cargo: s.cargo, phase, stop, frame, payer: s.payer, charged,
    held: active?.held ?? 0, balance, gameMs, tick}
  if (!historical) {
    const {alternate, fare, lockMs, arrivalMs} = active ?? current.active
    receipt.terms = {planKey: s.planKey, mode: s.mode, role: s.role, target: s.target,
      owner: s.owner, epoch: s.epoch, from, to, alternate, fare, lockMs, arrivalMs}
  }
  if (missed) receipt.outcome = 'departure_missed'
  return {position: {active, stop, balance, revision, gameMs, tick}, receipt}
}

function recover(s) {
  let position = {active: null, stop: s.origin, balance: s.funds, revision: 0,
    gameMs: s.startMs, tick: 0}
  const used = []
  for (let i = 0; i < s.history.length; i++) {
    const row = s.history[i]
    const error = ['invalid_history', 'state.history[' + i + ']']
    if (!shape(row, ['id', 'input', 'gameMs', 'tick', 'clear', 'receipt']) ||
      !id(row.id) || !count(row.gameMs) || !count(row.tick) || typeof row.clear !== 'boolean' ||
      inputError(row.input) || used.some(r => r.id === row.id)) return {error}
    const historical = i < (s.termsFrom ?? s.history.length)
    const result = apply(s, position, row, used, historical)
    if (result.error || !same(result.receipt, row.receipt)) return {error}
    used.push(row)
    position = result.position
  }
  for (const k of ['active', 'stop', 'balance', 'revision']) {
    if (!same(position[k], s[k])) return {error: ['invalid_history', 'state.' + k]}
  }
  return {position, used}
}

export function settleJourney(state, input, context) {
  let previous = null
  const refuse = (reason, field) => ({ok: false, next: state, events: [], reason,
    receipt: {field, previous}})
  const malformed = stateError(state)
  if (malformed) return refuse(...malformed)
  const saved = recover(state)
  if (saved.error) return refuse(...saved.error)
  if (saved.used.length) previous = copy(saved.used.at(-1).receipt)
  const invalid = inputError(input) || contextError(state, input, context)
  if (invalid) return refuse(...invalid)
  const {command, clock, clear} = context
  const index = saved.used.findIndex(r => r.id === command.id)
  if (index >= 0) {
    const old = saved.used[index]
    if (command.revision !== index || !same(old.input, input)) {
      return refuse('id_conflict', 'context.command.id')
    }
    return {ok: true, next: state, events: [], reason: null, receipt: copy(old.receipt)}
  }
  if (command.revision !== state.revision) return refuse('stale_revision', 'context.command.revision')
  if (state.history.length >= 4294967295) return refuse('overflow', 'state.history')
  const row = {id: command.id, input, gameMs: clock.gameMs, tick: clock.tick, clear}
  const result = apply(state, saved.position, row, saved.used)
  if (result.error) return refuse(...result.error)
  const receipt = copy(result.receipt)
  if (context.phase === 'inspect') {
    return {ok: true, next: state, events: [], reason: null, receipt}
  }
  const {active, stop, balance, revision} = result.position
  const history = [...state.history, {...row, receipt}]
  const termsFrom = state.termsFrom ?? state.revision
  const next = copy({...state, active, stop, balance, revision, history, termsFrom})
  const event = {id: JSON.stringify([state.planKey, 'trip', input.trip, input.phase]),
    cause: command.id, owner: state.owner, kind: input.phase, trip: input.trip,
    carrier: input.carrier, revision, stop, charged: receipt.charged}
  if (receipt.outcome) event.outcome = receipt.outcome
  return {ok: true, next, events: [event], reason: null, receipt}
}
