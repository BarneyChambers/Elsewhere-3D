import {receiveSettleJourney} from './receive.js'

// The host owns publication. This read-only adapter consumes its envelope
// against the pre-command snapshot. It never republishes a host event.
const copy = value => JSON.parse(JSON.stringify(value))

function describe(receipt, view) {
  const {trip, carrier, driver, party, cargo, frame, stop, terms, payer,
    charged, held, balance, gameMs, tick, phase} = receipt
  const {from, to, alternate, lockMs, arrivalMs, fare, mode} = terms
  const lines = [
    `Trip ${trip} · ${phase} · ${mode}`,
    `Route ${from} to ${to} · alternate ${alternate}`,
    `Carrier ${carrier} · driver ${driver === null ? 'unattended' : driver}`,
    `Passengers ${party.join(', ')}`,
    cargo.length ? `Cargo ${cargo.map(item => `${item.id} (${item.serial}, ${item.kg} kg)`).join(', ')}` : 'No cargo',
    frame === 'carrier' ? `Aboard ${carrier} · last safe stop ${stop}` : `At ${stop}`,
    `Game time ${gameMs} ms · tick ${tick} · lock ${lockMs} ms · arrival ${arrivalMs} ms`,
    `Payer ${payer} · fare ${fare} · held ${held} · charged this step ${charged} · balance ${balance} (minor units)`
  ]
  if (view.waitUntilMs !== null) lines.push(`Wait until ${view.waitUntilMs} ms`)
  if (view.canCancel) lines.push(`Cancel before ${lockMs} ms to release the hold`)
  if (phase === 'locked' || phase === 'moving') {
    lines.push(`Continue the committed leg to ${to} or ${alternate}`)
  }
  if (view.disruption === 'departure_missed') lines.push(`Departure missed · hold released at ${stop}`)
  if (view.disruption === 'alternate') lines.push(`Diverted to ${stop}`)
  if (phase === 'cancelled') lines.push(`Hold released at ${stop}`)
  if (view.returnOffer) {
    const route = view.returnOffer
    lines.push(`Reserve a return from ${route.from} to ${route.to} before ${route.lockMs} ms for ${route.fare} minor units`)
  }
  return lines.join('\n')
}

// Both travel paths read the same accepted receipt and absolute deadlines.
// An old receipt can acknowledge a retry without replacing the current leg.
export function presentSettleJourney(state, input, context, reply) {
  const received = receiveSettleJourney(state, input, context, reply)
  if (!received.ok) return received
  const receipt = copy(received.receipt)
  const result = {ok: true, events: [], reason: null, receipt, view: null, presentation: null}
  if (!received.view) return result

  const view = copy(received.view)
  const {frame, carrier, stop, terms, trip, hold, revision, commandId} = receipt
  const presentation = {
    identity: {planKey: terms.planKey, trip, hold, revision, commandId},
    location: {frame, id: frame === 'carrier' ? carrier : stop, safeStop: stop},
    units: {time: 'game ms', tick: 'admitted ticks', mass: 'kg', money: 'minor units'},
    choices: copy(view),
    text: describe(receipt, view)
  }
  return {...result, view, presentation}
}
