import {GENERATOR_ID} from '../../../Elsewhere/src/revision.js';
import {sectorIndex} from '../../../Elsewhere/src/world-contract.js';
import {resolveRole} from '../../../Elsewhere/src/world-depth/id/contract.js';
import {resolveRole as lookup} from '../../../Elsewhere/src/world-depth/resolve.js';

/**
 * Pure, host-published sector lifetime transition. One accepted state per
 * (planKey, sector). The host supplies its accepted revision and retains the
 * journal with the save. An absent stream means this sector has never loaded.
 *
 * All six input fields are required and non-null.
 * sector: [east, south], signed 32-bit sector indices, not metre positions.
 * bounds: Box [west, north, east, south], finite ground metres, ordered.
 * lod: unsigned 8-bit detail rank. Zero is nearest. All ranks are numeric.
 * consumers: complete array of distinct, nonempty opaque live observer IDs.
 * epoch: unsigned 32-bit generation, increasing on replacement or re-entry.
 * bytes: unsigned 32-bit resident byte estimate for the requested bundle.
 *
 * Context carries pair, exact seed, nonempty command id and payer, target
 * sector, u32 expectedRevision and phase. Optional interactions and approaches
 * are complete ID lists, default empty. Any of the three lists pins near
 * detail. Optional skippedInteractive and mainThreadStalls are measured u32
 * deltas for this command, not elapsed-time eligibility tests.
 *
 * request reserves a generation. ready supplies a fresh handle naming one
 * view/collision bundle plus boolean frame and ground observations. retain
 * changes observers, present updates those observations, lost invalidates
 * the view, and release closes a generation with no remaining observers.
 * inspect is a read of the accepted sector at its current revision. It
 * neither allocates a bundle nor records a command. No handle is supplied.
 * A ready bundle may arrive synchronously without a preceding request.
 * A handle is unique for its lifetime in this sector. Events identify the
 * sector and generation. Publish the save and effect keys together. Only the
 * consumer owns GPU operations. A stale reply never transfers ownership.
 * Its discard list identifies refused, caller-owned bundles for cleanup.
 *
 * Optional binding is the accepted atlas resolveRole receipt, with [x,y,z]
 * in metres, positive y up. The streamed entity uses the version 1 exchange
 * identity [planKey, 'entity', canonicalRole, slot]. Logical progress uses
 * the requested role instead. Supply the host's current plan whenever a
 * binding is presented or a bound sector acquires a new bundle. Re-resolve
 * through the atlas, including source, level and logical alias slot. The
 * canonical slot owns the entity. The requested slot owns progress. Do
 * not persist the manifest. Sector geometry alone needs no role or plan.
 */
const own = (value, key) => Object.hasOwn(value, key);
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const id = value => typeof value === 'string' && value.length > 0;
const integer = (value, min, max) => Number.isInteger(value) && value >= min && value <= max;
const u32 = value => integer(value, 0, 4294967295);
const i32 = value => integer(value, -2147483648, 2147483647);
const tuple = (value, size, valid) => {
  if (!Array.isArray(value) || value.length !== size) return false;
  for (let i = 0; i < size; i++) if (!own(value, i) || !valid(value[i])) return false;
  return true;
};
const sector = value => tuple(value, 2, i32);
const box = value => tuple(value, 4, Number.isFinite) && value[0] <= value[2] && value[1] <= value[3];
const same = (a, b) => a.length === b.length && a.every((n, i) => n === b[i]);
const unique = values => Array.isArray(values) && values.every(id) &&
  values.length === Object.keys(values).length && values.every((v, i) => values.indexOf(v) === i);
const fields = ['sector', 'bounds', 'lod', 'consumers', 'epoch', 'bytes'];
const phases = ['inspect', 'request', 'ready', 'retain', 'present', 'lost', 'release'];
const controls = ['pair', 'seed', 'id', 'payer', 'target', 'expectedRevision', 'phase',
  'interactions', 'approaches', 'skippedInteractive', 'mainThreadStalls', 'binding', 'plan', 'handle', 'frame', 'ground'];
