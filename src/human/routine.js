import { GENERATOR_ID } from '../../Elsewhere/src/revision.js'
import { receiveChooseRoutine } from '../world-depth/life/client/receive.js'

function same(a, b) {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every(key => Object.hasOwn(b, key) && same(a[key], b[key]))
}

// Only the local renderer supplies the actor and street. Validate the complete
// transaction before looking at a scene object. No live object belongs to a save.
export function animateRoutine(human, state, result, context) {
  const decision = receiveChooseRoutine(state, result, context)
  if (!decision.ok) return decision
  const refuse = (reason, field) => ({ ok: false, next: state, events: [], reason, receipt: { field } })
  if (!human) return refuse('missing_rig', 'context.human.entry')
  const pose = { ...decision.pose }
  const failure = present(human, context.generation, pose, decision.receipt, state, refuse)
  return failure || { ...decision, pose }
}

function present(human, generation, pose, receipt, state, refuse) {
  const {world, network, features, entry} = human
  const {resident, wardrobe, role, planKey, activity, revision} = receipt
  if (!Number.isSafeInteger(generation) || generation < 0 || generation !== entry?.generation)
    return refuse('stale_generation', 'context.generation')
  if (world?.generatorId !== GENERATOR_ID ||
      planKey !== JSON.stringify([GENERATOR_ID, world.seed, 'world', 1]) || entry.planKey !== planKey)
    return refuse('wrong_world', 'context.human.world')
  if (entry.id !== resident || entry.wardrobe !== wardrobe || entry.role !== role)
    return refuse('wrong_role', 'context.human.entry')
  const previous = entry.routine
  if (previous && (previous.revision > revision || (previous.revision === revision && !same(previous, receipt))))
    return refuse('stale_routine', 'receipt.revision')

  const {mount, avatar, clips, mixer} = entry
  if (!mount || !avatar?.person || avatar.root?.parent !== mount || !avatar.pose?.skeleton ||
      typeof avatar.update !== 'function' || typeof mixer?.clipAction !== 'function' ||
      typeof mixer.stopAllAction !== 'function' || typeof mixer.setTime !== 'function' ||
      !mount.rotation || typeof avatar.pose.skeleton.update !== 'function' ||
      typeof mount.position?.set !== 'function' || typeof mount.updateMatrix !== 'function' ||
      typeof mount.updateMatrixWorld !== 'function')
    return refuse('missing_rig', 'context.human.entry')
  const clipName = {travel: 'walk', return: 'walk', work: 'PickUp_Table', visit: 'Idle_Talking_Loop',
    rest: 'LayToIdle', recover: 'Standing'}[activity]
  const clip = clips?.[clipName]
  if (!clip || !Number.isFinite(clip.duration) || clip.duration <= 0)
    return refuse('missing_motion', 'context.human.entry.clips')
  const {from, to, edge, elapsedMs, place, door} = receipt
  const kerb = lane => {
    const sign = /\/pavement(-?1)\//.exec(lane?.way)
    return !sign || receipt.side === (sign[1] === '-1' ? 'left' : 'right')
  }
  let point, delta
  if (edge !== null) {
    const lane = network?.edges?.get(edge)
    // An acknowledged walk owns its duration. A later cost or closure on
    // that lane must not reposition an actor while replaying the same receipt.
    const accepted = state.history[revision - 1]
    const saved = accepted?.journey?.edges[receipt.route.indexOf(edge)]
    const step = saved
      ? {from: saved[0], to: saved[1], ms: saved[2], side: saved[3], legal: true}
      : state.edges.find(segment => segment.id === edge)
    const reverse = activity === 'return'
    const directed = reverse ? lane?.to?.next?.find(e => e.walk && e.to === lane.from && e.way === lane.way) : lane
    if (!directed?.walk || !kerb(directed) || directed.from.id !== from || directed.to.id !== to ||
        !step?.legal || step.from !== lane.from.id || step.to !== lane.to.id ||
        step.side !== receipt.side || elapsedMs < 0 || elapsedMs >= step.ms)
      return refuse('invalid_edge', 'receipt.edge')
    const a = directed.from.p, b = directed.to.p
    delta = [b[0] - a[0], b[1] - a[1]]
    point = [a[0] + delta[0] * elapsedMs / step.ms, a[1] + delta[1] * elapsedMs / step.ms]
  } else {
    const home = activity === 'rest'
    const lane = network?.edges?.get(home ? receipt.route[0] : receipt.route.at(-1))
    const node = network?.nodes?.get(to)
    if (!lane?.walk || !kerb(lane) || (home ? lane.from : lane.to) !== node)
      return refuse('invalid_edge', 'receipt.route')
    if (!node || from !== to) return refuse('missing_place', 'receipt.to')
    const site = features?.get(door)
    if (activity === 'recover' && door === node.id) {
      point = node.p
      delta = [0, 1]
    } else {
      if (site?.tags?.entrance !== 'main' || site.id !== place + '/door' ||
          ['no', 'private', 'customers', 'destination'].includes(site.tags.access))
        return refuse('missing_place', 'receipt.door')
      point = site.p?.[0]
      if (!Array.isArray(point) || point.length !== 2) return refuse('invalid_position', 'receipt.door')
      delta = [point[0] - node.p[0], point[1] - node.p[1]]
      if (!delta.every(Number.isFinite)) return refuse('invalid_position', 'receipt.door')
    }
  }
  if (!point.every(Number.isFinite) || typeof world.groundAt !== 'function')
    return refuse('invalid_position', 'receipt.edge')
  const x = point[0], z = point[1], y = world.groundAt(x, z)
  if (!Number.isFinite(y)) return refuse('invalid_position', 'context.human.world')
  // Exploration admits 100 game ms per 1/60 second. Sample by absolute
  // time so restoring a routine never advances the same animation twice.
  const sleep = activity === 'rest'
  const seconds = receipt.gameMs / 6000
  const sample = sleep ? 0 : seconds % clip.duration
  pose.at = [x, y, z]
  pose.heading = Math.atan2(delta[0], delta[1])
  pose.clip = clipName
  pose.sample = sample
  if (previous && previous.revision === revision) return null
  if (pose.visible) {
    mixer.stopAllAction()
    mixer.clipAction(clip).reset().play()
    mixer.setTime(sample)
    avatar.update(seconds, {ground: !sleep, talking: activity === 'visit', blink: sleep ? 1 : undefined})
    mount.position.set(x, y, z)
    mount.rotation.y = pose.heading
    mount.updateMatrix()
    mount.updateMatrixWorld(true)
    avatar.pose.skeleton.update()
  }
  mount.visible = pose.visible
  entry.routine = JSON.parse(JSON.stringify(receipt))
  return null
}
