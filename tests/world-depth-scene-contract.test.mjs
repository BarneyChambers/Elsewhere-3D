import test from 'node:test'
import assert from 'node:assert/strict'
import fixture from '../src/world-depth/scene/examples.json' with { type: 'json' }
import { reservePose } from '../src/world-depth/scene/contract.js'
import { heldProp, reserve } from '../src/field-state.js'
import { createWorld } from '../Elsewhere/src/world.js'
import { rightOfWay, corridorIndex, clearOfCorridors } from '../Elsewhere/src/blocks.js'

const copy = value => JSON.parse(JSON.stringify(value))
const bytes = JSON.stringify(fixture.producer)
const open = () => JSON.parse(bytes)
const call = ({ state, input, context }) => reservePose(state, input, context)
const units = seed => Array.from({ length: seed.length }, (_, i) => seed.charCodeAt(i))

function refusal(raw, reason, field) {
  const saved = JSON.stringify(raw)
  const expected = { ok: false, next: copy(raw.state), events: [], reason, receipt: { field } }
  assert.deepEqual(call(raw), expected)
  assert.equal(JSON.stringify(raw), saved)
  assert.deepEqual(call(JSON.parse(saved)), expected)
}

function commit(raw) {
  const saved = JSON.stringify(raw)
  const result = call(raw)
  assert.equal(JSON.stringify(raw), saved)
  assert.equal(result.ok, true, JSON.stringify(result.receipt))
  assert.deepEqual(result, call(JSON.parse(saved)))
  assert.deepEqual(copy(result), result)
  assert.equal(result.events.length, 1)
  assert.equal(result.next.revision, raw.state.revision + 1)
  assert.equal(result.next.history.length, result.next.revision)
  assert.deepEqual(result.next.history.slice(0, -1), raw.state.history)
  assert.deepEqual(result.next.history.at(-1).receipt, result.receipt)
  const retry = JSON.parse(saved)
  retry.state = copy(result.next)
  assert.deepEqual(call(retry), { ok: true, next: result.next, events: [], reason: null, receipt: result.receipt })
  return result
}

function request(base, state, step) {
  const { input, context } = copy(base)
  input.phase = step.phase
  context.tick = step.tick
  context.cue = step.cue
  if (step.loss) context[step.loss] = context[step.loss].filter(value => value !== step.remove)
  context.command = { ...context.command, id: step.id, revision: state.revision, payload: copy(input) }
  return { state: copy(state), input, context }
}

function advance(base, state, step, poses) {
  const result = commit(request(base, state, step))
  const event = result.events[0]
  assert.equal(result.receipt.cause, step.cause)
  assert.deepEqual(result.next.active, step.active)
  for (const row of [event, result.receipt]) {
    assert.equal(row.phase, step.expectedPhase)
    assert.equal(row.offset, step.offset)
    assert.equal(row.tick, step.tick)
    assert.equal(row.cue, step.cue)
  }
  assert.deepEqual(event.subjects, base.input.actors)
  assert.deepEqual(event.poses, step.active.length ? poses : base.input.exits)
  assert.deepEqual(result.next.bodies, base.state.bodies)
  assert.deepEqual(result.next.lanes, base.state.lanes)
  return result
}

function reclaim(base, state, tick) {
  const raw = request(base, state, { id: 'again', phase: 'approach', tick, cue: 'silent' })
  raw.input.startTick = tick
  raw.input.endTick = tick + 180
  raw.context.command.payload = copy(raw.input)
  const result = commit(raw)
  assert.deepEqual(result.next.active, [state.revision])
  assert.deepEqual(result.events[0].subjects, base.input.actors)
  return result
}

test('the pinned street reservation clears the surveyed bench and seated hands lose the held prop', () => {
  const c = fixture.compatibility
  assert.equal(fixture.release.pin, fixture.release.atlas)
  assert.equal(rightOfWay(c.road), c.expectedWidth)
  const corridors = corridorIndex([c.road], c.box)
  assert.equal(clearOfCorridors(c.footprint, c.bounds, corridors), c.expectedClear)
  const crossing = c.footprint.map(([x, z]) => [x, z - 5])
  assert.equal(clearOfCorridors(crossing, [-0.5, -5.5, 2.75, -1.5], corridors), false)
  const field = copy(c.field)
  assert.equal(reserve(field), c.available)
  assert.equal(heldProp(field), c.standing)
  const claim = commit(open())
  for (const pose of claim.events[0].poses) {
    const seated = { ...field, seat: pose.seat }
    assert.equal(heldProp(seated), c.seated)
    assert.equal(reserve(seated), c.available)
  }
  assert.deepEqual(field, c.field)
})