const bindingFields = ['planKey', 'schema', 'role', 'canonicalRole', 'entity', 'siteId', 'at',
  'level', 'slot', 'progressKey', 'source'];

function checkList(values, path, fail) {
  if (!Array.isArray(values)) return fail('invalid_consumers', path);
  for (let i = 0; i < values.length; i++) {
    const field = path + '[' + i + ']';
    if (!own(values, i) || !id(values[i])) return fail('invalid_id', field);
    if (values.indexOf(values[i]) !== i) return fail('duplicate_consumer', field);
  }
  return null;
}

function checkInput(input, fail) {
  if (!record(input)) return fail('invalid_input', 'input');
  for (const key of Object.keys(input)) {
    if (!fields.includes(key)) return fail('unknown_field', 'input.' + key);
  }
  for (const key of fields) {
    if (!own(input, key)) return fail('missing_field', 'input.' + key);
  }
  for (const [name, size, valid] of [['sector', 2, i32], ['bounds', 4, Number.isFinite]]) {
    const values = input[name];
    const field = 'input.' + name;
    if (!Array.isArray(values) || values.length !== size) return fail('invalid_' + name, field);
    for (let i = 0; i < size; i++) {
      if (!own(values, i) || !valid(values[i])) return fail('invalid_' + name, field + '[' + i + ']');
    }
  }
  if (!box(input.bounds)) return fail('invalid_bounds', 'input.bounds');
  if (!integer(input.lod, 0, 255)) return fail('invalid_lod', 'input.lod');
  const error = checkList(input.consumers, 'input.consumers', fail);
  if (error) return error;
  if (!u32(input.epoch)) return fail('invalid_epoch', 'input.epoch');
  if (!u32(input.bytes)) return fail('invalid_bytes', 'input.bytes');
  return null;
}

function checkBinding(value, key, path, fail) {
  if (!record(value)) return fail('invalid_binding', path);
  for (const name of Object.keys(value)) {
    if (!bindingFields.includes(name)) return fail('unknown_field', path + '.' + name);
  }
  for (const name of bindingFields) {
    if (name !== 'source' && !own(value, name)) return fail('missing_field', path + '.' + name);
  }
  if (value.planKey !== key) return fail('version_conflict', path + '.planKey');
  if (value.schema !== 1) return fail('version_conflict', path + '.schema');
  for (const name of ['role', 'canonicalRole', 'entity', 'siteId', 'source']) {
    if (own(value, name) && !id(value[name])) return fail('invalid_id', path + '.' + name);
  }
  if (!integer(value.level, -32768, 32767)) return fail('invalid_level', path + '.level');
  if (!integer(value.slot, 0, 65535)) return fail('invalid_slot', path + '.slot');
  if (!tuple(value.at, 3, Number.isFinite)) return fail('invalid_position', path + '.at');
  let parts;
  try { parts = JSON.parse(value.entity); } catch { return fail('binding_conflict', path + '.entity'); }
  if (!Array.isArray(parts) || !integer(parts[3], 0, 65535) ||
      (value.role === value.canonicalRole && parts[3] !== value.slot))
    return fail('binding_conflict', path + '.entity');
  const entity = JSON.stringify([key, 'entity', value.canonicalRole, parts[3]]);
  if (value.entity !== entity) return fail('binding_conflict', path + '.entity');
  if (value.progressKey !== JSON.stringify([key, 'progress', value.role, value.slot]))
    return fail('binding_conflict', path + '.progressKey');
  return null;
}

function bindingCopy(value) {
  if (!value) return null;
  const copy = {};
  for (const name of bindingFields) {
    if (own(value, name)) copy[name] = name === 'at' ? value.at.slice() : value[name];
  }
  return copy;
}

