import {settleJourney} from '../contract.js'
import {presentSettleJourney} from './present.js'

const copy = value => JSON.parse(JSON.stringify(value))

function envelope(state, context, data) {
  return {
    schema: 1,
    planKey: state.planKey,
    role: state.role,
    generation: state.epoch,
    id: context.command.id,
    data
  }
}

// Called only after the owner has validated the entire journal, including
// the cached balance, active reservation and current location. Rewind one
// row on a private copy so the existing presenter can rebuild its view.
function beforeLast(state) {
  const snapshot = copy(state)
  snapshot.history.pop()
  snapshot.revision--
  if (snapshot.termsFrom === snapshot.revision) delete snapshot.termsFrom
  const previous = snapshot.history.at(-1)
  snapshot.stop = previous ? previous.receipt.stop : snapshot.origin
  snapshot.balance = previous ? previous.receipt.balance : snapshot.funds
  snapshot.active = null
  if (previous && !['cancelled', 'released'].includes(previous.input.phase)) {
    const {from, to, trip, hold, phase} = previous.input
    const route = snapshot.routes.find(r => r.from === from && r.to === to)
    snapshot.active = {...route, trip, hold, phase, held: previous.receipt.held}
  }
  return snapshot
}

function replayContext(state, row) {
  const {actor, payer, owner, epoch, planKey, role, target, mode, revision} = state
  const {id, input, gameMs, tick, clear} = row
  return {
    actor, payer, owner, epoch, authority: 'host', phase: 'commit',
    binding: {schema: 1, planKey, role, entity: target},
    clock: {mode, gameMs, tick, pending: null},
    clear,
    command: {
      id, world: planKey, actor, payer, kind: 'settleJourney',
      target: input.trip, revision, payload: copy(input)
    }
  }
}

// Older accepted rows have no terms. Some of their lock observations are
// outside the current admission window. Display the validated observation
// directly without submitting it as a new command or modifying its receipt.
function legacyDisplay(state, row) {
  const {trip, hold, from, to, phase} = row.input
  const {revision, commandId, carrier, frame, stop, gameMs, outcome} = row.receipt
  const route = state.routes.find(r => r.from === from && r.to === to)
  const deadline = phase === 'reserved' ? route.lockMs : phase === 'moving' ? route.arrivalMs : null
  const arrival = phase === 'landed' || (phase === 'released' && !outcome)
  const offer = phase === 'released' && !outcome && state.routes.find(r =>
    r.from === stop && r.to === from && r.lockMs > gameMs && r.fare <= state.balance)
  const view = {
    phase, stop, gameMs,
    waitUntilMs: deadline > gameMs ? deadline : null,
    canCancel: phase === 'reserved' && gameMs < route.lockMs,
    disruption: outcome ?? (arrival && stop !== to ? 'alternate' : null),
    returnOffer: offer ? copy(offer) : null
  }
  const lines = [
    `Trip ${trip} · ${phase} · ${state.mode}`,
    `Route ${from} to ${to} · alternate ${route.alternate}`,
    frame === 'carrier' ? `Aboard ${carrier} · last safe stop ${stop}` : `At ${stop}`,
    `Passengers ${row.receipt.party.join(', ')}`,
    `Driver ${row.receipt.driver ?? 'unattended'}`,
    ...row.receipt.cargo.map(item => `Cargo ${item.id} (${item.serial}, ${item.kg} kg)`),
    `Balance ${row.receipt.balance} · held ${row.receipt.held} (minor units)`
  ]
  if (view.waitUntilMs !== null) lines.push(`Wait until ${view.waitUntilMs} ms`)
  if (view.canCancel) lines.push(`Cancel before ${route.lockMs} ms to release the hold`)
  if (frame === 'carrier') lines.push(`Continue the committed leg to ${to} or ${route.alternate}`)
  if (view.disruption === 'alternate') lines.push(`Diverted to ${stop}`)
  if (outcome === 'departure_missed') lines.push(`Departure missed · hold released at ${stop}`)
  if (phase === 'cancelled') lines.push(`Hold released at ${stop}`)
  if (offer) lines.push(`Reserve a return from ${stop} to ${from} before ${offer.lockMs} ms`)
  const presentation = {
    identity: {planKey: state.planKey, trip, hold, revision, commandId},
    location: {frame, id: frame === 'carrier' ? carrier : stop, safeStop: stop},
    units: {time: 'game ms', tick: 'admitted ticks', mass: 'kg', money: 'minor units'},
    choices: copy(view), text: lines.join('\n')
  }
  return {view, presentation}
}

function latestDisplay(state) {
  const row = state.history.at(-1)
  if (!row.receipt.terms) return legacyDisplay(state, row)
  const before = beforeLast(state)
  const context = replayContext(before, row)
  const result = settleJourney(before, row.input, context)
  if (!result.ok) return null
  const rebuilt = presentSettleJourney(before, row.input, context, envelope(before, context, result))
  if (!rebuilt.ok || !rebuilt.presentation) return null
  return {view: rebuilt.view, presentation: rebuilt.presentation}
}

// A receipt describes its accepted instant. A later admitted clock can
// close a choice without changing that receipt or automatically spending a
// hold. A retry may also carry an older clock than the current checkpoint.
function currentChoices(display, state, clock) {
  const {view, presentation} = display
  const now = Math.max(view.gameMs, clock.gameMs)
  if (now === view.gameMs) return display
  const lines = presentation.text.split('\n')
  const remove = text => {
    const index = lines.lastIndexOf(text)
    if (index >= 0) lines.splice(index, 1)
  }
  if (view.waitUntilMs !== null && now >= view.waitUntilMs) {
    remove(`Wait until ${view.waitUntilMs} ms`)
    view.waitUntilMs = null
  }
  if (view.phase === 'reserved' && now >= state.active.lockMs) {
    remove(`Cancel before ${state.active.lockMs} ms to release the hold`)
    view.canCancel = false
    if (now > state.active.lockMs) {
      view.disruption = 'departure_missed'
      lines.push(`Release the unspent hold at ${view.stop}`)
    } else lines.push('Confirm departure with the host')
  }
  const offer = view.returnOffer
  if (offer && now >= offer.lockMs) {
    const label = `Reserve a return from ${offer.from} to ${offer.to} before ${offer.lockMs} ms`
    remove(label)
    remove(`${label} for ${offer.fare} minor units`)
    view.returnOffer = null
  }
  view.gameMs = now
  presentation.choices = copy(view)
  presentation.text = lines.join('\n')
  return display
}

// The host retains the checkpoint and authenticated pending request. With
// no reply, resolve that request locally against the reopened checkpoint.
// A supplied reply must pass the existing receiver, even on a retry.
// Success is a read-only replacement view. Never publish the proposal here.
export function syncSettleJourney(state, input, context, reply) {
  let response = reply
  if (response === undefined) {
    const resolved = settleJourney(state, input, context)
    if (!resolved.ok) return resolved
    response = envelope(state, context, resolved)
  }
  const accepted = presentSettleJourney(state, input, context, response)
  if (!accepted.ok || context.phase === 'inspect' || accepted.presentation) return accepted

  // A retry acknowledges its own original receipt. The visible itinerary
  // always belongs to the latest durable row, including a subsequent leg.
  const display = latestDisplay(state)
  if (!display) {
    return {ok: false, next: state, events: [], reason: 'recovery_conflict',
      receipt: {field: 'state.history', previous: copy(state.history.at(-1).receipt)}}
  }
  return {...accepted, ...currentChoices(display, state, context.clock)}
}
