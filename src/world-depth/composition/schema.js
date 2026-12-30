import { GENERATOR_ID } from '../../../Elsewhere/src/revision.js'
import { admitSeed } from '../../../Elsewhere/src/world-depth/admit.js'
import { rankCandidates } from '../../../Elsewhere/src/world-depth/random.js'

// Family v1 uses an exact version, metre-space sockets and a bounded set of
// assemblies. The caller supplies decoded source measurements and separate
// reviews of those bytes. A family cannot grant permission to its own parts.
const id = value => typeof value === 'string' && /^[A-Za-z0-9][A-Za-z0-9._/-]*$/.test(value) &&
  value.length <= 160 && !value.split('/').some(part => !part || part === '.' || part === '..')
const count = value => Number.isSafeInteger(value) && value > 0
const row = value => value !== null && typeof value === 'object' && !Array.isArray(value)
function list(values, max = 64) {
  if (!Array.isArray(values) || !values.length || values.length > max) return false
  for (let i = 0; i < values.length; i++) if (!Object.hasOwn(values, i)) return false
  return true
}
const names = ids => list(ids) && ids.every(id) && new Set(ids).size === ids.length
const point = p => Array.isArray(p) && p.length === 3 && [0, 1, 2].every(i => Number.isFinite(p[i]))
const size = v => point(v) && v.every(n => n > 0)
const same = (a, b) => a.length === b.length && a.every((value, index) => value === b[index])
const sortById = (a, b) => a.id < b.id ? -1 : a.id > b.id ? 1 : 0
const validDigest = s => typeof s === 'string' && /^[0-9a-f]{64}$/.test(s)
const nonblank = s => typeof s === 'string' && s.trim() !== ''

function keyed(rows) {
  if (!list(rows, 512) || !rows.every(value => row(value) && id(value.id))) return null
  const map = new Map(rows.map(value => [value.id, value]))
  return map.size === rows.length ? map : null
}

function poseMatches(slot, item) {
  if (!size(item.metres) || !point(item.support) || item.mount !== slot.mount || item.unit !== 'm') return false
  if (item.metres.some((n, i) => Math.abs(n - slot.metres[i]) > slot.metres[i] * (.01 + Number.EPSILON)))
    return false
  const close = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) <= .002 + Number.EPSILON
  if (!close(slot.support, item.support)) return false
  const sockets = keyed(item.sockets)
  return sockets?.size === slot.sockets.length && slot.sockets.every(socket => {
    const at = sockets.get(socket.id)?.at
    return point(at) && close(at, socket.at)
  })
}

// Keep only measured construction and motion in the comparison. Geometry
// order, file names, translations, palette, label and source origin carry
// no weight. A sliding catch and a pivot are distinct even at the same size.
function construction(parts) {
  if (!list(parts, 256)) return null
  const signature = [], motion = []
  for (const p of parts) {
    if (!row(p) || !['plate', 'shell', 'bar', 'tube', 'frame', 'web', 'pin'].includes(p.shape) ||
        !size(p.metres) || !['fixed', 'hinge', 'slide', 'free'].includes(p.joint)) return null
    const moving = p.joint === 'hinge' || p.joint === 'slide'
    if (moving && (!['x', 'y', 'z'].includes(p.axis) || !Number.isFinite(p.travel) || p.travel <= 0)) return null
    if (p.joint !== 'fixed')
      motion.push(JSON.stringify(moving ? [p.joint, p.axis, p.travel] : [p.joint]))
    signature.push(JSON.stringify([p.shape, p.joint, moving ? p.axis : null,
      moving ? p.travel : 0, p.metres.map(n => Math.round(n * 1000))]))
  }
  return { signature: signature.sort(), motion: motion.sort() }
}

function approved(source, reviews, build) {
  if (!row(source) || !id(source.rights) || !id(source.path) || !validDigest(source.sha256)) return false
  const grant = reviews.get(source.rights)
  return !!grant && grant.status === 'approved' && grant.path === source.path &&
    grant.sha256 === source.sha256 && nonblank(grant.owner) && nonblank(grant.reviewer) &&
    nonblank(grant.evidence) && names(grant.uses) && grant.uses.includes(build)
}