function placement(binding, sector, bounds, path, fail) {
  const [x, , z] = binding.at;
  if (sectorIndex(x) !== sector[0] || sectorIndex(z) !== sector[1])
    return fail('target_conflict', path + '.at');
  if (x < bounds[0] || x > bounds[2] || z < bounds[1] || z > bounds[3])
    return fail('outside_bounds', path + '.at');
  return null;
}

function verifyPlacement(state, binding, context, path, fail) {
  const {pair, plan} = context;
  if (!own(context, 'plan')) return fail('missing_field', 'context.plan');
  const {planKey, schema, role, entity, level, slot} = binding;
  const request = {planKey, schema, role, entity, level, slot};
  if (own(binding, 'source')) request.source = binding.source;
  const result = resolveRole(state, request, {pair, plan, lookup});
  if (!result.ok) {
    const field = result.receipt.field.replace(/^input\./, path + '.');
    return fail(result.reason, field);
  }
  const physical = Object.values(plan.bindings).find(row => row.role === result.receipt.canonicalRole);
  if (entity !== JSON.stringify([planKey, 'entity', physical.role, physical.slot]))
    return fail('binding_conflict', path + '.entity');
  for (const name of bindingFields) {
    if (name === 'at' ? !same(binding.at, result.receipt.at) : binding[name] !== result.receipt[name])
      return fail('binding_conflict', path + '.' + name);
  }
  return null;
}

function checkContext(context, input, state, fail) {
  if (!record(context)) return fail('invalid_context', 'context');
  for (const name of Object.keys(context)) {
    if (!controls.includes(name)) return fail('unknown_field', 'context.' + name);
  }
  for (const name of ['pair', 'seed', 'id', 'payer', 'target', 'expectedRevision', 'phase']) {
    if (!own(context, name)) return fail('missing_field', 'context.' + name);
  }
  const { pair, seed, phase } = context;
  if (!record(pair) || !id(pair.game) || !id(pair.atlas) || !id(pair.generator) || pair.pin !== pair.atlas)
    return fail('version_conflict', 'context.pair');
  if (pair.generator !== GENERATOR_ID) return fail('version_conflict', 'context.pair.generator');
  if (!id(seed) || seed.length > 80 || seed.trim() !== seed || /[\r\n]/.test(seed))
    return fail('invalid_seed', 'context.seed');
  const key = JSON.stringify([pair.generator, seed, 'world', 1]);
  if (!record(state) || state.planKey !== key) return fail('version_conflict', 'state.planKey');
  if (!u32(state.revision)) return fail('invalid_revision', 'state.revision');
  for (const name of ['id', 'payer']) {
    if (!id(context[name])) return fail('invalid_id', 'context.' + name);
  }
  if (!sector(context.target) || !same(context.target, input.sector)) return fail('target_conflict', 'context.target');
  if (!u32(context.expectedRevision)) return fail('invalid_revision', 'context.expectedRevision');
  if (!phases.includes(phase)) return fail('invalid_phase', 'context.phase');
  for (const name of ['interactions', 'approaches']) {
    if (own(context, name)) {
      const error = checkList(context[name], 'context.' + name, fail);
      if (error) return error;
    }
  }
  for (const name of ['skippedInteractive', 'mainThreadStalls']) {
    if (own(context, name) && !u32(context[name])) return fail('invalid_counter', 'context.' + name);
  }
  if (phase === 'ready') {
    if (!own(context, 'handle') || !id(context.handle)) return fail('invalid_id', 'context.handle');
  } else if (own(context, 'handle')) return fail('unexpected_field', 'context.handle');
  for (const name of ['frame', 'ground']) {
    if (phase === 'ready' || phase === 'present') {
      if (!own(context, name) || typeof context[name] !== 'boolean') return fail('invalid_flag', 'context.' + name);
    } else if (own(context, name)) return fail('unexpected_field', 'context.' + name);
  }
  return null;
}

