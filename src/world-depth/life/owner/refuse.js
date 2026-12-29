import { readChooseRoutine } from './read.js'

// Keep validation order, codes and paths with the existing LIFE owners. A
// recovery is advice to the caller, never permission to edit the saved graph.
const recovery = {
  missing_field: 'supply_field',
  invalid_input: 'correct_input',
  invalid_id: 'resolve_id',
  invalid_purpose: 'choose_purpose',
  invalid_window: 'correct_window',
  invalid_route: 'resolve_route',
  invalid_edge: 'resolve_route',
  invalid_destination: 'choose_destination',
  invalid_fallback: 'resolve_public_fallback',
  invalid_state: 'restore_snapshot',
  invalid_residents: 'restore_residents',
  invalid_places: 'restore_places',
  invalid_edges: 'restore_edges',
  invalid_budget: 'restore_budget',
  invalid_history: 'restore_snapshot',
  guest: 'request_host',
  wrong_owner: 'verify_owner',
  invalid_phase: 'correct_phase',
  invalid_tier: 'choose_tier',
  invalid_weather: 'refresh_weather',
  wrong_world: 'reopen_world',
  invalid_time: 'refresh_clock',
  unknown_resident: 'resolve_resident',
  invalid_binding: 'resolve_role',
  invalid_command: 'rebuild_command',
  command_mismatch: 'rebuild_command',
  invalid_revision: 'refresh_revision',
  payload_mismatch: 'rebuild_command',
  id_conflict: 'replay_original_command',
  stale_revision: 'refresh_revision',
  time_reversed: 'refresh_clock',
  home_mismatch: 'use_bound_home',
  incompatible_role: 'choose_compatible_activity',
  invalid_home: 'resolve_home',
  unreachable: 'resolve_route',
  travel_outside_day: 'adjust_window',
  tier_full: 'request_tier_capacity',
  unavailable: 'resolve_available_place'
}

const denials = [
  'guest', 'wrong_owner', 'wrong_world', 'command_mismatch', 'payload_mismatch',
  'id_conflict', 'stale_revision', 'time_reversed', 'home_mismatch',
  'incompatible_role', 'unreachable', 'travel_outside_day', 'tier_full', 'unavailable'
]

function missingPath(roots, field) {
  let value = roots
  for (const key of field.replace(/\[(\d+)\]/g, '.$1').split('.')) {
    if (value === null || value === undefined) return true
    if (typeof value !== 'object') return false
    if (!Object.hasOwn(value, key)) return true
    value = value[key]
  }
  return value === null || value === undefined
}

function categoryFor(state, input, context, reason, field) {
  if (reason === 'missing_field' || missingPath({ state, input, context }, field)) return 'absent'
  if (reason === 'unknown_resident') return 'absent'
  if (reason === 'invalid_edge' && Array.isArray(input.route)) {
    const index = Number(field.slice(field.indexOf('[') + 1, -1))
    const key = input.route[index]
    // Malformed and repeated IDs fail before the contract examines the graph.
    if (typeof key !== 'string' || !key || key.trim() !== key || /[\r\n]/.test(key) ||
      input.route.indexOf(key) !== index) return 'invalid'
    const edge = state.edges.find(row => row.id === key)
    return edge ? 'denied' : 'absent'
  }
  if (reason === 'invalid_home' || reason === 'invalid_fallback') {
    const key = reason === 'invalid_home' ? input.home : input.fallback
    if (reason === 'invalid_fallback' && (key === input.home || key === input.destination)) return 'invalid'
    return state.places.some(place => place.id === key) ? 'denied' : 'absent'
  }
  return denials.includes(reason) ? 'denied' : 'invalid'
}

export function refuseChooseRoutine(state, input, context) {
  const result = readChooseRoutine(state, input, context)
  if (result.ok) return result
  const { reason, receipt } = result
  const category = categoryFor(state, input, context, reason, receipt.field)
  const action = category === 'absent' && (reason === 'guest' || reason === 'wrong_owner')
    ? 'supply_host_context' : recovery[reason]
  return { ...result, receipt: { ...receipt, category, recovery: action } }
}
