// SCENE.K01. The host publishes one result atomically. This module owns only
// the scene projection. LIFE retains people, schedules, routes and memories.
// All fields below are required, non-null plain JSON. IDs are exact nonempty
// strings without edge whitespace or line breaks. No seed is normalised.
//
// reservePose(state, input, context)
// group identifies one installed use group. actors is an ordered, nonempty
// list of unique body IDs. anchors and exits are equally long lists of Pose
// {name:Id, at:[x,y,z], yaw:number} in metres, positive y up, radians about y.
// Each anchor names one seat socket. Its independent exit is the standing
// cancellation and departure pose. The ordering binds both poses to the actor.
// phase is approach (claim), loop (enter or resume), cancel or depart.
// startTick inclusive and endTick exclusive are u64 active ticks at 60 Hz.
// Use safe integer numbers, then canonical decimal strings above MAX_SAFE_INTEGER.
// The host supplies the current tick in the same encoding. Revisions are
// nonnegative safe integers. A loop is 60 ticks, measured from startTick.
//
// State schema 1 binds planKey, actor, payer and owner. bodies and lanes are
// the immutable world survey for this projection. Body radius excludes the
// clothing allowance. Leg and reach are usable lengths in metres. Each lane
// has a PACK-style seat, an independent exit, seat height above ground at the
// origin, signed forward grade (rise/run), clear width, depth and lateral bend.
// Its entire rectangle is surveyed clear and supported, including the exit
// easement, which survives removal of the fixture. The positive local z axis
// points away from the seat. Steps require separate supported landing lanes.
// active holds indices of still-owned approach rows in history. No duplicate
// socket map is needed. Publish and save the entire projection together.
//
// context has authority 'host', owner, phase inspect or commit, tick, cue
// (silent, reduced or full) and live sets present, consent and open. The first
// two list body IDs, the last lists available seat names. Omission from a set
// signals loss, including stream-out with no remaining logical endpoint.
// command has id, kind 'reservePose', actor, payer, world, target group,
// expected revision and exact payload. Reuse the original envelope for retry.
// A fresh command rechecks live endpoints before starting or continuing play.
const own = (row, key) => Object.hasOwn(row, key)
const copy = value => JSON.parse(JSON.stringify(value))
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const id = value => typeof value === 'string' && value.length > 0 && value.trim() === value && !/[\r\n]/.test(value)
const integer = value => Number.isSafeInteger(value) && value >= 0 && !Object.is(value, -0)
const measure = (value, min, max) => Number.isFinite(value) && value >= min && value <= max && !Object.is(value, -0)
const close = (a, b) => Math.abs(a - b) <= 0.000001
const phases = ['approach', 'loop', 'cancel', 'depart']
const roles = ['partner', 'civilian', 'crowd', 'pet', 'performer']
const cues = ['silent', 'reduced', 'full']
const inputKeys = ['group', 'actors', 'anchors', 'phase', 'startTick', 'endTick', 'exits']
const liveKeys = ['present', 'consent', 'open']
const maxTick = '18446744073709551615'
const safeTick = '9007199254740991'

function dataField(row, key) {
  const descriptor = Object.getOwnPropertyDescriptor(row, key)
  return Boolean(descriptor && descriptor.enumerable && own(descriptor, 'value'))
}

function exact(row, fields) {
  return record(row) && Reflect.ownKeys(row).length === fields.length && fields.every(key => dataField(row, key))
}

function list(values) {
  if (!Array.isArray(values) || Reflect.ownKeys(values).length !== values.length + 1) return false
  for (let i = 0; i < values.length; i++) if (!dataField(values, i)) return false
  return true
}

function same(a, b) {
  if (Object.is(a, b)) return true
  if (Array.isArray(a)) return list(b) && a.length === b.length && a.every((v, i) => same(v, b[i]))
  if (!record(a)) return false
  const keys = Object.keys(a)
  return exact(b, keys) && keys.every(key => same(a[key], b[key]))
}

function validWorld(key) {
  if (!id(key)) return false
  try {
    const parts = JSON.parse(key)
    if (!Array.isArray(parts) || parts.length !== 4) return false
    const [generator, seed] = parts
    return typeof generator === 'string' && /^[a-f0-9]{64}$/.test(generator) && id(seed) && seed.length <= 80 &&
      key === JSON.stringify([generator, seed, 'world', 1])
  } catch {
    return false
  }
}