function validBundle(bundle) {
  return record(bundle) && id(bundle.handle) && bundle.collision === bundle.handle &&
    typeof bundle.view === 'boolean' && u32(bundle.epoch) && u32(bundle.bytes) &&
    integer(bundle.lod, 0, 255) && box(bundle.bounds) && bundle.teardown === 'dispose';
}

// Reconstruct ownership from accepted commands. A pending generation may
// describe different geometry while the previous ready bundle still owns
// collision. A loss invalidates only its view. A release ends ownership.
function checkOwnership(s, fail) {
  const invalid = () => fail('invalid_state', 'state.stream.journal');
  let ready = null;
  let view = false;
  let selection = null;
  let released = false;
  let generation = null;
  let status = null;
  let frame = false;
  let ground = false;
  const handles = [];
  for (const entry of s.journal) {
    let row;
    try { row = JSON.parse(entry.payload); } catch { return invalid(); }
    if (!Array.isArray(row) || row.length !== 18) return invalid();
    const [, target, revision, phase, owner, bounds, lod, , epoch, bytes] = row;
    const handle = row[14];
    const receipt = entry.receipt;
    if (!sector(target) || !sector(owner) || !same(target, s.sector) || !same(owner, s.sector) ||
        !u32(revision) || revision + 1 !== receipt.revision || !u32(epoch) || receipt.epoch !== epoch ||
        !box(bounds) || !integer(lod, 0, 255) || !u32(bytes) || !phases.includes(phase) ||
        phase === 'inspect' || entry.handle !== handle) return invalid();
    if (released) selection = null;
    if (row[17] !== null) selection = row[17];
    const advances = generation === null || epoch > generation[8];
    if (generation && (epoch < generation[8] || (released && !advances))) return invalid();
    if (advances) {
      if (phase !== 'request' && phase !== 'ready') return invalid();
      generation = row;
    } else if (!same(bounds, generation[5]) || lod !== generation[6] || bytes !== generation[9]) {
      return invalid();
    }
    if (phase === 'ready') {
      if (!id(handle) || handles.includes(handle) || (!advances && status !== 'pending')) return invalid();
      handles.push(handle);
      ready = row;
      view = true;
      status = 'resident';
    } else {
      if (handle !== null) return invalid();
      if (phase === 'request') {
        if (!advances) return invalid();
        status = 'pending';
        if (!view) {
          frame = false;
          ground = false;
        }
      } else if (phase === 'release') {
        ready = null;
        view = false;
        frame = false;
        ground = false;
        status = 'released';
      } else if (phase === 'lost') {
        if (!ready || !view) return invalid();
        view = false;
        frame = false;
        ground = false;
        status = 'lost';
      } else if (phase === 'present' && (!view || status !== 'resident')) return invalid();
    }
    if (phase === 'ready' || phase === 'present') {
      if (typeof row[15] !== 'boolean' || typeof row[16] !== 'boolean') return invalid();
      frame = row[15];
      ground = row[16];
    } else if (row[15] !== null || row[16] !== null) return invalid();
    released = phase === 'release';
    if (receipt.status !== status || receipt.resources !== (ready ? 1 : 0) ||
        receipt.cacheBytes !== (ready ? ready[9] : 0) || receipt.control !== (view && frame && ground))
      return invalid();
  }
  if ((ready === null) !== (s.active === null)) return fail('invalid_state', 'state.stream.active');
  if (ready) {
    const active = s.active;
    if (active.handle !== ready[14]) return fail('invalid_state', 'state.stream.active.handle');
    if (active.epoch !== ready[8]) return fail('invalid_state', 'state.stream.active.epoch');
    if (!same(active.bounds, ready[5])) return fail('invalid_state', 'state.stream.active.bounds');
    if (active.lod !== ready[6]) return fail('invalid_state', 'state.stream.active.lod');
    if (active.bytes !== ready[9]) return fail('invalid_state', 'state.stream.active.bytes');
    if (active.view !== view) return fail('invalid_state', 'state.stream.active.view');
  }
  if (s.status !== status) return fail('invalid_state', 'state.stream.status');
  if (s.epoch !== generation[8] || s.bytes !== generation[9] || s.lod !== generation[6] ||
      !same(s.bounds, generation[5])) return fail('invalid_state', 'state.stream');
  if (s.frame !== frame || s.ground !== ground) return fail('invalid_state', 'state.stream.control');
  // The last explicit selection in the visit survives retain and release.
  if ((s.binding === null) !== (selection === null))
    return fail('binding_conflict', 'state.stream.binding');
  if (selection !== null) {
    const error = checkBinding(selection, s.binding.planKey, 'state.stream.journal', fail);
    if (error) return error;
    for (const name of bindingFields) {
      if (name === 'at' ? !same(selection.at, s.binding.at) : selection[name] !== s.binding[name])
        return fail('binding_conflict', 'state.stream.binding.' + name);
    }
  }
  return null;
}