test('the saved exchange has one atomic approach, one receipt and an exact one-field refusal', () => {
  const raw = open()
  assert.equal(raw.state.planKey, JSON.stringify([fixture.release.generator, '0', 'world', 1]))
  const inspect = open()
  inspect.context.phase = 'inspect'
  assert.deepEqual(call(inspect), { ok: true, next: raw.state, events: [], reason: null, receipt: fixture.expected.receipt })
  const result = commit(raw)
  assert.deepEqual(result, fixture.expected)
  assert.equal(result.next.history.length, fixture.consumer.receiptCount)
  assert.equal(Object.hasOwn(result.receipt, 'field'), false)
  assert.equal(result.receipt.tick, 0)
  const denied = open()
  denied.context.consent.pop()
  assert.deepEqual(denied, fixture.negative)
  assert.deepEqual(call(copy(fixture.negative)), fixture.invalid)
  refusal(denied, 'no_consent', 'input.actors[1]')
  const [a, b] = result.events[0].poses
  assert.notDeepEqual(a.feet, b.feet)
  assert.notDeepEqual(a.seat, b.seat)
  for (const pose of [a, b]) {
    assert.deepEqual(pose.approach[0], pose.queue)
    assert.deepEqual(pose.approach[1], pose.cancel.at)
    assert.notDeepEqual(pose.cancel.at, pose.seat.at)
    assert.notDeepEqual(pose.feet[0], pose.feet[1])
    assert.notDeepEqual(pose.hands[0], pose.hands[1])
  }
  raw.input.anchors[0].at[0] = 44
  raw.context.present.length = 0
  raw.state.bodies[0].reach = 0.1
  result.events[0].poses[0].seat.at[0] = 33
  result.receipt.actors.pop()
  assert.deepEqual(result.next, fixture.expected.next)
})

test('stream-out preserves the loop and old commands remain bound after departure and re-entry', () => {
  const base = open()
  const { enter, resume, depart } = fixture.consumer
  const claim = commit(base)
  const poses = claim.events[0].poses
  const loop = advance(base, claim.next, enter, poses)
  const saved = JSON.stringify(loop.next)
  const resumed = advance(base, JSON.parse(saved), resume, poses)
  assert.equal(loop.receipt.offset, resumed.receipt.offset)
  assert.deepEqual(loop.events[0].poses, resumed.events[0].poses)
  const early = request(base, resumed.next, { ...depart, phase: 'depart', tick: 179 })
  refusal(early, 'early_departure', 'context.tick')
  const end = advance(base, resumed.next, depart, poses)
  const next = reclaim(base, end.next, 181)
  const old = open()
  old.state = copy(next.next)
  assert.deepEqual(call(old), { ok: true, next: next.next, events: [], reason: null, receipt: claim.receipt })
  const oldLoop = request(base, claim.next, enter)
  oldLoop.state = copy(next.next)
  assert.deepEqual(call(oldLoop), { ok: true, next: next.next, events: [], reason: null, receipt: loop.receipt })
  for (const key of ['actor', 'payer', 'world', 'target']) {
    const changed = copy(old)
    changed.context.command[key] += '-other'
    refusal(changed, 'command_mismatch', 'context.command.' + key)
  }
  const changed = copy(old)
  changed.input.endTick++
  changed.context.command.payload = copy(changed.input)
  refusal(changed, 'id_conflict', 'context.command.id')
  const stale = copy(old)
  stale.context.command.id = 'stale'
  refusal(stale, 'stale_revision', 'context.command.revision')
  const corrupt = copy(old)
  corrupt.state.history[1].receipt.offset++
  refusal(corrupt, 'invalid_history', 'state.history')
  const occupied = request(base, claim.next, { id: 'second', phase: 'approach', tick: 0, cue: 'silent' })
  refusal(occupied, 'occupied', 'input.group')
})

test('loss on either side before contact or during a loop releases both sockets to supported exits', () => {
  for (const roles of [['partner', 'civilian'], ['crowd', 'pet'], ['performer', 'partner']]) {
    const base = open()
    for (const [i, role] of roles.entries()) base.state.bodies[i].role = role
    const claim = commit(base)
    const poses = claim.events[0].poses
    assert.deepEqual(poses.map(p => p.role), roles)
    const loop = advance(base, claim.next, fixture.consumer.enter, poses)
    for (const step of fixture.consumer.losses) {
      const unavailable = copy(base)
      unavailable.context[step.loss] = unavailable.context[step.loss].filter(v => v !== step.remove)
      const index = base.context[step.loss].indexOf(step.remove)
      const field = step.loss === 'open' ? `input.anchors[${index}].name` : `input.actors[${index}]`
      refusal(unavailable, step.cause, field)
      for (const state of [claim.next, loop.next]) {
        const cancelled = advance(base, state, step, poses)
        assert.deepEqual(cancelled.events[0].poses, poses.map(p => p.cancel))
        const released = request(base, cancelled.next, { ...fixture.consumer.resume, id: 'after-loss' })
        refusal(released, 'unreserved', 'input.group')
        reclaim(base, cancelled.next, 20)
      }
    }
  }
})

