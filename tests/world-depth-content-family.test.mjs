import test from 'node:test'
import assert from 'node:assert/strict'
import { GENERATOR_ID } from '../Elsewhere/src/revision.js'
import { rankCandidates } from '../Elsewhere/src/world-depth/random.js'
import { resolveFamily } from '../src/world-depth/composition/schema.js'
import { papers } from '../src/papers.js'
import { items } from '../src/items.js'
// Synthetic sources and decisions for contract testing only. All records are
// local to this fixture. They do not reference any registered game assets.
import { createHash } from 'node:crypto'
const copy = value => JSON.parse(JSON.stringify(value))
const digest = value => createHash('sha256').update(JSON.stringify(value)).digest('hex')

function makeFixture(seed, pair) {
  const planKey = JSON.stringify([pair.generator, seed, 'world', 1])
  const state = { planKey, revision: 19, retained: { package: 'prior-print', entries: 1 } }
  const request = { planKey, family: 'printed-case', version: 2, role: 'waybill' }
  const family = {
    id: request.family, schema: 1, version: 2, procedure: 'read-print', revision: 3,
    roles: ['waybill', 'waybill.copy'], requires: ['print-retained'],
    budget: { triangles: 6000, low: 800, bytes: 524288 },
    slots: [
      { id: 'carrier', mount: 'desk', required: true, support: [0, 0, 0], metres: [.22, .024, .154],
        sockets: [{ id: 'grip.left', at: [-.11, .012, 0] }, { id: 'grip.right', at: [.11, .012, 0] }],
        actions: ['open', 'read', 'close'], materials: ['board', 'metal'], label: 'freight.label', cue: 'case.open' },
      { id: 'seal', mount: 'cover', required: false, support: [0, .023, 0], metres: [.021, .001, .02],
        sockets: [{ id: 'patch', at: [0, .023, 0] }],
        actions: ['identify'], materials: ['ink'], label: 'seal.label', cue: 'seal.read' }
    ],
    variants: ['clasp', 'slider'].map(id => ({ id, parts: [
      { id: 'carrier', source: id }, { id: 'seal', source: 'stamp', alternate: 'ring' }
    ] }))
  }
  const context = { seed, pair, build: 'development', family, facts: ['print-retained'], reviews: [],
    sources: [], available: [], labels: { 'freight.label': 'Freight waybill', 'case.open': 'Open case',
      'seal.label': 'Issue stamp', 'seal.read': 'Raised circle' } }
  function register(value) {
    value.path = 'fixture-only/' + value.id + '.json'
    value.rights = 'example/' + value.id
    value.sha256 = digest(value)
    context.reviews.push({ id: value.rights, path: value.path, sha256: value.sha256, status: 'approved',
      owner: 'fixture', reviewer: 'fixture', evidence: 'in-memory unit test', uses: ['development'] })
  }
  register(family)
  for (const id of ['clasp', 'slider', 'stamp', 'ring']) {
    const main = id === 'clasp' || id === 'slider'
    const section = family.slots[main ? 0 : 1]
    const fixed = { shape: main ? 'shell' : 'plate', joint: 'fixed', metres: section.metres.slice() }
    const parts = [fixed]
    if (main) {
      parts.push({ shape: 'plate', joint: 'hinge', axis: 'x', travel: 105, metres: [.22, .004, .15] })
      parts.push(id === 'clasp'
        ? { shape: 'bar', joint: 'hinge', axis: 'x', travel: 60, metres: [.018, .002, .014] }
        : { shape: 'pin', joint: 'slide', axis: 'x', travel: .012, metres: [.024, .003, .004] })
    }
    if (id === 'ring') fixed.shape = 'frame'
    const source = { ...copy(section), id, unit: 'm', roles: family.roles.slice(), parts,
      triangles: main ? 5040 : 128, bytes: main ? 386000 : 12000 }
    const low = { ...copy(source), id: id + '-low', triangles: main ? 604 : 18, bytes: main ? 56000 : 1600 }
    source.equivalent = low.id
    for (const item of [source, low]) {
      register(item)
      context.sources.push(item)
      context.available.push(item.id)
    }
  }
  return { state, request, context }
}

const pair = { generator: GENERATOR_ID, pin: 'test', atlas: 'test', game: 'test' }
const packet = (seed = '0') => makeFixture(seed, pair)
function inspect({ state, request, context }, reason, field) {
  const before = copy({ state, request, context })
  const result = resolveFamily(state, request, context)
  assert.equal(result.next, state)
  assert.deepEqual(result.events, [])
  assert.deepEqual({ state, request, context }, before)
  if (reason) {
    assert.equal(result.ok, false)
    assert.equal(result.reason, reason)
    if (field) assert.equal(result.receipt.field, field)
  } else {
    assert.equal(result.ok, true, result.reason)
    assert.equal(result.receipt.states, 2)
    assert.equal(result.receipt.planKey, request.planKey)
    assert.equal(result.receipt.role, request.role)
  }
  return result
}
const asset = (x, id) => x.context.sources.find(row => row.id === id)
const remove = (x, key) => { x.context.available = x.context.available.filter(id => id !== key) }