function compare(a, b) {
  const left = String(a)
  const right = String(b)
  return left.length - right.length || (left < right ? -1 : left > right ? 1 : 0)
}

function tick(value) {
  return integer(value) || (typeof value === 'string' && /^[1-9][0-9]{15,19}$/.test(value) &&
    compare(value, safeTick) > 0 && compare(value, maxTick) <= 0)
}

function cycle(value) {
  let remainder = 0
  for (const digit of String(value)) remainder = (remainder * 10 + Number(digit)) % 60
  return remainder
}

function poseError(pose, path) {
  if (!exact(pose, ['name', 'at', 'yaw'])) return ['invalid_pose', path]
  if (!id(pose.name)) return ['invalid_id', path + '.name']
  if (!list(pose.at) || pose.at.length !== 3) return ['invalid_position', path + '.at']
  for (let i = 0; i < 3; i++) {
    if (!measure(pose.at[i], -100000000, 100000000)) return ['invalid_position', path + '.at[' + i + ']']
  }
  if (!measure(pose.yaw, -Math.PI, Math.PI)) return ['invalid_yaw', path + '.yaw']
  return null
}

function inputError(input) {
  if (!record(input)) return ['invalid_input', 'input']
  for (const key of inputKeys) if (!own(input, key)) return ['missing_field', 'input.' + key]
  if (!exact(input, inputKeys)) return ['invalid_input', 'input']
  if (!id(input.group)) return ['invalid_id', 'input.group']
  if (!phases.includes(input.phase)) return ['invalid_phase', 'input.phase']
  for (const key of ['startTick', 'endTick']) if (!tick(input[key])) return ['invalid_tick', 'input.' + key]
  if (compare(input.startTick, input.endTick) >= 0) return ['invalid_duration', 'input.endTick']
  const { actors, anchors, exits } = input
  if (!list(actors) || !actors.length) return ['invalid_actors', 'input.actors']
  for (const key of ['anchors', 'exits']) {
    if (!list(input[key]) || input[key].length !== actors.length) return ['invalid_count', 'input.' + key]
  }
  const names = []
  for (let i = 0; i < actors.length; i++) {
    const path = 'input.actors[' + i + ']'
    if (!id(actors[i])) return ['invalid_id', path]
    if (actors.indexOf(actors[i]) !== i) return ['duplicate_actor', path]
    for (const [key, pose] of [['anchors', anchors[i]], ['exits', exits[i]]]) {
      const field = 'input.' + key + '[' + i + ']'
      const error = poseError(pose, field)
      if (error) return error
      if (names.includes(pose.name)) return ['duplicate_socket', field + '.name']
      names.push(pose.name)
    }
  }
  return null
}

function validBody(body) {
  return exact(body, ['id', 'role', 'radius', 'clothing', 'leg', 'reach']) && id(body.id) && roles.includes(body.role) &&
    measure(body.radius, 0.04, 1.5) && measure(body.clothing, 0, 0.5) && measure(body.leg, 0.08, 2) &&
    measure(body.reach, 0.05, 2)
}

// Points on the walking surface use the survey plane, even at a bent approach.
function ground(lane, side, forward, lift = 0) {
  const { at, yaw } = lane.seat
  const c = Math.cos(yaw)
  const s = Math.sin(yaw)
  return [at[0] + side * c + forward * s, at[1] - lane.height + forward * lane.grade + lift,
    at[2] - side * s + forward * c]
}

function validLane(lane) {
  if (!exact(lane, ['group', 'seat', 'exit', 'height', 'grade', 'width', 'depth', 'bend']) || !id(lane.group) ||
    poseError(lane.seat, 'seat') || poseError(lane.exit, 'exit') || lane.seat.name === lane.exit.name ||
    !measure(lane.height, 0.05, 1.5) || !measure(lane.grade, -0.25, 0.25) || !measure(lane.width, 0.1, 8) ||
    !measure(lane.depth, 0.3, 15) || !measure(lane.bend, -lane.width / 2, lane.width / 2)) return false
  const u = lane.exit.at[0] - lane.seat.at[0]
  const v = lane.exit.at[2] - lane.seat.at[2]
  const forward = u * Math.sin(lane.seat.yaw) + v * Math.cos(lane.seat.yaw)
  if (forward <= 0 || forward >= lane.depth || lane.exit.yaw !== lane.seat.yaw) return false
  const point = ground(lane, 0, forward)
  return point.every((n, i) => close(n, lane.exit.at[i]))
}

