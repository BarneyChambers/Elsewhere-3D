import { migrateChooseRoutine } from './migrate.js'

// The transaction belongs to the host. Only diagnostics is suitable for a
// public explanation. Never copy arbitrary command, player or save fields.
const data = (row, key) => Object.getOwnPropertyDescriptor(row, key)?.value

function projection(receipt) {
  if (!receipt) return null
  const { resident, tier, activity, place, door, socket, edge, elapsedMs, side, from, to } = receipt
  return { resident, tier, activity, place, door, socket, edge, elapsedMs, side, from, to }
}

function changes(state, result) {
  const { next, events, receipt } = result
  if (next === state) {
    return { revision: 0, history: 0, routines: 0, events: 0, migrated: [], before: null, after: null }
  }
  const selected = row => row.resident === receipt.resident
  const migrated = []
  for (const [i, row] of state.history.entries()) {
    if (!Object.hasOwn(row, 'journey') && Object.hasOwn(next.history[i], 'journey')) {
      migrated.push(row.receipt.revision)
    }
  }
  return {
    revision: next.revision - state.revision,
    history: next.history.length - state.history.length,
    routines: next.routines.length - state.routines.length,
    events: events.length,
    migrated,
    before: projection(state.routines.find(selected)),
    after: projection(next.routines.find(selected))
  }
}

// Evaluate alternatives only while the original snapshot is available.
function rankedReasons(state, input, context, winner) {
  const rows = []
  for (let i = 0; i < input.length; i++) {
    const row = data(input, String(i))
    const command = data(row, 'command')
    rows.push({ command, id: data(command, 'id'), priority: data(row, 'priority') })
  }
  rows.sort((a, b) => {
    if (a.priority !== b.priority) return a.priority > b.priority ? -1 : 1
    if (a.id === b.id) return 0
    return a.id < b.id ? -1 : 1
  })
  const chosen = rows.find(row => row.id === winner)
  const rejected = []
  for (const row of rows) {
    if (row === chosen) continue
    const alternative = migrateChooseRoutine(state, [{ priority: row.priority, command: row.command }], context)
    const reason = alternative.ok
      ? row.priority === chosen.priority ? 'id_tiebreak' : 'lower_priority'
      : alternative.reason
    rejected.push({ commandId: row.id, reason, field: alternative.ok ? null : alternative.receipt.field })
    if (rejected.length === 2) break
  }
  return rejected
}

function availability(state, receipt) {
  const place = state.places.find(site => site.id === receipt.destination)
  if (!place) return 'absent'
  if (!place.legal) return 'illegal_door'
  if (!place.open) return 'closed'
  if (!place.usable) return 'unusable_socket'
  const others = state.routines.filter(row => row.resident !== receipt.resident)
  if (others.some(row => row.door === place.door)) return 'door_reserved'
  if (others.some(row => row.socket === place.socket)) return 'socket_reserved'
  return 'unavailable'
}

function placeReasons(receipt, diversion) {
  const { home, destination, fallback, place, weather, redirected } = receipt
  const rejected = []
  if (place !== home) rejected.push({ place: home, reason: 'away_window' })
  if (place !== destination) {
    let reason = 'home_window'
    if (redirected) reason = weather === 'storm' ? 'storm' : diversion
    rejected.push({ place: destination, reason })
  }
  if (place !== fallback) {
    rejected.push({ place: fallback, reason: place === home ? 'home_window' : 'destination_available' })
  }
  return rejected
}

// Save only the information missing from the accepted receipt. The decision
// travels with its history row, outside the contract's exact journey shape.
// A later command can change routes, reservations, opening hours and budgets.
function decide(state, input, context, receipt) {
  const ranked = Array.isArray(input) ? rankedReasons(state, input, context, receipt.commandId) : []
  const diversion = receipt.redirected && receipt.weather === 'clear' ? availability(state, receipt) : null
  return { version: 1, ranked, diversion }
}

