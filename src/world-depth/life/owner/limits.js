import { refuseChooseRoutine } from './refuse.js'

// The contract owns numeric ranges, route length, schedule feasibility and
// reservation capacity. Keep its validation order and its refusal receipts.
// A route must also survive the host's JSON round trip without losing an
// extra entry. Array iteration and JSON both skip named array properties.
function portableRoute(route) {
  const keys = Object.keys(route)
  return keys.length === route.length && keys.every((key, index) => key === String(index))
}

export function limitsChooseRoutine(state, input, context) {
  const result = refuseChooseRoutine(state, input, context)
  if (!result.ok) return result

  if (!portableRoute(input.route)) {
    return {
      ok: false,
      next: state,
      events: [],
      reason: 'invalid_route',
      receipt: { field: 'input.route', category: 'invalid', recovery: 'resolve_route' }
    }
  }
  if (!portableRoute(context.command.payload.route)) {
    return {
      ok: false,
      next: state,
      events: [],
      reason: 'payload_mismatch',
      receipt: { field: 'context.command.payload', category: 'denied', recovery: 'rebuild_command' }
    }
  }
  return result
}
