import test from 'node:test'
import assert from 'node:assert/strict'
import example from '../tools/world-depth/pack/examples.json' with { type: 'json' }
import { validateRecipe } from '../tools/world-depth/pack/contract.js'
import { schemaValidateRecipe as inspect } from '../tools/world-depth/pack/owner/schema.js'
import { receiveValidateRecipe as receive } from '../tools/world-depth/pack/client/receive.js'

const clone = value => JSON.parse(JSON.stringify(value))
const fresh = () => clone([example.state, example.input, example.context])
function deny(state, result, code, field) {
  assert.equal(result.ok, false)
  assert.equal(result.next, state)
  assert.deepEqual(result.events, [])
  assert.equal(result.reason, code)
  if (field) assert.equal(result.receipt.field, field)
}

test('A-PACK.A01 and B01 retain the accepted package on interruption and re-inspect the reordered recipe', () => {
  const request = fresh()
  const saved = JSON.stringify(request)
  const result = inspect(...request)
  assert.ok(result.ok)
  assert.deepEqual(result, validateRecipe(...request))
  assert.deepEqual(result.receipt.inventory.map(row => row.id), example.fingerprints.inventoryOrder)
  const [state, input, context] = JSON.parse(saved)
  for (const list of [input.anchors, input.texts, context.resources, context.texts]) list.reverse()
  for (const row of context.resources) {
    for (const list of [row.dependencies, row.exclusions, row.anchors]) list?.reverse()
  }
  const retry = inspect(state, input, context)
  const wire = clone(retry)
  const reply = receive(state, input, context, wire)
  assert.deepEqual(reply, result)
  assert.deepEqual(retry, result)
  assert.equal(reply.next, state)
  assert.notEqual(reply.receipt, wire.receipt)
  wire.receipt.bounds.max[0] = 123
  wire.next.receipts.length = 0
  assert.deepEqual(reply, result)
  assert.deepEqual(state, example.state)
  assert.equal(JSON.stringify(request), saved)
  const subsequent = { ...input, recipe: example.subsequentRecipe }
  const next = receive(state, subsequent, context, inspect(state, subsequent, context))
  assert.equal(next.ok, true)
  assert.notEqual(next.receipt.hash, reply.receipt.hash)
  assert.deepEqual(next.next, state)
  assert.deepEqual(next.events, [])
})

test('A-PACK.A01 declares all eight required fields, checks presence first and preserves the caller', () => {
  assert.ok(Object.isFrozen(inspect.fields))
  assert.deepEqual(Object.keys(inspect.fields), Object.keys(example.input))
  for (const [key, field] of Object.entries(inspect.fields)) {
    assert.ok(field.required && field.domain && Object.isFrozen(field))
    const [state, input, context] = fresh()
    delete input[key]
    const snapshot = clone(input)
    deny(state, inspect(state, input, context), 'missing_field', 'input.' + key)
    assert.deepEqual(input, snapshot)
    assert.deepEqual(state, example.state)
  }
  const [state, input] = fresh()
  delete input.recipe
  Object.defineProperty(input, 'source', { get() { throw Error('read a value before checking for missing fields') } })
  deny(state, inspect(state, input, null), 'missing_field', 'input.recipe')
})

test('non-data fields, cycles and extra keys never enter an offline inspection', () => {
  for (const edit of [
    x => Object.defineProperty(x, 'recipe', { enumerable: false }),
    x => Object.defineProperty(x.anchors[0], 'name', { get() { throw Error('read a pose accessor') } }),
    x => Object.defineProperty(x.anchors[1].at, '1', { get() { throw Error('read a coordinate accessor') } }),
    x => { x.anchors[0].at = x },
    x => { x.metres[Symbol('other')] = 0 },
    x => { x.triangles.push(1); delete x.triangles[1] },
    x => { x.texts[-1] = 'absent' }
  ]) {
    const [state, input, context] = fresh()
    edit(input)
    deny(state, inspect(state, input, context), 'invalid_record')
    assert.deepEqual(state, example.state)
  }
  const [state, input, context] = fresh()
  deny(state, inspect(state, { ...input, more: 1 }, context), 'unknown_field', 'input.more')
})

test('the recipe owner alone enforces permissions, fallback, scale, dependencies, lifetimes and budget', () => {
  for (const edit of [
    (i, c) => { c.licences[0].uses = ['development'] },
    (i, c) => { c.resources[0].owner = '' },
    i => { i.fallback = i.source },
    i => { i.metres[0] *= 1.02 },
    (i, c) => { c.texts.pop() },
    (i, c) => { c.resources[example.cycle.resource].dependencies = example.cycle.dependencies.slice() },
    (i, c) => { c.resources[0].proxy = true },
    (i, c) => { c.budget-- },
    (i, c) => { c.resources[3].lifetime = 'voice' },
    (i, c) => { c.resources[2].frames++ },
    (i, c) => { c.resources[3].width++ },
    (i, c) => { c.resources[1].collision = 'none' }
  ]) {
    const [state, input, context] = fresh()
    edit(input, context)
    const before = clone([state, input, context])
    const original = validateRecipe(state, input, context)
    assert.equal(original.ok, false)
    const result = inspect(state, input, context)
    assert.deepEqual(result, original)
    const stale = validateRecipe(...fresh())
    assert.deepEqual(receive(state, input, context, stale), original)
    assert.deepEqual([state, input, context], before)
  }
})