function compatible(slot, source, role) {
  return names(source.roles) && source.roles.includes(role) && poseMatches(slot, source) &&
    names(source.actions) && same(slot.actions, source.actions) &&
    names(source.materials) && same(slot.materials.slice().sort(), source.materials.slice().sort()) &&
    source.label === slot.label && source.cue === slot.cue &&
    count(source.triangles) && count(source.bytes)
}

function validSlot(slot, labels) {
  return id(slot.mount) && typeof slot.required === 'boolean' && size(slot.metres) &&
    point(slot.support) && keyed(slot.sockets) && slot.sockets.every(p => point(p.at)) &&
    names(slot.materials) && names(slot.actions) && [slot.label, slot.cue].every(key =>
      id(key) && Object.hasOwn(labels, key) && nonblank(labels[key]))
}

function inspectSource(slot, id, request, context, sources, reviews, available) {
  const source = sources.get(id)
  if (!source || !available.has(id)) return { reason: 'missing_source' }
  if (!approved(source, reviews, context.build)) return { reason: 'unapproved_source' }
  if (!compatible(slot, source, request.role)) return { reason: 'incompatible_source' }
  const form = construction(source.parts)
  if (!form) return { reason: 'invalid_construction' }
  const low = sources.get(source.equivalent)
  if (!low || low.id === source.id || low.sha256 === source.sha256 || !available.has(low.id)) return { reason: 'missing_equivalent' }
  if (!approved(low, reviews, context.build)) return { reason: 'unapproved_source' }
  // A cheaper shell may lose trim but it must still move. Matching labels
  // alone cannot preserve a hinge, detachable insert or operating catch.
  const reduced = construction(low.parts)
  if (!reduced || !same(form.motion, reduced.motion) || !compatible(slot, low, request.role) ||
      low.triangles >= source.triangles || low.bytes > source.bytes)
    return { reason: 'incompatible_equivalent' }
  const reference = item => ({ id: item.id, path: item.path, sha256: item.sha256, rights: item.rights,
    triangles: item.triangles, bytes: item.bytes })
  return { form: form.signature, high: reference(source), low: reference(low) }
}

function bind(part, slot, request, context, sources, reviews, available) {
  const path = 'slots.' + slot.id
  if (!part || !id(part.source)) return { reason: 'missing_slot', field: path }
  const alternate = Object.hasOwn(part, 'alternate')
  if (alternate && (slot.required || !id(part.alternate) || part.alternate === part.source ||
      !sources.has(part.alternate))) return { reason: 'invalid_substitution', field: path + '.alternate' }
  let selected = inspectSource(slot, part.source, request, context, sources, reviews, available)
  let repair = null
  if (alternate) {
    const fallback = inspectSource(slot, part.alternate, request, context, sources, reviews, available)
    if (fallback.reason) return { reason: fallback.reason, field: path + '.alternate' }
    if (selected.reason) {
      repair = { from: part.source, reason: selected.reason }
      selected = fallback
    }
  }
  if (selected.reason) {
    const missing = slot.required && selected.reason === 'missing_source'
    return { reason: missing ? 'missing_required_role' : selected.reason,
      field: path + '.source' }
  }
  return { ...selected, repair, slot: slot.id, label: slot.label, cue: slot.cue }
}

/**
 * A-CONTENT.01. Inspect JSON data before installation. A successful reply
 * describes one repeatable assembly. It never installs a source or edits a
 * save. The source owner supplies independent measurements, SHA-256 values
 * and the exact rights records after decoding the original bytes.
 */
