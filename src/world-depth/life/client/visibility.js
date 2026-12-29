import { unavailableChooseRoutine } from './unavailable.js'

// The renderer owns these ephemeral references. Never deserialize a reader
// from a command or infer its privileges from the host's command context.
function audience(human, state, context, reader) {
  const access = human?.access
  if (!access || !reader || typeof reader !== 'object' || Array.isArray(reader) ||
      access.local === access.owner || access.planKey !== state?.planKey ||
      access.resident !== context?.binding?.entity || access.ownerId !== state?.owner ||
      !Number.isSafeInteger(access.generation) || access.generation < 0 ||
      access.generation !== state?.generation || access.generation !== context?.generation ||
      access.planKey !== context?.binding?.planKey || access.planKey !== human.entry?.planKey ||
      access.generation !== human.entry?.generation || access.resident !== human.entry?.id) return 'shared'
  if (reader === access.local) return 'local'
  if (reader === access.owner) return 'owner'
  return 'shared'
}

function hidden() {
  return { ok: false, events: [], reason: 'hidden', receipt: { field: 'visibility' } }
}

// Only user-correctable input failures cross the owner boundary. In
// particular, a recovery payload can contain the entire private route.
function refusal(decision) {
  const field = decision.receipt.field
  const reason = decision.reason
  const action = decision.action?.kind
  if (typeof field !== 'string' || !/^input\.(resident|home|destination|fallback|purpose|route|shift)(\.(start|end)|\[[0-9]+\])?$/.test(field)) return hidden()
  if (!['unavailable', 'invalid_fallback', 'invalid_destination', 'unreachable', 'incompatible_role',
    'invalid_edge', 'invalid_route', 'invalid_window', 'travel_outside_day', 'invalid_id', 'invalid_purpose'].includes(reason)) return hidden()
  if (!['use_fallback', 'refresh_places', 'choose_place', 'choose_visit', 'choose_route', 'change_shift', 'edit_input'].includes(action)) return hidden()
  return { ok: false, events: [], reason, receipt: { field }, action: { kind: action } }
}

// Project exactly one audience per call. Keep the B05 exchange, graph,
// diagnostics, reservation keys and all host state on the trusted side.
// A renderer replaces its previous projection, including on demotion.
export function visibilityChooseRoutine(human, state, result, context, reader) {
  const decision = unavailableChooseRoutine(human, state, result, context)
  const scope = audience(human, state, context, reader)
  if (!decision.ok) return scope === 'owner' ? refusal(decision) : hidden()
  const { pose, receipt, placement } = decision
  if (scope === 'owner') {
    return {
      ok: true, events: [], reason: null,
      receipt: {
        revision: receipt.revision, resident: receipt.resident, activity: receipt.activity,
        redirected: receipt.redirected, shift: { start: receipt.shift.start, end: receipt.shift.end }
      }
    }
  }
  if (!pose.visible) return hidden()
  if (scope === 'local') {
    return {
      ok: true, events: [], reason: null,
      pose: { resident: pose.resident, wardrobe: pose.wardrobe, activity: pose.activity, motion: pose.motion },
      placement: { x: placement.x, z: placement.z, heading: placement.heading, clip: placement.clip }
    }
  }
  // A shared viewer gets an anonymous animation category. Returning home
  // and walking out look identical. Never advertise an occupied home.
  if (pose.activity === 'rest') return hidden()
  return { ok: true, events: [], reason: null, motion: pose.motion }
}
