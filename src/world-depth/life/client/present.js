import { receiveChooseRoutine } from './receive.js'

// The renderer owns fitted bodies, scene membership and camera rebasing.
// Without renderer arguments the same validated transaction is inspectable
// by tooling. Never put a live actor or a scene in the exchange context.
const clips = {
  travel: 'walk',
  return: 'walk',
  work: 'PickUp_Table',
  visit: 'Idle_Talking_Loop',
  rest: 'LayToIdle',
  recover: 'Standing'
}

function describe(receipt) {
  const { resident, activity, place, side, wardrobe, home, occupation } = receipt
  const action = {
    travel: `walking to ${place}`,
    return: `walking home to ${home}`,
    work: `working as ${occupation} at ${place}`,
    visit: `visiting ${place}`,
    rest: `sleeping at ${home}`,
    recover: `sheltering at ${place}`
  }[activity]
  const diversion = receipt.redirected ? ', redirected to public shelter' : ''
  return `${resident} (${wardrobe}) is ${action}, ${side} side${diversion}.`
}

// The accepted journey outlives changes to the current lane costs and
// opening hours. Older schema-1 rows have only the original route graph.
function projection(state, result, decision) {
  const { receipt, pose } = decision
  const { revision, edge, route, elapsedMs, activity, gameMs } = receipt
  const row = result.next.history[revision - 1]
  const journey = row.journey
  const index = edge === null ? -1 : route.indexOf(edge)
  let durationMs = null
  if (index >= 0) {
    durationMs = journey ? journey.edges[index][2] : state.edges.find(item => item.id === edge)?.ms
  }
  const available = journey ? journey.available : null
  return {
    ...pose,
    clip: clips[activity],
    seconds: gameMs / 6000,
    durationMs,
    progress: durationMs === null ? null : elapsedMs / durationMs,
    available,
    text: describe(receipt)
  }
}

// Pass the existing StreetActors instance and its local human bundle together.
// StreetActors.presentRoutine owns uniqueness, retirement and animateRoutine.
// A failed validation never reaches the renderer. A rendering refusal keeps
// the original state and the renderer's stable field and reason.
export function presentChooseRoutine(state, result, context, actors, human) {
  const decision = receiveChooseRoutine(state, result, context)
  if (!decision.ok) return decision
  const pose = projection(state, result, decision)
  if (actors === undefined && human === undefined) return { ...decision, pose }
  if (!human?.entry || typeof actors?.presentRoutine !== 'function') {
    return { ok: false, next: state, events: [], reason: 'missing_rig', receipt: { field: 'context.human.entry' } }
  }
  const rendered = actors.presentRoutine(human, state, result, context)
  if (!rendered.ok) return rendered
  return { ...rendered, pose: { ...pose, ...rendered.pose } }
}
