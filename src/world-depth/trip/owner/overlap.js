import {resumeSettleJourney} from './resume.js'

function entities(state) {
  return [state.carrier, ...state.people, ...state.cargo.map(item => item.id),
    ...(state.driver === null ? [] : [state.driver])]
}

// Vehicle manifests have separate revisions. A passenger, driver, pack,
// payment account or reservation must still have just one owner per world.
function shared(left, right) {
  if (left.payer === right.payer) return 'state.payer'
  const occupied = new Set(entities(left))
  if (entities(right).some(id => occupied.has(id))) return 'state.carrier'
  const serials = new Set(left.cargo.map(item => item.serial))
  if (right.cargo.some(item => serials.has(item.serial))) return 'state.cargo'
  const a = left.history.at(-1)
  const b = right.history.at(-1)
  if (a.id === b.id) return 'context.command.id'
  if (a.input.trip === b.input.trip) return 'input.trip'
  if (a.input.hold === b.input.hold) return 'input.hold'
  return null
}

// Host-only pair of {state, input, context} reads. The host orders them and
// owns the current manifest per carrier. Never publish either private read
// separately. The caller swaps the accepted revisions together or retries
// both reads if the backing store advanced in the meantime.
function pair(left, right) {
  const first = resumeSettleJourney(left.state, left.input, left.context)
  const second = resumeSettleJourney(right.state, right.input, right.context)
  if (!first.ok || !second.ok ||
      left.state.planKey !== right.state.planKey) return {first, second}

  if (left.state.carrier === right.state.carrier) {
    if (right.state.revision > left.state.revision) {
      return {first: resumeSettleJourney(right.state, left.input, left.context), second}
    }
    // Use the accepted journal, not the initial second proposal. A duplicate
    // recovers its receipt and a competing command sees a stale revision.
    return {first, second: resumeSettleJourney(first.next, right.input, right.context)}
  }
  if (first.next === left.state || second.next === right.state) return {first, second}
  const field = shared(first.next, second.next)
  if (!field) return {first, second}
  return {first, second: {ok: false, next: right.state, events: [], reason: 'shared_resource',
    receipt: {field, previous: right.state.history.length
      ? JSON.parse(JSON.stringify(right.state.history.at(-1).receipt)) : null}}}
}

export function overlapSettleJourney(state, input, context, candidates = undefined) {
  return resumeSettleJourney(state, input, context, candidates)
}

overlapSettleJourney.pair = pair
Object.freeze(overlapSettleJourney)