const diversions = ['absent', 'illegal_door', 'closed', 'unusable_socket', 'door_reserved', 'socket_reserved', 'unavailable']
const reasons = [
  'lower_priority', 'id_tiebreak', 'invalid_input', 'invalid_id', 'invalid_purpose', 'invalid_window',
  'invalid_route', 'invalid_edge', 'invalid_destination', 'invalid_fallback', 'missing_field',
  'invalid_command', 'command_mismatch', 'invalid_revision', 'payload_mismatch', 'id_conflict',
  'stale_revision', 'time_reversed', 'home_mismatch', 'incompatible_role', 'invalid_home',
  'unreachable', 'travel_outside_day', 'tier_full', 'unavailable', 'unknown_resident',
  'invalid_binding', 'no_eligible_binding', 'invalid_context', 'stale_generation', 'incomplete_journey'
]
const fields = [
  'input', 'input.resident', 'input.home', 'input.shift', 'input.shift.start', 'input.shift.end',
  'input.purpose', 'input.destination', 'input.route', 'input.fallback', 'context', 'context.binding',
  'context.tier', 'context.clock.gameMs', 'context.generation', 'context.binding.generation',
  'context.command', 'context.command.id', 'context.command.kind', 'context.command.actor',
  'context.command.payer', 'context.command.world', 'context.command.target',
  'context.command.revision', 'context.command.payload'
]

// Older rows establish the outcome but may lack the original refusal facts.
// Never substitute a fresh evaluation or expose arbitrary saved properties.
function savedDecision(row) {
  const saved = row.decision
  const empty = { ranked: [], diversion: 'unavailable' }
  if (!saved || saved.version !== 1 || !Array.isArray(saved.ranked) || saved.ranked.length > 2) return empty
  const ranked = []
  for (const item of saved.ranked) {
    if (!item || typeof item !== 'object') return empty
    const { commandId, reason, field } = item
    if (typeof commandId !== 'string' || !commandId || commandId.trim() !== commandId || /[\r\n]/.test(commandId) ||
      commandId === row.receipt.commandId || ranked.some(other => other.commandId === commandId) ||
      !reasons.includes(reason)) return empty
    if (reason === 'lower_priority' || reason === 'id_tiebreak') {
      if (field !== null) return empty
    } else if (typeof field !== 'string' || (!fields.includes(field) &&
      !/^input\.route\[[0-9]{1,3}\]$/.test(field) && !/^state\.history\[[0-9]+\]\.journey$/.test(field))) return empty
    ranked.push({ commandId, reason, field })
  }
  return { ranked, diversion: diversions.includes(saved.diversion) ? saved.diversion : 'unavailable' }
}

export function diagnosticsChooseRoutine(state, input, context) {
  const result = migrateChooseRoutine(state, input, context)
  const delta = changes(state, result)
  if (!result.ok) {
    const diagnostics = {
      version: 1, chosen: null, rejected: [], delta,
      refusal: { reason: result.reason, field: result.receipt.field }
    }
    return { ...result, diagnostics }
  }
  const { receipt } = result
  const previous = state.history.find(row => row.receipt.commandId === receipt.commandId)
  const decision = previous ? savedDecision(previous) : decide(state, input, context, receipt)
  const chosen = {
    commandId: receipt.commandId,
    revision: receipt.revision,
    redirected: receipt.redirected,
    ...projection(receipt)
  }
  const rejected = decision.ranked.map(({ commandId, reason, field }) => ({ commandId, reason, field }))
  if (rejected.length < 2) {
    rejected.push(...placeReasons(receipt, decision.diversion).slice(0, 2 - rejected.length))
  }
  const diagnostics = { version: 1, chosen, rejected, delta, refusal: null }
  if (result.next === state) return { ...result, diagnostics }
  const history = result.next.history.slice()
  history[history.length - 1] = { ...history.at(-1), decision }
  return { ...result, next: { ...result.next, history }, diagnostics }
}