test('A-CONTENT.01 binds one assembly and its equivalent without changing the retained plan', () => {
  const selected = new Set()
  const controls = ['Estuary', 'Halcyon', 'Ember-Field', '0', '00', 'Kite Quay 71', 'Sable/ともしび/Νότος',
    'pair-' + String.fromCharCode(55296) + '-A']
  for (const seed of controls) {
    const x = packet(seed)
    const { family } = x.context
    assert.equal(x.context.labels['freight.label'], papers.waybill.name)
    assert.equal(items.waybill.action, 'Read')
    const first = inspect(x)
    const { assembly } = first.receipt
    const key = JSON.stringify(['composition', family.id, family.version, x.request.role])
    assert.equal(assembly.id, rankCandidates(seed, 'A', key, ['slider', 'clasp'])[0])
    selected.add(assembly.id)
    assert.equal(assembly.triangles, 5168)
    assert.equal(assembly.low, 622)
    assert.equal(assembly.bytes, 455600)
    for (const part of assembly.parts) {
      assert.equal(part.repair, null)
      assert.equal(part.high.sha256, asset(x, part.high.id).sha256)
      assert.equal(part.low.sha256, asset(x, part.high.id + '-low').sha256)
      assert.ok(part.high.triangles > part.low.triangles)
    }
    const reopened = JSON.parse(JSON.stringify(x))
    const c = reopened.context
    for (const a of [c.available, c.sources, c.reviews, c.family.slots, c.family.variants]) a.reverse()
    for (const row of c.family.variants) row.parts.reverse()
    for (const row of c.sources) {
      row.parts.reverse()
      row.materials.reverse()
      row.sockets.reverse()
    }
    assert.deepEqual(inspect(reopened), first)
    first.receipt.assembly.parts.length = 0
    assert.equal(inspect(reopened).receipt.assembly.parts.length, 2)
    assert.equal(reopened.context.seed, seed)
    assert.deepEqual(reopened.state.retained, { package: 'prior-print', entries: 1 })
  }
  assert.equal(selected.size, 2)
})

test('an unavailable or unapproved optional stamp can use only its declared, reviewed substitute', () => {
  const x = packet()
  const normal = inspect(x)
  remove(x, 'stamp')
  const repaired = inspect(x)
  const { assembly } = repaired.receipt
  assert.equal(assembly.id, normal.receipt.assembly.id)
  assert.deepEqual(assembly.parts[0], normal.receipt.assembly.parts[0])
  assert.equal(assembly.parts[1].high.id, 'ring')
  assert.deepEqual(assembly.parts[1].repair, { from: 'stamp', reason: 'missing_source' })
  assert.equal(assembly.parts[1].cue, 'seal.read')
  assert.equal(assembly.parts[1].label, normal.receipt.assembly.parts[1].label)
  x.context.available.push('stamp')
  const mark = x.context.reviews.find(row => row.id === 'example/stamp')
  mark.status = 'pending'
  assert.equal(inspect(x).receipt.assembly.parts[1].repair.reason, 'unapproved_source')
  mark.status = 'approved'
  assert.deepEqual(inspect(x), normal)
  remove(x, 'ring')
  inspect(x, 'missing_source', 'variants.clasp.slots.seal.alternate')
})

test('a required source cannot disappear or silently borrow another component', () => {
  const x = packet()
  remove(x, 'slider')
  inspect(x, 'missing_required_role', 'variants.slider.slots.carrier.source')
  x.context.family.variants[1].parts[0].alternate = 'clasp'
  inspect(x, 'invalid_substitution', 'variants.slider.slots.carrier.alternate')
  const wrong = packet()
  wrong.context.family.variants[0].parts[1].alternate = 'absent'
  inspect(wrong, 'invalid_substitution')
  const loop = packet()
  loop.context.family.variants[1].parts[1].alternate = 'stamp'
  inspect(loop, 'invalid_substitution')
})