test('A-PACK.B01 checks version, generation, world, logical and physical roles before presentation', () => {
  const different = (text, index, replacement) => {
    const key = JSON.parse(text)
    key[index] = replacement
    return JSON.stringify(key)
  }
  for (const [code, edit] of [
    ['unknown_version', r => { r.receipt.roles[0].schema = 2 }],
    ['unknown_version', r => { r.receipt.planKey = different(r.receipt.planKey, 3, 2) }],
    ['wrong_world', r => { r.next.planKey = different(r.next.planKey, 0, 'different generator') }],
    ['wrong_world', r => { r.receipt.roles[0].planKey = different(r.receipt.planKey, 1, 'other') }],
    ['stale_revision', r => { r.next.revision-- }],
    ['invalid_result', r => { delete r.receipt.roles[0].schema }],
    ['binding_conflict', r => { r.receipt.roles[0].role = 'alias' }],
    ['binding_conflict', r => { r.receipt.roles[0].siteId += 'x' }],
    ['state_conflict', r => { r.next.receipts.pop() }],
    ['effects_conflict', r => { r.events.push('install') }],
    ['result_conflict', r => { r.ok = 1 }],
    ['receipt_conflict', r => { r.receipt.hash = 'old' }],
    ['receipt_conflict', r => { r.receipt.fallback.label = 'elsewhere' }],
    ['receipt_conflict', r => { r.receipt.inventory[0].owner = 'other' }],
    ['receipt_conflict', r => { r.receipt.previews[0].entity = 'moved' }],
    ['receipt_conflict', r => { r.receipt.bounds.max[2]++ }]
  ]) {
    const args = fresh()
    const expected = validateRecipe(...args)
    const wire = clone(expected)
    edit(wire)
    const before = clone(wire)
    deny(args[0], receive(...args, wire), code)
    assert.deepEqual(wire, before)
    assert.deepEqual(args, fresh())
    assert.deepEqual(receive(...args, clone(expected)), expected)
  }
})

test('the response reader never invokes a getter or trusts a hash as a substitute for the data', () => {
  const trap = { get() { throw Error('invoked an accessor') } }
  for (const edit of [
    r => Object.defineProperty(r, 'next', trap),
    r => Object.defineProperty(r.next, 'planKey', trap),
    r => Object.defineProperty(r.receipt, 'roles', trap),
    r => Object.defineProperty(r.receipt.roles[0], 'schema', trap),
    r => Object.defineProperty(r.receipt.roles, 0, trap),
    r => Object.defineProperty(r.receipt.inventory[0], 'bytes', trap),
    r => Object.defineProperty(r.receipt.bounds.min, 0, trap),
    r => Object.defineProperty(r, 'preview', { value: 1 }),
    r => { r.receipt[Symbol('extra')] = 1 },
    r => { delete r.receipt.inventory[0] },
    r => { r.receipt.inventory = r },
    r => { r.receipt.anchors = Object.create([]) }
  ]) {
    const args = fresh()
    const wire = clone(validateRecipe(...args))
    edit(wire)
    const denied = receive(...args, wire)
    assert.equal(denied.ok, false)
    assert.equal(denied.next, args[0])
    assert.deepEqual(denied.events, [])
    assert.deepEqual(args, fresh())
  }
})

test('a local-only recipe keeps no preview or schema field and tolerates reordered record keys', () => {
  const args = fresh()
  const [state, input, context] = args
  input.anchors = [{ name: 'base', at: [0, 0, 0] }, { name: 'site', at: [0, 0.8, 0.3] }]
  context.roles = []
  const first = inspect(...args)
  assert.ok(first.ok)
  assert.deepEqual(first.receipt.previews, [])
  assert.deepEqual(first.receipt.roles, [])
  assert.equal(Object.hasOwn(state, 'schema'), false)
  const wire = Object.fromEntries(Object.entries(clone(first)).reverse())
  wire.receipt = Object.fromEntries(Object.entries(wire.receipt).reverse())
  assert.deepEqual(receive(...args, wire), first)
  assert.deepEqual(first.receipt.inventory.map(row => [row.id, row.lifetime]),
    [['paint', 'scene'], ['shell', 'scene'], ['simple', 'package'], ['tone', 'voice']])
  const bad = clone(wire)
  bad.receipt.roles.push(example.context.roles[0])
  deny(state, receive(...args, bad), 'binding_conflict', 'result.receipt.roles')
  assert.deepEqual(state, example.state)
})

test('a reviewed hash cannot admit an edited source or a proxy in a release', () => {
  const args = fresh()
  const original = inspect(...args)
  const [state, , context] = args
  const image = context.resources.find(row => row.kind === 'image')
  image.bytes[1]++
  const different = inspect(...args)
  assert.equal(different.ok, true)
  assert.notEqual(different.receipt.hash, original.receipt.hash)
  deny(state, receive(...args, original), 'receipt_conflict', 'result.receipt')
  assert.deepEqual(receive(...args, clone(different)), different)
  context.build = 'development'
  image.proxy = true
  const temporary = inspect(...args)
  assert.equal(temporary.ok, true)
  assert.deepEqual(receive(...args, clone(temporary)), temporary)
  context.build = 'release'
  const refused = validateRecipe(...args)
  assert.equal(refused.ok, false)
  assert.deepEqual(receive(...args, clone(temporary)), refused)
  assert.deepEqual(state, example.state)
})
