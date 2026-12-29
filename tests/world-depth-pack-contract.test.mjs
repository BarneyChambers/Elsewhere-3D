import test from 'node:test'
import assert from 'node:assert/strict'
import examples from '../tools/world-depth/pack/examples.json' with {type: 'json'}
import {validateRecipe} from '../tools/world-depth/pack/contract.js'
import {channelOf, cues} from '../src/audio-cues.js'
import {mixDefaults, region} from '../src/audio-mixer.js'
import {centre, spatial} from '../src/audio-space.js'

const copy = value => JSON.parse(JSON.stringify(value))
const units = value => Array.from({length: value.length}, (_, i) => value.charCodeAt(i))

// Split multiplication into sixteen-bit limbs to retain exact integer products.
function fingerprint(value) {
  const text = JSON.stringify(value)
  const multiply = (x, y) => {
    const low = (x & 65535) * y
    const high = ((x >>> 16) * (y & 65535) % 65536) * 65536
    return (low + high) >>> 0
  }
  let left = 2166136261
  let right = 2246822519
  for (let i = 0; i < text.length; i++) {
    const unit = text.charCodeAt(i)
    for (const octet of [unit % 256, Math.floor(unit / 256)]) {
      left = multiply(left ^ octet, 16777619)
    }
    const mixed = multiply(right ^ unit, 3266489917)
    right = (mixed ^ (mixed >>> 13)) >>> 0
  }
  return [left, right].map(n => n.toString(16).padStart(8, '0')).join('')
}

function packet() {
  const {state, input, context} = examples
  return copy({state, input, context})
}

function inspect(data) {
  const before = copy(data)
  const result = validateRecipe(data.state, data.input, data.context)
  assert.deepEqual(data, before)
  assert.equal(result.next, data.state)
  assert.deepEqual(result.next, before.state)
  assert.deepEqual(result.events, [])
  assert.equal(result.next.receipts.length, examples.expectedReceiptCount)
  assert.deepEqual(result.next.receipts, before.state.receipts)
  assert.deepEqual(result.next.package, before.state.package)
  assert.deepEqual(copy(result), result)
  return result
}

// Transport may reorder object keys. Reconstruct the documented byte stream
// from the archived values only, including every nested record in the hash.
function expectedResult(archive = examples) {
  const result = copy(archive.expected)
  const r = result.receipt
  const order = archive.fingerprints.inventoryOrder
  assert.deepEqual(r.inventory.map(row => row.id), order)
  const raw = order.map(id => archive.context.resources.find(row => row.id === id).bytes)
  const ordered = (row, keys) => Object.fromEntries(keys.filter(key => Object.hasOwn(row, key))
    .map(key => [key, row[key]]))
  const bounds = row => ({min: row.min, max: row.max})
  const inventory = r.inventory.map((row, i) => {
    assert.equal(raw[i].length, row.bytes)
    const common = ordered(row, ['id', 'kind', 'owner', 'licence', 'uses', 'lifetime', 'proxy', 'bytes'])
    const entry = {...common, hash: fingerprint(raw[i]), dependencies: row.dependencies, exclusions: row.exclusions}
    if (row.kind === 'mesh') {
      return {...entry, unit: row.unit, collision: row.collision, anchors: row.anchors,
        triangles: row.triangles, bounds: bounds(row.bounds), label: row.label}
    }
    if (row.kind === 'image') return {...entry, width: row.width, height: row.height}
    return {...entry, frames: row.frames, channels: row.channels, rate: row.rate}
  })
  const receipt = {
    planKey: r.planKey, recipe: r.recipe, source: r.source, licence: r.licence, build: r.build,
    metres: r.metres, bounds: bounds(r.bounds), fallback: ordered(r.fallback, ['id', 'label']),
    texts: r.texts.map(row => ordered(row, ['key', 'value'])),
    anchors: r.anchors.map(row => ordered(row, ['name', 'at', 'yaw', 'role'])),
    roles: r.roles.map(row => ordered(row, ['planKey', 'schema', 'role', 'canonicalRole',
      'entity', 'siteId', 'at', 'level', 'slot', 'source', 'progressKey'])),
    previews: r.previews.map(row => ordered(row, ['planKey', 'role', 'siteId', 'entity'])),
    inventory, bytes: r.bytes
  }
  const withoutHashes = copy(receipt)
  for (const row of withoutHashes.inventory) delete row.hash
  assert.deepEqual(withoutHashes, r)
  receipt.hash = fingerprint([receipt, raw])
  result.receipt = receipt
  return result
}