test('a name, hue, wording, catalogue order or global origin cannot create structural credit', () => {
  const x = packet()
  const swapped = asset(x, 'slider')
  swapped.parts = copy(asset(x, 'clasp').parts).reverse()
  asset(x, 'slider-low').parts = copy(swapped.parts)
  Object.assign(swapped, { colour: '#c30', name: 'Different', origin: [75, 6, -22] })
  x.context.labels['freight.label'] = 'Another reading'
  inspect(x, 'cosmetic_only', 'variants.slider')
  x.context.family.variants.pop()
  inspect(x, 'insufficient_variation')
})

test('exact dimensions, support and the measured two millimetre socket boundary apply at both tiers', () => {
  for (const id of ['clasp', 'clasp-low', 'ring', 'ring-low']) {
    const x = packet()
    const a = asset(x, id)
    a.sockets[0].at[0] += .002
    a.metres[0] *= 1.01
    inspect(x)
    a.sockets[0].at[2] = .0001
    inspect(x, id.endsWith('-low') ? 'incompatible_equivalent' : 'incompatible_source')
  }
  for (const change of [
    p => { p.unit = 'cm' }, p => { p.metres[1] *= .989 }, p => { p.mount = 'other' },
    p => { p.support[1] += .0021 }, p => { p.actions.pop() }, p => { p.roles.shift() },
    p => { p.materials.pop() }, p => { p.label = 'other' }, p => { p.sockets.pop() },
    p => { p.cue = '' }
  ]) {
    const x = packet()
    change(asset(x, 'clasp'))
    inspect(x, 'incompatible_source')
  }
})

test('a permission belongs to exact source bytes and the intended build, including low detail', () => {
  for (const change of [
    c => { c.build = 'release' },
    c => { c.family.sha256 = 'b'.repeat(64) },
    c => { c.reviews[0].reviewer = ' ' },
    c => { c.reviews[0].status = 'pending' },
    c => { c.reviews[0].evidence = '' },
    c => { c.reviews[0].owner = '' },
    c => { c.reviews.find(r => r.id === 'example/clasp-low').status = 'rejected' },
    c => { c.sources[0].path = 'folder/../fixture.json' },
    c => { c.sources[0].sha256 = '0'.repeat(64) }
  ]) {
    const x = packet()
    change(x.context)
    inspect(x, 'unapproved_source')
  }
  const x = packet()
  remove(x, 'clasp-low')
  inspect(x, 'missing_equivalent')
})

test('budget, malformed geometry, unresolved wording and story facts are checked before selection', () => {
  for (const [error, change] of [
    ['over_budget', c => { c.family.budget.triangles = 5167 }],
    ['over_budget', c => { c.family.budget.low = 621 }],
    ['over_budget', c => { c.family.budget.bytes = 455599 }],
    ['invalid_construction', c => { c.sources[0].parts[1].travel = 0 }],
    ['missing_fact', c => { c.facts = [] }],
    ['invalid_catalogue', c => { c.available.push(c.available[0]) }],
    ['invalid_slot', c => { delete c.labels['case.open'] }],
    ['missing_slot', c => { c.family.variants[1].parts.pop() }],
    ['invalid_procedure', c => { c.family.revision = 0 }],
    ['invalid_catalogue', c => { c.sources[0] = c.sources[1] }]
  ]) {
    const x = packet()
    change(x.context)
    inspect(x, error)
  }
})

test('an unsupported role, version or a crossed world is refused before a subsequent legitimate read', () => {
  const first = packet()
  const saved = copy(first)
  const changed = copy(first)
  changed.context.seed = '00'
  inspect(changed, 'wrong_world')
  changed.context.seed = ' 0'
  inspect(changed, 'invalid_seed')
  const next = copy(saved)
  next.request.role = 'not-a-print'
  inspect(next, 'unsupported_role')
  next.request.role = 'waybill.copy'
  next.request.version++
  inspect(next, 'version_conflict')
  next.request.version = first.request.version
  assert.equal(inspect(next).receipt.role, 'waybill.copy')
  assert.deepEqual(first, saved)
  assert.deepEqual(inspect(first), inspect(saved))
})

test('a low-cost equivalent can drop fixed trim while keeping every independent movement', () => {
  for (const id of ['clasp', 'slider']) {
    const x = packet()
    const simpler = asset(x, id + '-low')
    const original = asset(x, id)
    original.parts.push({ shape: 'bar', joint: 'fixed', metres: [.03, .001, .003] })
    inspect(x)
    for (const edit of [
      p => { p.length = 1 },
      p => { p[1].axis = 'z' },
      p => { p[2].travel *= .9 },
      p => { p[2].joint = 'free' },
      p => { p[1].joint = 'fixed' }
    ]) {
      const parts = copy(simpler.parts)
      edit(simpler.parts)
      inspect(x, 'incompatible_equivalent')
      simpler.parts = parts
      inspect(x)
    }
  }
})