export function resolveFamily(state, request, context) {
  const fail = (reason, field) => ({ ok: false, next: state, events: [], reason, receipt: { field } })
  if (!row(context) || !row(context.pair) || context.pair.generator !== GENERATOR_ID ||
      !id(context.pair.atlas) || context.pair.atlas !== context.pair.pin || !id(context.pair.game))
    return fail('version_conflict', 'context.pair')
  try {
    admitSeed(context.seed)
  } catch {
    return fail('invalid_seed', 'context.seed')
  }
  const planKey = JSON.stringify([GENERATOR_ID, context.seed, 'world', 1])
  if (!row(state) || state.planKey !== planKey) return fail('wrong_world', 'state.planKey')
  if (!Number.isSafeInteger(state.revision) || state.revision < 0)
    return fail('invalid_revision', 'state.revision')
  if (!row(request) || request.planKey !== planKey) return fail('wrong_world', 'request.planKey')
  const f = context.family
  if (!row(f) || f.schema !== 1 || !id(f.id) || !count(f.version) || f.id !== request.family ||
      f.version !== request.version) return fail('version_conflict', 'family')
  if (!names(f.roles) || !f.roles.includes(request.role)) return fail('unsupported_role', 'request.role')
  if (!['development', 'release'].includes(context.build)) return fail('invalid_build', 'context.build')
  const reviews = keyed(context.reviews)
  if (!reviews || !approved(f, reviews, context.build)) return fail('unapproved_source', 'family.rights')
  const sources = keyed(context.sources)
  if (!sources || !Array.isArray(context.available) || context.available.length > sources.size ||
      (context.available.length && !list(context.available, 512)) ||
      !context.available.every(key => sources.has(key)) || new Set(context.available).size !== context.available.length)
    return fail('invalid_catalogue', 'context.sources')
  const available = new Set(context.available)
  if (!id(f.procedure) || !count(f.revision)) return fail('invalid_procedure', 'family.procedure')
  if (!row(f.budget) || !count(f.budget.triangles) || !count(f.budget.low) ||
      f.budget.low >= f.budget.triangles || !count(f.budget.bytes)) return fail('invalid_budget', 'family.budget')
  if (!Array.isArray(f.requires) || (f.requires.length && !names(f.requires)) ||
      !Array.isArray(context.facts) || !f.requires.every(key => context.facts.includes(key)))
    return fail('missing_fact', 'family.requires')
  const parts = keyed(f.slots)
  if (!parts || parts.size > 64 || !row(context.labels) || !f.slots.some(s => s.required) ||
      !f.slots.every(s => validSlot(s, context.labels))) return fail('invalid_slot', 'family.slots')
  const choices = keyed(f.variants)
  if (!choices || choices.size < 2 || choices.size > 64) return fail('insufficient_variation', 'family.variants')
  const slots = f.slots.slice().sort(sortById)
  const signatures = new Set()
  const resolved = new Map()
  for (const variant of f.variants.slice().sort(sortById)) {
    const uses = keyed(variant.parts)
    if (!uses || uses.size !== slots.length) return fail('missing_slot', 'variants.' + variant.id)
    const selected = []
    const signature = []
    let near = 0, low = 0, bytes = 0
    for (const slot of slots) {
      const part = bind(uses.get(slot.id), slot, request, context, sources, reviews, available)
      if (part.reason) return fail(part.reason, 'variants.' + variant.id + '.' + part.field)
      const { form, ...record } = part
      signature.push(form)
      selected.push(record)
      near += part.high.triangles
      low += part.low.triangles
      bytes += part.high.bytes + part.low.bytes
    }
    if (near > f.budget.triangles || low > f.budget.low || bytes > f.budget.bytes)
      return fail('over_budget', 'variants.' + variant.id)
    const structural = JSON.stringify(signature)
    if (signatures.has(structural)) return fail('cosmetic_only', 'variants.' + variant.id)
    signatures.add(structural)
    resolved.set(variant.id, { id: variant.id, parts: selected, triangles: near, low, bytes })
  }
  const decision = JSON.stringify(['composition', f.id, f.version, request.role])
  const [choice] = rankCandidates(context.seed, 'A', decision, [...resolved.keys()])
  const receipt = { planKey, revision: state.revision, role: request.role, family: f.id, version: f.version,
    procedure: f.procedure, procedureRevision: f.revision, rights: f.rights, path: f.path, sha256: f.sha256,
    states: signatures.size, build: context.build, assembly: resolved.get(choice) }
  return { ok: true, next: state, events: [], reason: null, receipt }
}