test('a bad second fit, crossing corridor or unsupported exit cannot leave the first actor seated', () => {
  const tight = open()
  tight.state.lanes[1].width = 1.49
  refusal(tight, 'poor_fit', 'input.anchors[1]')
  const reach = open()
  reach.state.bodies[1].reach = 0.5
  refusal(reach, 'poor_fit', 'input.anchors[1]')
  const overlap = open()
  for (const pose of [overlap.state.lanes[1].seat, overlap.state.lanes[1].exit, overlap.input.anchors[1], overlap.input.exits[1]]) {
    pose.at[0] = 1
  }
  overlap.context.command.payload = copy(overlap.input)
  refusal(overlap, 'overlap', 'input.anchors[1]')
  const unsupported = open()
  unsupported.state.lanes[1].exit.at[1] = 0.01
  refusal(unsupported, 'invalid_lane', 'state.lanes[1]')
  const changed = open()
  changed.input.exits[1].at[1] = 0.01
  changed.context.command.payload = copy(changed.input)
  refusal(changed, 'anchor_mismatch', 'input.exits[1].at')
  const duplicate = open()
  duplicate.input.anchors[1] = copy(duplicate.input.anchors[0])
  refusal(duplicate, 'duplicate_socket', 'input.anchors[1].name')
})

test('the scene key preserves exact UTF-16 units and the upper active tick boundary', () => {
  for (const codes of fixture.seedUnits) {
    const raw = open()
    const seed = String.fromCharCode(...codes)
    raw.state.planKey = JSON.stringify([fixture.release.generator, seed, 'world', 1])
    raw.context.command.world = raw.state.planKey
    const result = commit(copy(raw))
    assert.deepEqual(units(JSON.parse(result.next.history[0].receipt.planKey)[1]), codes)
    assert.deepEqual(units(JSON.parse(JSON.parse(result.events[0].id)[0])[1]), codes)
  }
  const base = open()
  base.context.tick = base.input.startTick = '18446744073709551554'
  base.input.endTick = '18446744073709551615'
  base.context.command.payload = copy(base.input)
  const claim = commit(base)
  const loop = advance(base, claim.next, { ...fixture.consumer.enter, tick: '18446744073709551614', offset: 0 }, claim.events[0].poses)
  advance(base, loop.next, { ...fixture.consumer.depart, tick: base.input.endTick }, claim.events[0].poses)
  base.input.endTick = '18446744073709551616'
  refusal(base, 'invalid_tick', 'input.endTick')
})

// The survey is a test fixture. World creation and the pinned consumers run
// natively so their full runtime objects never become scene save records.
function worldJourney(seed) {
  const world = createWorld(seed, { cacheScale: 0.04 })
  assert.ok(Number.isFinite(world.s))
  const base = open()
  const { state, input, context } = base
  state.planKey = JSON.stringify([fixture.release.generator, seed, 'world', 1])
  context.command.world = state.planKey
  input.group = 'bench/' + String(world.s)
  context.command.target = input.group
  const grade = ((Math.abs(world.s) % 17) - 8) / 128
  for (const [i, lane] of state.lanes.entries()) {
    lane.group = input.group
    lane.grade = grade
    lane.exit.at[1] = grade * lane.exit.at[2]
    input.exits[i] = copy(lane.exit)
  }
  context.command.payload = copy(input)
  const denied = copy(base)
  denied.context.consent = copy(fixture.negative.context.consent)
  refusal(denied, fixture.invalid.reason, fixture.invalid.receipt.field)
  const claim = commit(base)
  const poses = claim.events[0].poses
  assert.equal(JSON.parse(claim.receipt.planKey)[1], seed)
  assert.equal(claim.receipt.group, input.group)
  for (const pose of poses) {
    for (const p of [...pose.approach, ...pose.feet, pose.cancel.at]) {
      assert.ok(Math.abs(p[1] - p[2] * grade) < 0.000001)
    }
  }
  const enter = advance(base, claim.next, fixture.consumer.enter, poses)
  const resume = advance(base, copy(enter.next), fixture.consumer.resume, poses)
  const depart = advance(base, resume.next, fixture.consumer.depart, poses)
  const cancel = advance(base, claim.next, fixture.consumer.losses[0], poses)
  const again = reclaim(base, cancel.next, 20)
  const replay = copy(base)
  replay.state = copy(again.next)
  assert.deepEqual(call(replay), { ok: true, next: again.next, events: [], reason: null, receipt: claim.receipt })
  return { stream: world.s, grade, poses, resume: resume.receipt, depart: depart.receipt, again: again.receipt }
}

test('ordinary world creation in reverse order preserves each independent bench exchange', () => {
  const forward = fixture.worlds.map(worldJourney)
  const reverse = [...fixture.worlds].reverse().map(worldJourney).reverse()
  assert.deepEqual(reverse, forward)
  assert.notEqual(forward[0].stream, forward[1].stream)
  assert.notEqual(forward[0].resume.planKey, forward[1].resume.planKey)
})

test('the zero and double-zero seed exchanges retain distinct saved world identities', () => {
  const seeds = fixture.seedUnits.slice(0, 2).map(codes => String.fromCharCode(...codes))
  const forward = seeds.map(worldJourney)
  const reverse = [...seeds].reverse().map(worldJourney).reverse()
  assert.deepEqual(reverse, forward)
  assert.notEqual(forward[0].resume.planKey, forward[1].resume.planKey)
  for (const [i, result] of forward.entries()) {
    assert.deepEqual(units(JSON.parse(result.again.planKey)[1]), fixture.seedUnits[i])
  }
})