function surveyError(state) {
  if (!exact(state, ['schema', 'planKey', 'actor', 'payer', 'owner', 'revision', 'bodies', 'lanes', 'active', 'history']) ||
    state.schema !== 1 || !validWorld(state.planKey) || ![state.actor, state.payer, state.owner].every(id) ||
    !integer(state.revision)) return ['invalid_state', 'state']
  if (!list(state.bodies)) return ['invalid_bodies', 'state.bodies']
  const actors = []
  for (const [i, body] of state.bodies.entries()) {
    if (!validBody(body) || actors.includes(body.id)) return ['invalid_body', 'state.bodies[' + i + ']']
    actors.push(body.id)
  }
  if (!list(state.lanes)) return ['invalid_lanes', 'state.lanes']
  const names = []
  for (const [i, lane] of state.lanes.entries()) {
    if (!validLane(lane) || names.includes(lane.seat.name) || names.includes(lane.exit.name)) {
      return ['invalid_lane', 'state.lanes[' + i + ']']
    }
    names.push(lane.seat.name, lane.exit.name)
  }
  return null
}

function liveError(state, live) {
  for (const key of liveKeys) {
    const values = live[key]
    if (!list(values)) return ['invalid_availability', 'context.' + key]
    for (const [i, value] of values.entries()) {
      const known = key === 'open' ? state.lanes.some(l => l.seat.name === value) : state.bodies.some(b => b.id === value)
      if (!known || values.indexOf(value) !== i) return ['invalid_availability', 'context.' + key + '[' + i + ']']
    }
  }
  return null
}

function contextError(state, input, context) {
  if (!exact(context, ['authority', 'owner', 'phase', 'tick', 'cue', ...liveKeys, 'command'])) return ['invalid_context', 'context']
  if (context.authority !== 'host') return ['guest', 'context.authority']
  if (context.owner !== state.owner) return ['wrong_owner', 'context.owner']
  if (!['inspect', 'commit'].includes(context.phase)) return ['invalid_phase', 'context.phase']
  if (!tick(context.tick)) return ['invalid_tick', 'context.tick']
  if (!cues.includes(context.cue)) return ['invalid_cue', 'context.cue']
  const invalid = liveError(state, context)
  if (invalid) return invalid
  const { command } = context
  if (!exact(command, ['id', 'kind', 'actor', 'payer', 'world', 'target', 'revision', 'payload'])) {
    return ['invalid_command', 'context.command']
  }
  if (!id(command.id)) return ['invalid_id', 'context.command.id']
  const expected = { kind: 'reservePose', actor: state.actor, payer: state.payer, world: state.planKey, target: input.group }
  for (const key of Object.keys(expected)) {
    if (command[key] !== expected[key]) return ['command_mismatch', 'context.command.' + key]
  }
  if (!integer(command.revision)) return ['invalid_revision', 'context.command.revision']
  if (inputError(command.payload) || !same(input, command.payload)) return ['payload_mismatch', 'context.command.payload']
  return null
}

// The whole swept corridor, including the queue and the standing exit, is
// exclusive. Project its oriented rectangle onto both pairs of local axes.
function corridor(lane, radius) {
  const c = Math.cos(lane.seat.yaw)
  const s = Math.sin(lane.seat.yaw)
  const middle = ground(lane, 0, lane.depth / 2)
  return { center: [middle[0], middle[2]], axes: [[c, -s], [s, c]], half: [radius + Math.abs(lane.bend), lane.depth / 2 + radius] }
}

const dot = (a, b) => a[0] * b[0] + a[1] * b[1]
function overlaps(a, b) {
  const delta = [a.center[0] - b.center[0], a.center[1] - b.center[1]]
  const span = (box, axis) => Math.abs(dot(box.axes[0], axis)) * box.half[0] + Math.abs(dot(box.axes[1], axis)) * box.half[1]
  return [...a.axes, ...b.axes].every(axis => Math.abs(dot(delta, axis)) < span(a, axis) + span(b, axis))
}

