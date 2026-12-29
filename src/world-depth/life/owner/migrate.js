import { GENERATOR_ID } from '../../../../Elsewhere/src/revision.js'
import { eventsChooseRoutine } from './events.js'

const record = x => x !== null && typeof x === 'object' && !Array.isArray(x)
const data = (row, key) => Object.getOwnPropertyDescriptor(row, key)?.value

// The earlier schema-1 writer kept the input and receipt but did not freeze
// journey facts in the history row. The contract validates such a receipt
// against the saved graph before we may use it. No live route lookup here.
function journeyFromSave(state, row) {
  const { input, receipt } = row
  // During rest, return or storm diversion the chosen place alone does not
  // establish whether the requested workplace was available. Today's opening
  // hours cannot supply that historical fact.
  if (receipt.weather !== 'clear' || ['rest', 'return'].includes(receipt.activity)) return null
  let site = state.places.find(place => place.id === receipt.place)
  // A stationary receipt identifies its own side and node. On foot those
  // fields describe the pavement instead, so a missing site is ambiguous.
  if (!site && receipt.edge === null) {
    site = { id: receipt.place, node: receipt.from, side: receipt.side,
      door: receipt.door, socket: receipt.socket }
  }
  if (!site || site.door !== receipt.door || site.socket !== receipt.socket) return null
  const edges = []
  for (const id of input.route) {
    const edge = state.edges.find(part => part.id === id)
    if (!edge) return null
    edges.push([edge.from, edge.to, edge.ms, edge.side])
  }
  const { id, node, side, door, socket } = site
  return { edges, available: !receipt.redirected, place: { id, node, side, door, socket } }
}

// Only an explicitly tagged Exploration save in its own generator can move
// forward. Never infer its mode from the active session or translate a world
// key. A pinned-build refusal leaves the source available to its own reader.
export function migrateChooseRoutine(state, input, context) {
  const pinned = (reason, field) => ({
    ok: false, next: state, events: [], reason, receipt: { field, route: 'pinned-build' }
  })
  if (!record(state)) return pinned('invalid_state', 'state')
  if (data(state, 'schema') !== 1) return pinned('unknown_version', 'state.schema')
  const key = data(state, 'planKey')
  if (typeof key !== 'string' || !key.startsWith('["' + GENERATOR_ID + '",')) {
    return pinned('wrong_world', 'state.planKey')
  }
  if (data(state, 'mode') !== 'explore') return pinned('wrong_mode', 'state.mode')

  // The existing owner checks the host, binding, clock, original graph,
  // reservation index and every saved command. A successful inspection or
  // retry must preserve the caller's original object, even on old saves.
  const result = eventsChooseRoutine(state, input, context)
  if (!result.ok) {
    const { field } = result.receipt
    return field === 'state' || field.startsWith('state.') ? pinned(result.reason, field) : result
  }
  const { next } = result
  let history
  for (const [i, row] of next.history.entries()) {
    if (Object.hasOwn(row, 'journey')) continue
    const journey = journeyFromSave(next, row)
    if (!journey) return pinned('incomplete_journey', 'state.history[' + i + '].journey')
    if (next === state) continue
    history ??= next.history.slice()
    history[i] = { ...row, journey }
  }
  if (!history) return result
  // Publish only alongside a new accepted delta. The input, original receipt
  // and new event stay exactly as issued by their respective owners.
  return { ...result, next: { ...next, history } }
}
