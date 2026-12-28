import { schemaChooseRoutine } from './schema.js'

// Resolve against the same snapshot as a host command. Publication and the
// reservation ledger stay with chooseRoutine's committing caller.
export function readChooseRoutine(state, input, context) {
  const result = schemaChooseRoutine(state, input, context)
  if (!result.ok) return result

  const receipt = result.receipt
  const record = {
    planKey: receipt.planKey,
    resident: receipt.resident,
    role: receipt.role,
    home: receipt.home,
    occupation: receipt.occupation,
    wardrobe: receipt.wardrobe,
    socialRole: receipt.socialRole,
    memory: structuredClone(receipt.memory),
    shift: { start: receipt.shift.start, end: receipt.shift.end },
    purpose: receipt.purpose,
    destination: receipt.destination,
    route: structuredClone(receipt.route),
    fallback: receipt.fallback,
    gameMs: receipt.gameMs,
    tier: receipt.tier,
    weather: receipt.weather,
    activity: receipt.activity,
    redirected: receipt.redirected,
    place: receipt.place,
    door: receipt.door,
    socket: receipt.socket,
    edge: receipt.edge,
    elapsedMs: receipt.elapsedMs,
    side: receipt.side,
    from: receipt.from,
    to: receipt.to
  }
  return { ok: true, record, events: [], reason: null }
}
