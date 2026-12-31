import test from 'node:test'
import assert from 'node:assert/strict'
import fixture from '../src/world-depth/trip/examples.json' with {type: 'json'}
import admission from '../evidence/A/A-TRIP.A03/vector.json' with {type: 'json'}
import {orderSettleJourney} from '../src/world-depth/trip/owner/order.js'
import {eligibleSettleJourney} from '../src/world-depth/trip/owner/eligible.js'

const {state, input, context, expected} = fixture

function offer({seed, priority}) {
  const local = structuredClone(context)
  const world = JSON.parse(state.planKey)
  world[1] = seed
  local.command.world = local.binding.planKey = JSON.stringify(world)
  return {id: input.trip, priority, input: admission.input, context: local}
}

test('A-TRIP.A03 excludes a neighbouring world before comparing priorities or duplicate trip IDs', () => {
  const offers = admission.offers.map(offer)
  const before = structuredClone([state, input, context, offers])
  assert.equal(state.schema, admission.version)
  const selection = eligibleSettleJourney(state, input, context, offers)
  const {eligible, ...receipt} = admission.expected
  assert.deepEqual(selection.eligible, eligible)
  assert.equal(selection.next, state)
  assert.deepEqual(selection.events, [])
  for (const [key, value] of Object.entries(receipt)) assert.equal(selection.receipt[key], value)
  assert.deepEqual(orderSettleJourney(state, input, context, offers), expected)
  assert.deepEqual(orderSettleJourney(state, input, context, [...offers].reverse()), expected)
  const denied = orderSettleJourney(state, input, context, [offers[0]])
  assert.equal(denied.reason, admission.refusal.reason)
  assert.equal(denied.receipt.field, admission.refusal.field)
  assert.equal(denied.next, state)
  assert.deepEqual(denied.events, [])
  for (const field of admission.unchanged) assert.deepEqual(denied.next[field], before[0][field])
  assert.deepEqual([state, input, context, offers], before)
})

test('A-TRIP.A03 never borrows host authority, clearance or a current observation for scoped offers', () => {
  const local = offer(admission.offers[1])
  for (const edit of [
    row => { row.context.authority = 'guest' },
    row => { row.context.clock.mode = 'horde' },
    row => { row.context.epoch++ },
    row => { row.context.command.revision++ },
    row => { row.context.binding.schema++ },
    row => { row.context.clock.tick++ },
    row => { row.context.clock.gameMs++ },
    row => { row.context.clear = false },
    row => { row.context = undefined },
    row => { row.input.party.pop(); row.context.command.payload = row.input },
    row => { row.input.loads = []; row.context.command.payload = row.input },
    row => { row.input.to = 'elsewhere'; row.context.command.payload = row.input },
    row => Object.defineProperty(row.context, 'phase', {get: () => assert.fail('phase getter')})
  ]) {
    const bad = structuredClone(local)
    edit(bad)
    assert.deepEqual(eligibleSettleJourney(state, input, context, [bad, local]).eligible, [1])
  }
  const direct = {id: input.trip, priority: 1, input}
  const other = {id: 'a', priority: 1, input: {...input, trip: 'a'}}
  const order = rows => orderSettleJourney(state, input, context, rows)
  assert.equal(order([direct, other]).reason, 'candidate_not_selected')
  assert.equal(order([direct, local]).reason, 'duplicate_candidate')
  assert.deepEqual(order([{...direct, priority: 2}, other]), expected)
  const retry = orderSettleJourney(expected.next, input, context, null)
  assert.equal(retry.next, expected.next)
  assert.deepEqual(retry.receipt, expected.receipt)
  assert.deepEqual(retry.events, [])
})