function checkSaved(state, input, fail) {
  if (!own(state, 'stream')) return null;
  const s = state.stream;
  if (!record(s) || !sector(s.sector) || !same(s.sector, input.sector))
    return fail('target_conflict', 'state.stream.sector');
  if (!u32(s.epoch) || !box(s.bounds) || !u32(s.bytes) || !integer(s.lod, 0, 255))
    return fail('invalid_state', 'state.stream');
  if (!['pending', 'resident', 'lost', 'released'].includes(s.status))
    return fail('invalid_state', 'state.stream.status');
  for (const name of ['consumers', 'interactions', 'approaches']) {
    if (!unique(s[name])) return fail('invalid_state', 'state.stream.' + name);
  }
  const near = s.consumers.length + s.interactions.length + s.approaches.length > 0;
  if (s.near !== near || (s.status === 'released') !== !near)
    return fail('invalid_state', 'state.stream.near');
  if (s.active !== null && (!validBundle(s.active) || s.active.epoch > s.epoch))
    return fail('invalid_state', 'state.stream.active');
  if ((s.status === 'released' && s.active !== null) ||
      (s.status === 'resident' && (!s.active?.view || s.active.epoch !== s.epoch)) ||
      (s.status === 'lost' && (!s.active || s.active.view)) ||
      (s.status === 'pending' && s.active && s.active.epoch >= s.epoch))
    return fail('invalid_state', 'state.stream.status');
  if (s.resources !== (s.active ? 1 : 0) || s.cacheBytes !== (s.active?.bytes ?? 0))
    return fail('invalid_state', 'state.stream.resources');
  if (typeof s.frame !== 'boolean' || typeof s.ground !== 'boolean' ||
      s.control !== Boolean(s.active?.view && s.frame && s.ground))
    return fail('invalid_state', 'state.stream.control');
  if (!record(s.visit) || !u32(s.visit.number) || !u32(s.visit.skippedInteractive) ||
      !u32(s.visit.mainThreadStalls) || s.visit.retainedObjects !== s.resources ||
      s.visit.cacheBytes !== s.cacheBytes) return fail('invalid_state', 'state.stream.visit');
  if (s.binding !== null) {
    const error = checkBinding(s.binding, state.planKey, 'state.stream.binding', fail) ||
      placement(s.binding, s.sector, s.bounds, 'state.stream.binding', fail);
    if (error) return error;
  }
  if (!Array.isArray(s.journal) || !s.journal.length) return fail('invalid_state', 'state.stream.journal');
  let previous = -1;
  for (const entry of s.journal) {
    if (!record(entry) || !id(entry.payload) || !record(entry.receipt) || !id(entry.receipt.id) ||
        !u32(entry.receipt.revision) || entry.receipt.revision <= previous || entry.receipt.revision > state.revision ||
        (entry.handle !== null && !id(entry.handle))) return fail('invalid_state', 'state.stream.journal');
    previous = entry.receipt.revision;
  }
  return checkOwnership(s, fail);
}