function fit(body, lane, historical) {
  const radius = body.radius + body.clothing
  const distance = Math.hypot(lane.exit.at[0] - lane.seat.at[0], lane.exit.at[2] - lane.seat.at[2])
  const forward = body.leg * 0.55
  const drop = lane.height - lane.grade * forward
  const span = body.radius * 0.65
  // Both feet have the same distance from the seat in the local frame.
  // Rotation preserves that distance. Include the ground rise at the foot,
  // the forward displacement and the lateral spread in one reach budget.
  const reach = Math.hypot(forward, span, drop)
  const handForward = body.leg * 0.32
  const handHeight = lane.height + body.leg * 0.12
  const shoulder = lane.height + body.leg * 0.65
  if (radius + Math.abs(lane.bend) > lane.width / 2 || distance <= forward + radius ||
    lane.depth - distance < 0.05 || drop < body.leg * 0.45 || drop > body.leg * 1.05 ||
    (!historical && reach > body.leg) ||
    Math.hypot(handForward, shoulder - handHeight, body.clothing) > body.reach) return null
  const feet = [-span, span].map(side => ground(lane, side, forward))
  const hands = [-body.radius, body.radius].map(side => ground(lane, side, handForward, handHeight - lane.grade * handForward))
  const queue = ground(lane, 0, lane.depth)
  const approach = [queue, lane.exit.at, ground(lane, lane.bend, (distance + forward) / 2), ground(lane, 0, forward)]
  return { box: corridor(lane, radius), pose: { actor: body.id, role: body.role, seat: lane.seat, feet, hands, queue, approach, cancel: lane.exit } }
}

function resolve(state, input, historical) {
  const boxes = []
  const poses = []
  const dimensions = []
  for (let i = 0; i < input.actors.length; i++) {
    const body = state.bodies.find(b => b.id === input.actors[i])
    if (!body) return { error: ['unknown_actor', 'input.actors[' + i + ']'] }
    const path = 'input.anchors[' + i + ']'
    const lane = state.lanes.find(l => l.seat.name === input.anchors[i].name)
    if (!lane || lane.group !== input.group) return { error: ['unknown_socket', path + '.name'] }
    for (const [key, expected] of [['anchors', lane.seat], ['exits', lane.exit]]) {
      for (const field of ['name', 'at', 'yaw']) {
        if (!same(expected[field], input[key][i][field])) {
          return { error: ['anchor_mismatch', 'input.' + key + '[' + i + '].' + field] }
        }
      }
    }
    const fitted = fit(body, lane, historical)
    if (!fitted) return { error: ['poor_fit', path] }
    if (boxes.some(other => overlaps(other, fitted.box))) return { error: ['overlap', path] }
    boxes.push(fitted.box)
    poses.push(fitted.pose)
    dimensions.push([body.role, body.radius, body.clothing, body.leg, body.reach, lane.height, lane.grade, lane.width, lane.depth, lane.bend])
  }
  return { boxes, poses, dimensions }
}

function loss(input, live) {
  for (let i = 0; i < input.actors.length; i++) {
    const actor = input.actors[i]
    if (!live.present.includes(actor)) return ['missing_endpoint', 'input.actors[' + i + ']']
    if (!live.consent.includes(actor)) return ['no_consent', 'input.actors[' + i + ']']
    if (!live.open.includes(input.anchors[i].name)) return ['missing_endpoint', 'input.anchors[' + i + '].name']
  }
  return null
}

// Fresh and restored transactions use the same transition rules. An active
// claim keeps the initial payload and corridor until the entire group leaves.
function transition(state, active, input, request, revision, previousTick, historical = false) {
  const { tick: now, commandId, cue, live } = request
  if (compare(now, previousTick) < 0) return { error: ['time_reversed', 'context.tick'] }
  const claim = active.find(row => row.input.group === input.group)
  const missing = loss(input, live)
  // Older schema-1 saves may contain a seat accepted by the vertical-only
  // rule. Preserve its receipt and allow a supported exit. No new approach
  // or continuing loop may publish an unreachable contact.
  const exiting = claim && input.phase !== 'approach' &&
    (missing || input.phase === 'cancel' || compare(now, input.endTick) >= 0)
  const resolved = resolve(state, input, historical || Boolean(exiting))
  if (resolved.error) return resolved
  let phase = input.phase
  let cause = 'requested'
  if (phase === 'approach') {
    if (claim) return { error: ['occupied', 'input.group'] }
    if (compare(now, input.startTick) !== 0) return { error: ['wrong_start', 'context.tick'] }
    if (missing) return { error: missing }
    for (const row of active) {
      for (let i = 0; i < input.actors.length; i++) {
        if (row.input.actors.includes(input.actors[i])) return { error: ['occupied', 'input.actors[' + i + ']'] }
        if (row.boxes.some(box => overlaps(box, resolved.boxes[i]))) return { error: ['occupied', 'input.anchors[' + i + ']'] }
      }
    }
  } else {
    if (!claim) return { error: ['unreserved', 'input.group'] }
    for (const key of inputKeys) {
      if (key !== 'phase' && !same(claim.input[key], input[key])) return { error: ['claim_mismatch', 'input.' + key] }
    }
    if (missing) {
      phase = 'cancel'
      cause = missing[0]
    } else if (phase === 'depart' && compare(now, input.endTick) < 0) {
      return { error: ['early_departure', 'context.tick'] }
    } else if (phase === 'loop' && compare(now, input.endTick) >= 0) {
      phase = 'depart'
      cause = 'duration'
    }
  }
  const released = phase === 'cancel' || phase === 'depart'
  const offset = phase === 'loop' ? (cycle(now) - cycle(input.startTick) + 60) % 60 : 0
  const receipt = { commandId, revision, planKey: state.planKey, actor: state.actor, payer: state.payer, owner: state.owner,
    group: input.group, actors: input.actors, tick: now, phase, cause, offset, cue }
  const nextActive = released ? active.filter(row => row !== claim) : active.slice()
  if (phase === 'approach') nextActive.push({ index: revision - 1, input, boxes: resolved.boxes })
  return { receipt, active: nextActive, dimensions: resolved.dimensions, poses: released ? input.exits : resolved.poses }
}