// The role placements are offline ID examples supplied at the atlas boundary.
function worldPacket(seed, placement) {
  const data = packet()
  const {context, state} = data
  context.seed = seed
  const key = JSON.stringify([context.pair.generator, seed, 'world', 1])
  state.planKey = key
  const role = context.roles[0]
  role.planKey = key
  role.entity = JSON.stringify([key, 'entity', role.canonicalRole, role.slot])
  role.progressKey = JSON.stringify([key, 'progress', role.role, role.slot])
  if (placement) {
    role.siteId = placement.siteId
    role.at = copy(placement.at)
  }
  return data
}

function reorder(data) {
  data.context.resources.reverse()
  data.context.texts.reverse()
  data.context.licences[0].uses.reverse()
  data.input.anchors.reverse()
  data.input.texts.reverse()
  for (const resource of data.context.resources) {
    resource.dependencies.reverse()
    resource.exclusions.reverse()
    if (resource.anchors) resource.anchors.reverse()
  }
  return data
}

function refusal(data, reason, field, extra = {}) {
  const result = inspect(data)
  assert.deepEqual(result, {ok: false, next: data.state, events: [], reason, receipt: {field, ...extra}})
  assert.deepEqual(inspect(copy(data)), result)
  return result
}

test('existing audio consumers retain cue routing, centre and missing bank behaviour', () => {
  assert.equal(channelOf('pack'), 'interface')
  assert.deepEqual(cues.pack, ['unzip', 0.233, 6, 0.139, 1, 0.074])
  assert.equal(mixDefaults[channelOf('pack')], 0.81)
  assert.equal(channelOf('bird'), 'ambience')
  assert.equal(channelOf('step'), 'effects')
  assert.deepEqual(spatial({p: [0, 0], y: 0}, [0, 0], 0), centre)
  assert.deepEqual(centre, {gain: 1, pan: 0, cutoff: 18000, distance: 0, obstructed: false})
  assert.equal(region({cues: {}, rate: 24000}, null, 'absent'), undefined)
})

test('producer and consumer agree on raw bytes, labelled fallback and unchanged previous revision', () => {
  const data = packet()
  const archived = JSON.stringify(examples)
  assert.deepEqual(data, copy(data))
  assert.deepEqual(data, worldPacket(examples.worlds[0].seed, examples.worlds[0]))
  assert.equal(Object.hasOwn(data.input.anchors[0], 'at'), false)
  assert.equal(Object.hasOwn(data.input.anchors[0], 'yaw'), false)
  assert.equal(Object.hasOwn(data.context.roles[0], 'source'), false)
  assert.equal(data.input.anchors[1].yaw, 0)
  const expected = expectedResult()
  const result = inspect(data)
  assert.deepEqual(result, expected)
  const changed = Object.fromEntries(Object.entries(result.next).filter(([key, value]) =>
    JSON.stringify(value) !== JSON.stringify(data.state[key])))
  assert.deepEqual(changed, examples.expectedStateDifference)
  const {inventory, roles, previews, anchors, fallback, texts, bytes} = result.receipt
  assert.equal(bytes, data.context.budget)
  assert.equal(bytes, inventory.reduce((total, row) => total + row.bytes, 0))
  assert.deepEqual(roles, data.context.roles)
  assert.deepEqual(anchors.find(row => row.role).at, roles[0].at)
  assert.equal(previews[0].entity, roles[0].entity)
  assert.equal(previews[0].planKey, data.state.planKey)
  const main = inventory.find(row => row.id === data.input.source)
  const alternate = inventory.find(row => row.id === fallback.id)
  assert.deepEqual(main.bounds, alternate.bounds)
  assert.deepEqual(main.anchors, alternate.anchors)
  assert.equal(main.collision, alternate.collision)
  assert.deepEqual(main.triangles, [2, 1])
  assert.deepEqual(alternate.triangles, [1])
  assert.equal(texts.find(row => row.key === fallback.label).value, 'Landing beacon, low detail')
  assert.deepEqual(inspect(reorder(packet())), result)
  assert.deepEqual(inspect(packet()), result)
  assert.equal(JSON.stringify(examples), archived)
})

test('JSON record key order cannot change the expected inventory or receipt fingerprint', () => {
  function sortKeys(value) {
    if (Array.isArray(value)) return value.map(sortKeys)
    if (value === null || typeof value !== 'object') return value
    return Object.fromEntries(Object.keys(value).sort().map(key => [key, sortKeys(value[key])]))
  }
  const exchanged = copy(sortKeys(examples))
  const {state, input, context} = exchanged
  const result = inspect({state, input, context})
  assert.deepEqual(result, expectedResult(exchanged))
  assert.deepEqual(result, expectedResult())
  assert.deepEqual(inspect({state, input: exchanged.invalid.input, context}), exchanged.invalid.expected)
})

