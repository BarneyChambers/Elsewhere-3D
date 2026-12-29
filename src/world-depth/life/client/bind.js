import { GENERATOR_ID } from '../../../../Elsewhere/src/revision.js'
import { receiveChooseRoutine } from './receive.js'

function same(a, b) {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every(key => Object.hasOwn(b, key) && same(a[key], b[key]))
}

const point = p => Array.isArray(p) && p.length === 2 && Number.isFinite(p[0]) && Number.isFinite(p[1])
const clipFor = { walk: 'walk', work: 'PickUp_Table', visit: 'Idle_Talking_Loop', sleep: 'LayToIdle', rest: 'Standing' }

// The owner chooses a routine. The renderer supplies its local street graph
// and fitted identity separately from the JSON command. No scene object,
// progress write or animation action crosses this boundary.
export function bindChooseRoutine(human, state, result, context) {
  const decision = receiveChooseRoutine(state, result, context)
  if (!decision.ok) return decision
  const refuse = (reason, field) => ({ ok: false, next: state, events: [], reason, receipt: { field } })
  if (!human?.entry) return refuse('missing_rig', 'context.human.entry')
  const { world, entry, network, features } = human
  const { receipt, pose } = decision
  const { resident, wardrobe, role, planKey, revision } = receipt
  const generation = context.generation
  if (!Number.isSafeInteger(generation) || generation < 0 || generation !== entry.generation)
    return refuse('stale_generation', 'context.generation')
  if (world?.generatorId !== GENERATOR_ID || typeof world.seed !== 'string' ||
      planKey !== JSON.stringify([GENERATOR_ID, world.seed, 'world', 1]) || entry.planKey !== planKey)
    return refuse('wrong_world', 'context.human.world')
  if (entry.id !== resident || entry.wardrobe !== wardrobe || entry.role !== role)
    return refuse('wrong_role', 'context.human.entry')
  const previous = entry.routine
  if (previous && (previous.planKey !== planKey || previous.resident !== resident ||
      previous.role !== role || previous.wardrobe !== wardrobe || !Number.isSafeInteger(previous.revision) ||
      previous.revision > revision || (previous.revision === revision && !same(previous, receipt))))
    return refuse('stale_routine', 'receipt.revision')

  const { activity, from, to, edge, elapsedMs, place, door } = receipt
  const kerb = lane => {
    const sign = /\/pavement(-?1)\//.exec(lane?.way)
    return !sign || receipt.side === (sign[1] === '-1' ? 'left' : 'right')
  }
  let x, z, dx, dz
  if (edge !== null) {
    const lane = network?.edges?.get(edge)
    // A duplicate retains the actual accepted time and direction. Current
    // costs apply to new proposals and older saves without journey rows.
    const accepted = state.history[revision - 1]
    const saved = accepted?.journey?.edges[receipt.route.indexOf(edge)]
    const step = saved
      ? { from: saved[0], to: saved[1], ms: saved[2], side: saved[3], legal: true }
      : state.edges.find(segment => segment.id === edge)
    const reverse = activity === 'return'
    const directed = reverse ? lane?.to?.next?.find(e => e.walk && e.to === lane.from && e.way === lane.way) : lane
    if (!lane?.walk || lane.id !== edge || !directed?.walk || !kerb(directed) ||
        directed.from?.id !== from || directed.to?.id !== to || !step?.legal ||
        step.from !== lane.from?.id || step.to !== lane.to?.id ||
        step.side !== receipt.side || elapsedMs < 0 || elapsedMs >= step.ms)
      return refuse('invalid_edge', 'receipt.edge')
    const a = directed.from.p, b = directed.to.p
    if (!point(a) || !point(b)) return refuse('invalid_position', 'receipt.edge')
    dx = b[0] - a[0]
    dz = b[1] - a[1]
    x = a[0] + dx * elapsedMs / step.ms
    z = a[1] + dz * elapsedMs / step.ms
  } else {
    const home = activity === 'rest'
    const edgeId = home ? receipt.route[0] : receipt.route.at(-1)
    const lane = network?.edges?.get(edgeId)
    const node = network?.nodes?.get(to)
    if (!lane?.walk || lane.id !== edgeId || !kerb(lane) || (home ? lane.from : lane.to) !== node)
      return refuse('invalid_edge', 'receipt.route')
    if (!node || node.id !== to || from !== to) return refuse('missing_place', 'receipt.to')
    if (!point(node.p)) return refuse('invalid_position', 'receipt.to')
    if (activity === 'recover' && door === node.id) {
      x = node.p[0]
      z = node.p[1]
      dx = 0
      dz = 1
    } else {
      const site = features?.get(door)
      if (site?.tags?.entrance !== 'main' || site.id !== door || site.id !== place + '/door' ||
          ['no', 'private', 'customers', 'destination'].includes(site.tags.access))
        return refuse('missing_place', 'receipt.door')
      if (!point(site.p?.[0])) return refuse('invalid_position', 'receipt.door')
      x = site.p[0][0]
      z = site.p[0][1]
      dx = x - node.p[0]
      dz = z - node.p[1]
    }
  }
  if (![x, z, dx, dz].every(Number.isFinite)) return refuse('invalid_position', 'receipt.edge')
  return { ...decision, placement: { x, z, heading: Math.atan2(dx, dz), clip: clipFor[pose.motion] } }
}