// Fixed field order keeps command equality independent of object insertion order.
// The world and sector are bound by the enclosing accepted snapshot.
function payload(input, context) {
  return JSON.stringify([context.payer, context.target, context.expectedRevision, context.phase,
    input.sector, input.bounds, input.lod, input.consumers, input.epoch, input.bytes,
    context.interactions ?? [], context.approaches ?? [], context.skippedInteractive ?? 0,
    context.mainThreadStalls ?? 0, context.handle ?? null, context.frame ?? null,
    context.ground ?? null, bindingCopy(context.binding)]);
}

export function setResidency(state, input, context) {
  // A rejected fresh GPU handle remains the sender's responsibility.
  // Set this only after validating the current sector and handle journal.
  let unowned;
  const fail = (reason, field, discard = unowned) => ({
    ok: false, next: state, events: [], reason,
    receipt: discard ? { field, discard } : { field }
  });
  const error = checkInput(input, fail) || checkContext(context, input, state, fail) || checkSaved(state, input, fail);
  if (error) return error;
  const old = state.stream;
  const journal = old?.journal ?? [];
  const {phase, handle} = context;
  const used = phase === 'ready' && journal.some(entry => entry.handle === handle);
  unowned = phase === 'ready' && !used && old?.active?.handle !== handle ? [handle] : undefined;
  if (own(context, 'binding')) {
    const invalid = checkBinding(context.binding, state.planKey, 'context.binding', fail);
    if (invalid) return invalid;
  }
  if (phase === 'inspect') {
    if (context.expectedRevision !== state.revision) return fail('revision_conflict', 'context.expectedRevision');
    if (context.binding) {
      const wrong = verifyPlacement(state, context.binding, context, 'context.binding', fail) ||
        placement(context.binding, input.sector, input.bounds, 'context.binding', fail);
      if (wrong) return wrong;
    }
    const receipt = {revision:state.revision, status:old?.status ?? 'absent',
      resources:old?.resources ?? 0, cacheBytes:old?.cacheBytes ?? 0, control:old?.control ?? false};
    return {ok:true, next:state, events:[], reason:null, receipt};
  }
  const data = payload(input, context);
  const prior = journal.find(entry => entry.receipt.id === context.id);
  if (prior) {
    if (prior.payload !== data) return fail('command_conflict', 'context.id');
    return { ok: true, next: state, events: [], reason: null, receipt: { ...prior.receipt } };
  }
  const { epoch, bytes, lod, consumers, bounds } = input;
  const interactions = context.interactions ?? [];
  const approaches = context.approaches ?? [];
  const near = consumers.length + interactions.length + approaches.length > 0;
  if (old && epoch < old.epoch) return fail('stale_epoch', 'input.epoch', unowned);
  if (old && epoch === old.epoch && old.status === 'released')
    return fail('retired_epoch', 'input.epoch', unowned);
  if (context.expectedRevision !== state.revision) return fail('revision_conflict', 'context.expectedRevision');
  if (state.revision === 4294967295) return fail('revision_overflow', 'state.revision');
  if (phase === 'release' && near) return fail('sector_in_use', consumers.length ? 'input.consumers' :
    interactions.length ? 'context.interactions' : 'context.approaches');
  if (phase !== 'release' && !near) return fail('missing_consumer', 'input.consumers');
  if (near && lod !== 0) return fail('near_required', 'input.lod');
  const entering = !old || old.status === 'released';
  const advances = !old || epoch > old.epoch;
  if (phase !== 'request' && phase !== 'ready' && (entering || advances))
    return fail('generation_conflict', 'input.epoch');
  if (phase === 'request' && !advances) return fail('generation_conflict', 'input.epoch');
  if (phase === 'ready') {
    if (used) return fail('handle_conflict', 'context.handle');
    if (!advances && old.status !== 'pending') return fail('generation_conflict', 'input.epoch', unowned);
  }
  if (!advances) {
    if (!same(bounds, old.bounds)) return fail('generation_conflict', 'input.bounds');
    if (bytes !== old.bytes) return fail('generation_conflict', 'input.bytes');
    if (lod !== old.lod) return fail('generation_conflict', 'input.lod');
  }
  if (phase === 'present' && (old.status !== 'resident' || !old.active?.view))
    return fail('view_unavailable', 'context.phase');
  if (phase === 'lost' && !old.active?.view) return fail('view_unavailable', 'context.phase');
  const binding = bindingCopy(context.binding ?? (entering ? null : old.binding));
  if (!entering && !old.binding && binding && phase !== 'request' && phase !== 'ready')
    return fail('binding_conflict', 'context.binding');
  if (!entering && old.binding && JSON.stringify(binding) !== JSON.stringify(bindingCopy(old.binding)))
    return fail('binding_conflict', 'context.binding');
  if (binding) {
    const path = context.binding ? 'context.binding' : 'state.stream.binding';
    const wrong = placement(binding, input.sector, bounds, path, fail) ||
      ((context.binding || phase === 'ready' || own(context, 'plan')) &&
        verifyPlacement(state, binding, context, path, fail));
    if (wrong) return wrong;
  }

  const revision = state.revision + 1;
  const events = [];
  const emit = (type, bundle) => {
    events.push({ type, sector: input.sector.slice(), epoch: bundle.epoch, handle: bundle.handle,
      key: JSON.stringify([state.planKey, input.sector, context.id, type, bundle.handle]) });
  };
  let active = old?.active ?? null;
  let status = old?.status ?? 'pending';
  let frame = old?.frame ?? false;
  let ground = old?.ground ?? false;
  if (phase === 'request') {
    status = 'pending';
    if (!active?.view) {
      frame = false;
      ground = false;
    }
  } else if (phase === 'ready') {
    const replacement = { handle, collision: handle, view: true, bounds: bounds.slice(),
      bytes, epoch, lod, teardown: 'dispose' };
    emit('bind', replacement);
    if (active) emit('dispose', active);
    active = replacement;
    status = 'resident';
    frame = context.frame;
    ground = context.ground;
  } else if (phase === 'present') {
    frame = context.frame;
    ground = context.ground;
  } else if (phase === 'lost') {
    emit('invalidateView', active);
    active = { ...active, view: false };
    status = 'lost';
    frame = false;
    ground = false;
  } else if (phase === 'release') {
    if (active) emit('dispose', active);
    active = null;
    status = 'released';
    frame = false;
    ground = false;
  }
  const resources = active ? 1 : 0;
  const cacheBytes = active?.bytes ?? 0;
  const previous = entering ? null : old.visit;
  const visit = {
    number: (old?.visit.number ?? 0) + (entering ? 1 : 0),
    skippedInteractive: (previous?.skippedInteractive ?? 0) + (context.skippedInteractive ?? 0),
    mainThreadStalls: (previous?.mainThreadStalls ?? 0) + (context.mainThreadStalls ?? 0),
    retainedObjects: resources, cacheBytes
  };
  for (const name of ['number', 'skippedInteractive', 'mainThreadStalls']) {
    if (!u32(visit[name])) return fail('counter_overflow', 'state.stream.visit.' + name);
  }
  const control = Boolean(active?.view && frame && ground);
  const receipt = { id: context.id, revision, epoch, status, resources, cacheBytes, control };
  const stream = {
    sector: input.sector.slice(), bounds: bounds.slice(), lod, consumers: consumers.slice(), epoch, bytes,
    interactions: interactions.slice(), approaches: approaches.slice(), near, binding,
    status, active, resources, cacheBytes, frame, ground, control, visit,
    journal: [...journal, { payload: data, handle: handle ?? null, receipt: { ...receipt } }]
  };
  const next = { ...state, revision, lastReceipt: { ...receipt }, stream };
  return { ok: true, next, events, reason: null, receipt };
}