test('interrupt before publication, refuse the single changed licence and resume from saved bytes', () => {
  const snapshot = JSON.stringify(packet())
  const calculated = (() => {
    const unpublished = inspect(JSON.parse(snapshot))
    assert.deepEqual(unpublished, expectedResult())
    return {hash: unpublished.receipt.hash, revision: unpublished.next.revision, events: unpublished.events}
  })()
  const bad = JSON.parse(snapshot)
  bad.input = copy(examples.invalid.input)
  assert.deepEqual(bad.input, {...examples.input, licence: 'revoked'})
  const rejected = inspect(bad)
  assert.deepEqual(rejected, examples.invalid.expected)
  assert.deepEqual(inspect(copy(bad)), rejected)
  const restored = inspect(JSON.parse(snapshot))
  assert.deepEqual({hash: restored.receipt.hash, revision: restored.next.revision, events: restored.events}, calculated)
  assert.deepEqual(restored, expectedResult())
  const next = JSON.parse(snapshot)
  next.input.recipe = examples.subsequentRecipe
  const later = inspect(next)
  assert.equal(later.ok, true)
  assert.equal(later.receipt.recipe, examples.subsequentRecipe)
  assert.notEqual(later.receipt.hash, restored.receipt.hash)
  assert.deepEqual(later.receipt.inventory, restored.receipt.inventory)
  assert.deepEqual(later.next, examples.state)
})

test('cycle, orphan, exclusion and absent dependencies fail before packaging', () => {
  const cycle = packet()
  const edge = examples.cycle
  cycle.context.resources[edge.resource].dependencies = copy(edge.dependencies)
  refusal(cycle, edge.reason, edge.receipt.field)
  const orphan = packet()
  orphan.context.resources[0].dependencies = ['paint']
  refusal(orphan, 'orphan_resource', 'context.resources[2].id')
  const excluded = packet()
  excluded.context.resources[0].exclusions = ['tone']
  refusal(excluded, 'excluded_resource', 'context.resources[0].exclusions[0]')
  const missing = packet()
  missing.context.resources[0].dependencies = ['z', 'a']
  refusal(missing, 'missing_dependency', 'context.resources[0].dependencies[1]', {missing: [
    {id: 'a', reason: 'missing_dependency', field: 'context.resources[0].dependencies[1]'},
    {id: 'z', reason: 'missing_dependency', field: 'context.resources[0].dependencies[0]'}
  ]})
})

test('permission, fallback, scale, labels and provenance have stable field receipts', () => {
  const missingFallback = packet()
  missingFallback.input.fallback = 'absent'
  refusal(missingFallback, 'missing_fallback', 'input.fallback', {missing: [
    {id: 'absent', reason: 'missing_fallback', field: 'input.fallback'}
  ]})
  const dangling = packet()
  dangling.input.texts.push('unknown')
  refusal(dangling, 'missing_text', 'input.texts[2]', {missing: [
    {id: 'unknown', reason: 'missing_text', field: 'input.texts[2]'}
  ]})
  const cases = [
    [data => { data.context.licences[0].uses = ['development'] }, 'unlicensed', 'input.licence'],
    [data => { data.context.resources[2].licence = 'revoked' }, 'unlicensed', 'context.resources[2].licence'],
    [data => { data.context.resources[3].owner = '' }, 'missing_provenance', 'context.resources[3].owner'],
    [data => { data.input.metres[1] = 1.02 }, 'scale_mismatch', 'input.metres[1]'],
    [data => { data.input.metres[2] = 0.98 }, 'scale_mismatch', 'input.metres[2]'],
    [data => { data.context.resources[1].collision = 'none' }, 'fallback_mismatch', 'input.fallback'],
    [data => { data.context.resources[1].bytes[7] = 2 }, 'fallback_mismatch', 'input.fallback'],
    [data => { delete data.context.resources[1].label }, 'invalid_fallback', 'input.fallback'],
    [data => { data.input.texts = ['alt'] }, 'undeclared_text', 'context.resources[0].label'],
    [data => { data.input.anchors[0].name = 'missing' }, 'dangling_anchor', 'input.anchors[0].name'],
    [data => { data.context.roles = [] }, 'missing_required_role', 'input.anchors[0].role'],
    [data => { data.input.anchors[0].at = [0, 0, 0] }, 'binding_conflict', 'input.anchors[0].at'],
    [data => { data.context.budget = 53 }, 'over_budget', 'context.budget'],
    [data => { data.context.budget = 4294967296 }, 'invalid_budget', 'context.budget'],
    [data => { data.state.revision = -1 }, 'invalid_revision', 'state.revision'],
    [data => { data.context.roles[0].slot = 65536 }, 'invalid_slot', 'context.roles[0].slot'],
    [data => { data.context.roles[0].level = -32769 }, 'invalid_level', 'context.roles[0].level'],
    [data => { data.input.triangles[0] = 4294967296 }, 'invalid_lod', 'input.triangles[0]'],
    [data => { data.input.triangles = [3, 1] }, 'lod_mismatch', 'input.triangles'],
    [data => { data.context.resources[0].bytes[29] = 99 }, 'lod_bounds_mismatch', 'context.resources[0].bytes[22]'],
    [data => { data.context.resources[0].bytes.pop() }, 'truncated_mesh', 'context.resources[0].bytes[22]'],
    [data => { data.context.resources[3].bytes[0] = 256 }, 'invalid_byte', 'context.resources[3].bytes[0]'],
    [data => { data.context.resources[2].frames = 2 }, 'invalid_audio', 'context.resources[2].frames'],
    [data => { data.context.resources[3].width = 2 }, 'invalid_image', 'context.resources[3].height'],
    [data => { data.context.resources[0].lifetime = 'voice' }, 'invalid_lifetime', 'context.resources[0].lifetime'],
    [data => { data.context.resources[2].lifetime = 'scene' }, 'invalid_lifetime', 'context.resources[2].lifetime'],
    [data => { data.context.resources[3].lifetime = 'voice' }, 'invalid_lifetime', 'context.resources[3].lifetime'],
    [data => { data.context.resources[1].proxy = true }, 'proxy_forbidden', 'context.resources[1].proxy']
  ]
  for (const [change, reason, field] of cases) {
    const data = packet()
    change(data)
    refusal(data, reason, field)
  }
  const near = packet()
  near.input.metres[0] = 1 / 0.99
  assert.equal(inspect(near).ok, true)
  const development = packet()
  development.context.build = 'development'
  development.context.resources[1].proxy = true
  const proxy = inspect(development)
  assert.equal(proxy.ok, true)
  assert.equal(proxy.receipt.inventory.find(row => row.id === 'simple').proxy, true)
})

