import { allocationChooseRoutine } from './allocation.js'

// LIFE resolves the original command against the supplied world. A missing
// destination is optional, but a home, legal route and public refuge remain
// mandatory. Never edit the graph or substitute a different command payload.
function replacement(state, context, record) {
  if (!record.redirected) return null

  // The current graph can differ from the graph at acceptance. In particular,
  // the original destination may have reopened or been unloaded. Older saves
  // do not distinguish a missing provider from a closed or occupied one.
  const replay = state.history.some(row => row.receipt.commandId === context.command.id)
  let reason
  if (record.weather === 'storm') reason = 'storm'
  else if (replay) reason = 'unavailable'
  else {
    const site = state.places.find(place => place.id === record.destination)
    if (!site) reason = 'absent'
    else if (!site.open) reason = 'closed'
    else if (!site.legal) reason = 'illegal_door'
    else if (!site.usable) reason = 'unusable_socket'
    else reason = 'reserved'
  }
  return Object.freeze({ rejected: record.destination, reason, replacement: record.place })
}

// This is a read-only resolution. On refusal the host can restore the required
// provider from the same world's retained graph and retry the original input.
// Only chooseRoutine may publish the reservation and its single event.
export function repairChooseRoutine(state, input, context) {
  const result = allocationChooseRoutine(state, input, context)
  if (!result.ok) return result
  return { ...result, repair: replacement(state, context, result.record) }
}