function restore(state) {
  if (!list(state.history) || state.history.length !== state.revision || !list(state.active)) return null
  let active = []
  let previousTick = 0
  const commands = []
  for (const [index, row] of state.history.entries()) {
    if (!exact(row, ['input', 'live', 'dimensions', 'receipt']) || inputError(row.input) ||
      !exact(row.live, liveKeys) || liveError(state, row.live) ||
      !exact(row.receipt, ['commandId', 'revision', 'planKey', 'actor', 'payer', 'owner', 'group', 'actors', 'tick', 'phase', 'cause', 'offset', 'cue'])) return null
    const { commandId, tick: now, cue } = row.receipt
    if (!id(commandId) || commands.includes(commandId) || !tick(now) || !cues.includes(cue)) return null
    const request = { commandId, tick: now, cue, live: row.live }
    const result = transition(state, active, row.input, request, index + 1, previousTick, true)
    if (result.error || !same(result.receipt, row.receipt) || !same(result.dimensions, row.dimensions)) return null
    commands.push(commandId)
    active = result.active
    previousTick = now
  }
  if (!same(active.map(row => row.index), state.active)) return null
  return { active, previousTick }
}

function liveSnapshot(context) {
  return { present: context.present.slice().sort(), consent: context.consent.slice().sort(), open: context.open.slice().sort() }
}

export function reservePose(state, input, context) {
  const refuse = (reason, field) => ({ ok: false, next: state, events: [], reason, receipt: { field } })
  const invalid = inputError(input) || surveyError(state) || contextError(state, input, context)
  if (invalid) return refuse(...invalid)
  const saved = restore(state)
  if (!saved) return refuse('invalid_history', 'state.history')
  const { command, tick: now, cue } = context
  const live = liveSnapshot(context)
  const old = state.history.find(row => row.receipt.commandId === command.id)
  if (old) {
    if (old.receipt.revision - 1 !== command.revision || old.receipt.tick !== now || old.receipt.cue !== cue ||
      !same(old.input, input) || !same(old.live, live)) return refuse('id_conflict', 'context.command.id')
    return { ok: true, next: state, events: [], reason: null, receipt: copy(old.receipt) }
  }
  if (command.revision !== state.revision || !integer(state.revision + 1)) return refuse('stale_revision', 'context.command.revision')
  const request = { commandId: command.id, tick: now, cue, live }
  const result = transition(state, saved.active, input, request, state.revision + 1, saved.previousTick)
  if (result.error) return refuse(...result.error)
  const receipt = copy(result.receipt)
  if (context.phase === 'inspect') return { ok: true, next: state, events: [], reason: null, receipt }
  const row = { input, live, dimensions: result.dimensions, receipt }
  const next = copy({ ...state, revision: receipt.revision, active: result.active.map(entry => entry.index), history: [...state.history, row] })
  const event = { id: JSON.stringify([state.planKey, 'pose', command.id]), cause: command.id, owner: state.owner, kind: 'pose',
    version: 1, revision: receipt.revision, group: input.group, subjects: input.actors, phase: receipt.phase, tick: now,
    offset: receipt.offset, cue, poses: result.poses }
  return { ok: true, next, events: [copy(event)], reason: null, receipt }
}