test('changing one image byte affects its fingerprint and the package alone', () => {
  const original = inspect(packet())
  const data = packet()
  data.context.resources[3].bytes[0] = 21
  const changed = inspect(data)
  assert.equal(changed.ok, true)
  assert.notEqual(changed.receipt.hash, original.receipt.hash)
  assert.notEqual(changed.receipt.inventory[0].hash, original.receipt.inventory[0].hash)
  assert.equal(changed.receipt.inventory[0].hash, fingerprint(data.context.resources[3].bytes))
  assert.deepEqual(changed.receipt.inventory.slice(1), original.receipt.inventory.slice(1))
  assert.deepEqual(inspect(reorder(copy(data))), changed)
})

test('two offline role placements survive reversed generation order and reject crossed identity', () => {
  const build = placement => {
    const data = worldPacket(placement.seed, placement)
    const result = inspect(data)
    assert.equal(result.ok, true)
    assert.deepEqual(units(JSON.parse(result.receipt.planKey)[1]), placement.units)
    assert.deepEqual(result.receipt.roles, data.context.roles)
    assert.deepEqual(result.receipt.anchors.find(row => row.role).at, placement.at)
    assert.equal(result.receipt.previews[0].siteId, placement.siteId)
    assert.deepEqual(inspect(reorder(copy(data))), result)
    return result
  }
  const forward = examples.worlds.map(build)
  const reverse = examples.worlds.slice().reverse().map(build).reverse()
  assert.deepEqual(reverse, forward)
  assert.notEqual(forward[0].receipt.hash, forward[1].receipt.hash)
  assert.notEqual(forward[0].receipt.roles[0].entity, forward[1].receipt.roles[0].entity)
  assert.notDeepEqual(forward[0].receipt.anchors, forward[1].receipt.anchors)
  assert.deepEqual(forward[0].receipt.inventory, forward[1].receipt.inventory)
  const crossed = packet()
  crossed.context.roles = copy(forward[1].receipt.roles)
  refusal(crossed, 'version_conflict', 'context.roles[0].planKey')
  const stale = packet()
  stale.state.planKey = forward[1].receipt.planKey
  refusal(stale, 'version_conflict', 'state.planKey')
})

test('exact UTF-16 identity and seed length survive JSON exchange', () => {
  const keys = []
  for (const vector of examples.seedVectors) {
    const seed = String.fromCharCode(...vector.units)
    const data = copy(worldPacket(seed))
    assert.deepEqual(units(data.context.seed), vector.units)
    if (!vector.valid) {
      refusal(data, 'invalid_seed', 'context.seed')
      continue
    }
    const result = inspect(data)
    assert.equal(result.ok, true)
    assert.deepEqual(units(JSON.parse(result.receipt.planKey)[1]), vector.units)
    assert.equal(result.receipt.planKey, JSON.stringify([data.context.pair.generator, seed, 'world', 1]))
    assert.deepEqual(inspect(copy(data)), result)
    assert.equal(keys.includes(result.receipt.planKey), false)
    keys.push(result.receipt.planKey)
  }
  assert.equal(examples.seedVectors.at(-2).units.length, 80)
  assert.equal(examples.seedVectors.at(-1).units.length, 81)
})
