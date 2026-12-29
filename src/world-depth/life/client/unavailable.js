import { chooseRoutine } from '../contract.js'
import { bindChooseRoutine } from './bind.js'

// A replacement is a proposal for the host. Never publish its speculative
// resolution or manufacture a command ID on behalf of the host.
function alternative(human, state, context) {
  const input = context.command.payload
  const edge = state.edges.find(item => item.id === input.route.at(-1))
  if (!edge) return null
  for (const site of state.places) {
    if (site.kind !== 'public' || site.node !== edge.to || site.id === input.fallback ||
        site.id === input.destination || site.id === input.home || !site.legal || !site.open || !site.usable) continue
    const payload = { ...input, shift: { ...input.shift }, route: [...input.route], fallback: site.id }
    const command = { ...context.command, payload }
    const candidate = { ...context, command }
    const result = chooseRoutine(state, payload, candidate)
    if (!result.ok || result.events.length !== 1 || !result.receipt.redirected || result.receipt.place !== site.id) continue
    const bound = bindChooseRoutine(human, state, result, candidate)
    if (bound.ok) return { kind: 'use_fallback', input: payload }
  }
  return null
}

function recovery(human, state, context, reason, field) {
  switch (reason) {
    case 'unavailable':
      if (field === 'input.fallback') {
        const action = alternative(human, state, context)
        if (action) return action
      }
      return { kind: 'refresh_places', field }
    case 'invalid_fallback':
    case 'invalid_destination':
    case 'unreachable':
      return { kind: 'choose_place', field }
    case 'incompatible_role':
      return { kind: field === 'input.purpose' ? 'choose_visit' : 'choose_place', field }
    case 'invalid_edge':
    case 'invalid_route':
      return { kind: field.startsWith('receipt.') ? 'reload_street' : 'choose_route', field }
    case 'missing_place':
    case 'invalid_position':
      return { kind: 'reload_street', field }
    case 'invalid_window':
    case 'travel_outside_day':
      return { kind: 'change_shift', field }
    case 'tier_full':
      return { kind: 'refresh_budget', field }
    case 'missing_rig':
    case 'stale_generation':
    case 'wrong_role':
      return { kind: 'rebind_resident', field }
    case 'guest':
    case 'wrong_owner':
      return { kind: 'request_host', field }
    case 'id_conflict':
    case 'stale_revision':
    case 'stale_routine':
    case 'time_reversed':
      return { kind: 'reload_routine', field }
    case 'invalid_input':
    case 'invalid_id':
    case 'invalid_purpose':
      return { kind: 'edit_input', field }
    default:
      return { kind: 'refresh', field }
  }
}

// Replace the transient client view on every response. The bound decision
// validates the complete owner exchange before we use a denial to offer a
// replacement. A refusal has no pose, placement or optimistic success flag.
export function unavailableChooseRoutine(human, state, result, context) {
  const decision = bindChooseRoutine(human, state, result, context)
  const transient = { preview: null, locked: false }
  if (decision.ok) return { ...decision, ...transient, action: null }
  const { reason, receipt } = decision
  const action = recovery(human, state, context, reason, receipt.field)
  return { ...decision, ...transient, action }
}
