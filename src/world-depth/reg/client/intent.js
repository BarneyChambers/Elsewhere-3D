import { receiveCompileRegions } from './receive.js';
import { countyFunctions as functions, districtBriefs, requiredRoles as roles }
  from '../../../../Elsewhere/src/world-depth/reg/contract.js';

// The client journal is separate from the saved atlas state. The host owns
// delivery, the authoritative request and the independently retained survey.
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const own = (value, key) => Object.hasOwn(value, key);
const text = (value, limit) => typeof value === 'string' && value.length > 0 &&
  value.length <= limit && value.trim() === value && !/[\r\n]/u.test(value);
const id = value => text(value, 96) && /^[A-Za-z0-9_.:/-]+$/u.test(value);
const revision = value => Number.isSafeInteger(value) && value >= 0;
const exact = (value, keys) => record(value) && Object.keys(value).length === keys.length &&
  keys.every(key => own(value, key));
const copy = value => JSON.parse(JSON.stringify(value));
const surfaces = ['ground', 'terrace', 'deck'];
const fields = ['county', 'functions', 'terrain', 'language', 'settlements', 'borders', 'coverage'];
const triggers = ['interaction', 'refresh', 'import'];

function equal(a, b) {
  if (a === b) return true;
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (!own(a, i) || !own(b, i) || !equal(a[i], b[i])) return false;
    }
    return true;
  }
  if (!record(a) || !record(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(k => own(b, k) && equal(a[k], b[k]));
}

// Only transport checks belong here. Terrain, settlement membership, ring
// intersections, placement and expansion remain decisions of compileRegions.
function requestFailure(request) {
  if (!exact(request, fields)) return ['invalid_request', 'context.request'];
  if (!id(request.county)) return ['invalid_id', 'context.request.county'];
  if (!text(request.language, 64)) return ['unknown_code', 'context.request.language'];
  for (const [name, codes, complete] of [['functions', functions, true], ['terrain', surfaces, false],
    ['settlements', null, false], ['coverage', roles, true]]) {
    const values = request[name], path = 'context.request.' + name;
    if (!Array.isArray(values) || values.length > 64) return ['invalid_list', path];
    for (let i = 0; i < values.length; i++) {
      const value = values[i], field = path + '[' + i + ']';
      if (codes ? !codes.includes(value) : !id(value)) return [codes ? 'unknown_code' : 'invalid_id', field];
      if (values.indexOf(value) !== i) return ['duplicate_value', field];
    }
    if (complete && values.length !== codes.length) {
      return [name === 'coverage' ? 'missing_required_role' : 'missing_function', path];
    }
    if (!values.length || (!codes && values.length > 28)) return ['invalid_count', path];
  }
  const rings = request.borders;
  if (!Array.isArray(rings) || !rings.length || rings.length > 8) return ['invalid_ring', 'context.request.borders'];
  for (let i = 0; i < rings.length; i++) {
    const ring = rings[i], path = 'context.request.borders[' + i + ']';
    if (!Array.isArray(ring) || ring.length < 4 || ring.length > 129) return ['invalid_ring', path];
    for (let j = 0; j < ring.length; j++) {
      const point = ring[j], field = path + '[' + j + ']';
      if (!Array.isArray(point) || point.length !== 2) return ['invalid_point', field];
      for (let k = 0; k < 2; k++) {
        if (!Number.isSafeInteger(point[k]) || Math.abs(point[k]) > 16777216) {
          return ['invalid_coordinate', field + '[' + k + ']'];
        }
      }
    }
    if (!equal(ring[0], ring.at(-1))) return ['open_ring', path + '[' + (ring.length - 1) + ']'];
  }
  return null;
}

function validCommand(command, planKey) {
  return exact(command, ['operation', 'id', 'payer', 'target', 'expectedRevision', 'planKey', 'role', 'payload']) &&
    command.operation === 'compileRegions' && id(command.id) && id(command.payer) &&
    command.planKey === planKey && revision(command.expectedRevision) && roles.includes(command.role) &&
    !requestFailure(command.payload) && command.target === command.payload.county;
}

function validOutcome(outcome, command) {
  if (!exact(outcome, ['ok', 'reason', 'receipt']) || !record(outcome.receipt)) return false;
  if (outcome.ok === false) {
    const field = outcome.receipt.field;
    // A fractional border cannot have been sent by this transport. Bounds
    // rejected by the owner (for instance a bad home point) are distinct.
    return text(outcome.reason, 128) && exact(outcome.receipt, ['field']) && text(field, 256) &&
      !(outcome.reason === 'invalid_coordinate' && field.startsWith('input.borders'));
  }
  const r = outcome.receipt;
  const d = r.destination;
  // A bare retry may have no live envelope. Accept only the receiver's
  // reservation fields, never an injected permission or a different brief.
  const brief = districtBriefs[command.role];
  return outcome.ok === true && outcome.reason === null &&
    exact(r, ['schema','planKey','county','region','language','destination','eligible',
      'requiredExtension','returnCell','route','width','anchors','functions']) &&
    r.schema === 1 && r.planKey === command.planKey && text(r.region, 128) &&
    exact(d, ['planKey','schema','role','canonicalRole','entity','siteId','at','level',
      'slot','progressKey','countyFunction','cell','settlement','surface']) &&
    d.schema === 1 && d.canonicalRole === command.role && d.slot === 0 && d.level === 0 &&
    Array.isArray(d.at) && d.at.length === 3 && Number.isSafeInteger(d.at[0]) &&
    Number.isFinite(d.at[1]) && Number.isSafeInteger(d.at[2]) &&
    d.siteId === command.target + '/' + d.at[0] + '/' + d.at[2] &&
    command.payload.settlements.includes(d.settlement) && d.countyFunction === brief.county &&
    command.payload.terrain.includes(d.surface) && Array.isArray(r.requiredExtension) &&
    r.requiredExtension.length <= brief.tags.length &&
    Array.from(r.requiredExtension).every((tag, i) => brief.tags.includes(tag) && r.requiredExtension.indexOf(tag) === i) &&
    r.county === command.target && r.language === command.payload.language && r.eligible === true &&
    r.destination?.role === command.role && r.destination.planKey === command.planKey &&
    r.destination.entity === JSON.stringify([command.planKey, 'entity', command.role, 0]) &&
    r.destination.progressKey === JSON.stringify([command.planKey, 'progress', command.role, 0]) &&
    r.anchors === 28 && r.functions === 5 && r.returnCell === 0 && r.width === 6 &&
    Array.isArray(r.route) && r.route.length > 1 && r.route.length <= 29 &&
    r.route[0] === d.cell && r.route.at(-1) === 0 &&
    Array.from(r.route).every((v, i) => revision(v) && v < 29 && r.route.indexOf(v) === i);
}

function journalFailure(state) {
  if (!Array.isArray(state.history)) return 'state.history';
  const seen = [];
  for (let i = 0; i < state.history.length; i++) {
    const entry = state.history[i];
    if (!exact(entry, ['command', 'outcome']) || !validCommand(entry.command, state.saved.planKey) ||
        seen.includes(entry.command.id) || !validOutcome(entry.outcome, entry.command)) return 'state.history[' + i + ']';
    seen.push(entry.command.id);
  }
  if (state.pending !== null && (!validCommand(state.pending, state.saved.planKey) ||
      seen.includes(state.pending.id))) return 'state.pending';
  return null;
}

/**
 * intentCompileRegions(state, input, context)
 * state = {saved, pending: null | command, history: [{command, outcome}]}
 * Trigger = {kind: interaction | refresh | import, id, expectedRevision}.
 * Acknowledgement = {kind: ack, id}. The trusted host supplies reply.command
 * and reply.envelope. Before delivery, an independent owner read retained
 * observation = {command, outcome} and, on success, context.resolution.
 * Never derive the expected decision or resolution from the incoming reply.
 * Only a new command emits a delivery event. Its payload lives in pending.
 * An acknowledged owner refusal is a completed delivery with outcome.ok false.
 * An invalid envelope leaves the pending command available for correction.
 */
export function intentCompileRegions(state, input, context) {
  const fail = (reason, field) => ({ ok: false, next: state, events: [], reason, receipt: { field } });
  if (!record(state) || !record(state.saved)) return fail('invalid_state', 'state');
  if (!record(context)) return fail('invalid_context', 'context');
  const { seed, pair, payer, role, request } = context;
  if (!text(seed, 80)) return fail('invalid_seed', 'context.seed');
  if (!record(pair)) return fail('invalid_pair', 'context.pair');
  for (const key of ['game', 'atlas', 'pin', 'generator']) {
    if (!text(pair[key], 128)) return fail('invalid_pair', 'context.pair.' + key);
  }
  if (pair.pin !== pair.atlas) return fail('version_conflict', 'context.pair.pin');
  const planKey = JSON.stringify([pair.generator, seed, 'world', 1]);
  if (state.saved.planKey !== planKey) return fail('version_conflict', 'state.saved.planKey');
  if (own(state.saved, 'revision') && !revision(state.saved.revision)) return fail('invalid_revision', 'state.saved.revision');
  const malformed = journalFailure(state);
  if (malformed) return fail('invalid_state', malformed);
  if (!record(input)) return fail('invalid_input', 'input');
  const ack = input.kind === 'ack';
  if (!ack && !triggers.includes(input.kind)) return fail('unknown_code', 'input.kind');
  if (!exact(input, ack ? ['kind', 'id'] : ['kind', 'id', 'expectedRevision'])) return fail('invalid_input', 'input');
  if (!id(input.id)) return fail('invalid_id', 'input.id');
  if (!ack && !revision(input.expectedRevision)) return fail('invalid_revision', 'input.expectedRevision');
  if (!id(payer)) return fail('invalid_id', 'context.payer');
  if (!roles.includes(role)) return fail('missing_required_role', 'context.role');
  const failure = requestFailure(request);
  if (failure) return fail(...failure);
  const previous = state.history.find(entry => entry.command.id === input.id);
  const pending = state.pending;
  const bound = previous?.command ?? (pending?.id === input.id ? pending : null);
  const expectedRevision = ack ? bound?.expectedRevision : input.expectedRevision;
  const command = { operation: 'compileRegions', id: input.id, payer, target: request.county,
    expectedRevision, planKey, role, payload: request };
  if (bound && !equal(bound, command)) return fail('binding_conflict', 'input.id');
  const success = (next, status, events = [], outcome = null) => ({ ok: true, next, events, reason: null,
    receipt: { id: input.id, status, outcome: outcome === null ? null : copy(outcome),
      ...(outcome !== null && { travelEligible: false }) } });
  if (ack) {
    if (!bound) return fail('unknown_request', 'input.id');
    if (!exact(context.reply, ['command', 'envelope'])) return fail('invalid_reply', 'context.reply');
    if (!equal(context.reply.command, bound)) return fail('binding_conflict', 'context.reply.command');
  }
  // A bare history lookup preserves the original receipt. When reopening
  // against a current owner read, require the same command and decision.
  // Neither path grants travel. A revised reservation needs a fresh ID.
  const observed = context.observation;
  if (ack || (previous && ['observation', 'resolution', 'reply'].some(key => own(context, key)))) {
    if (!exact(observed, ['command', 'outcome']) || !equal(observed.command, bound)) {
      return fail('binding_conflict', 'context.observation.command');
    }
    if (!validOutcome(observed.outcome, bound)) return fail('invalid_result', 'context.observation.outcome');
    if (!ack && !equal(observed.outcome, previous.outcome)) return fail('binding_conflict', 'state.history');
  }
  if (previous && !ack) return success(state, 'replayed', [], previous.outcome);
  if (!previous && expectedRevision !== (state.saved.revision ?? 0)) {
    return fail('revision_conflict', 'input.expectedRevision');
  }
  if (!ack) {
    if (pending && !bound) return fail('request_pending', 'input.id');
    if (bound) return success(state, 'waiting');
    return success({ ...state, pending: copy(command) }, 'requested', [{ type: 'compileRegions', id: input.id }]);
  }
  const envelope = context.reply.envelope;
  const decoded = receiveCompileRegions(state.saved, envelope, context);
  if (!decoded.ok) {
    // A malformed response must never retire the outstanding request. Only
    // the exact read-only refusal exchange can complete a refused command.
    const result = envelope?.result;
    if (!exact(envelope, ['schema', 'result']) || envelope.schema !== 1 ||
        !exact(result, ['ok', 'next', 'events', 'reason', 'receipt']) || result.ok !== false ||
        !equal(result.next, state.saved) || !equal(result.events, []) || !text(result.reason, 128) ||
        !exact(result.receipt, ['field']) || typeof result.receipt.field !== 'string' ||
        !result.receipt.field.length || decoded.reason !== result.reason || !equal(decoded.receipt, result.receipt)) {
      return fail(decoded.reason, decoded.receipt.field);
    }
  }
  const outcome = { ok: decoded.ok, reason: decoded.reason, receipt: copy(decoded.receipt) };
  if (!equal(outcome, observed.outcome)) return fail('binding_conflict', 'context.reply.envelope');
  // A late acknowledgement is a delivery, not a journal lookup. Verify
  // it against the same independently held evidence before replaying.
  if (previous) {
    if (!equal(outcome, previous.outcome)) return fail('binding_conflict', 'state.history');
    return success(state, 'replayed', [], previous.outcome);
  }
  const entry = { command: copy(bound), outcome };
  return success({ ...state, pending: null, history: [...state.history, entry] }, 'acknowledged', [], outcome);
}
