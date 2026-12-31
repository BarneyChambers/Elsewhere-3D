// The host owns the accepted exchange and persistence. This adapter returns
// a replacement snapshot. It never issues a second command or grants travel.
import { presentCompileRegions } from './present.js';

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const own = (value, key) => Object.hasOwn(value, key);
const exact = (value, keys) => record(value) && Object.keys(value).length === keys.length &&
  keys.every(key => own(value, key));
const text = (value, limit) => typeof value === 'string' && value.length > 0 &&
  value.length <= limit && value.trim() === value && !/[\r\n]/u.test(value);
const revision = value => Number.isSafeInteger(value) && value >= 0;
const operations = ['reload', 'unload', 'reconnect'];
const phases = ['resolved', 'published', 'acknowledged'];
const recordKeys = ['actor', 'revision', 'request', 'envelope'];

// Member order may change during a save. Ranked arrays must remain exact.
function equalData(a, b) {
  if (a === b) return true;
  if (Array.isArray(a)) {
    if (!Array.isArray(b) || a.length !== b.length) return false;
    for (let i = 0; i < a.length; i++) {
      if (!own(a, i) || !own(b, i) || !equalData(a[i], b[i])) return false;
    }
    return true;
  }
  if (!record(a) || !record(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length &&
    keys.every(key => own(b, key) && equalData(a[key], b[key]));
}

function copy(value) {
  if (Array.isArray(value)) return value.map(copy);
  if (!record(value)) return value;
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, copy(item)]));
}

function checkHost(state, context) {
  if (!record(state)) return ['invalid_state', 'state'];
  if (!record(context)) return ['invalid_context', 'context'];
  if (!text(context.seed, 80)) return ['invalid_seed', 'context.seed'];
  const { pair } = context;
  if (!record(pair)) return ['invalid_pair', 'context.pair'];
  for (const key of ['game', 'atlas', 'pin', 'generator']) {
    if (!text(pair[key], 128)) return ['invalid_pair', 'context.pair.' + key];
  }
  if (pair.pin !== pair.atlas) return ['version_conflict', 'context.pair.pin'];
  const key = JSON.stringify([pair.generator, context.seed, 'world', 1]);
  if (state.planKey !== key) return ['version_conflict', 'state.planKey'];
  if (own(state, 'revision') && !revision(state.revision)) return ['invalid_revision', 'state.revision'];
  if (!text(context.actor, 96)) return ['invalid_actor', 'context.actor'];
  if (!own(context, 'acknowledged')) return ['missing_field', 'context.acknowledged'];
  if (context.acknowledged !== null && !exact(context.acknowledged, recordKeys)) {
    return ['invalid_receipt', 'context.acknowledged'];
  }
  if (own(state, 'regionSync')) {
    const saved = state.regionSync;
    if (!exact(saved, ['phase', 'record']) || !phases.includes(saved.phase)) {
      return ['invalid_receipt', 'state.regionSync'];
    }
    if (!exact(saved.record, recordKeys)) return ['invalid_receipt', 'state.regionSync.record'];
  }
  return null;
}

// Check the raw coordinates even if the reply was lost. The paired atlas
// remains responsible for the complete ring and terrain validation.
function checkCoordinates(request) {
  const rings = request?.borders;
  if (!Array.isArray(rings) || !rings.length || rings.length > 8) return ['invalid_ring', 'input.borders'];
  for (let i = 0; i < rings.length; i++) {
    const ring = rings[i], field = 'input.borders[' + i + ']';
    if (!Array.isArray(ring) || ring.length < 4 || ring.length > 129) return ['invalid_ring', field];
    for (let j = 0; j < ring.length; j++) {
      const point = ring[j], path = field + '[' + j + ']';
      if (!Array.isArray(point) || point.length !== 2) return ['invalid_point', path];
      for (let k = 0; k < 2; k++) {
        if (!Number.isSafeInteger(point[k]) || Math.abs(point[k]) > 16777216) {
          return ['invalid_coordinate', path + '[' + k + ']'];
        }
      }
    }
  }
  return null;
}

function matchRecord(saved, source, path) {
  for (const key of recordKeys) {
    if (!equalData(saved[key], source[key])) return ['binding_conflict', path + '.' + key];
  }
  return null;
}

function checkRecord(state, input, context, base) {
  const recovering = own(state, 'regionSync') && exact(input, ['action']);
  if (!recovering && !exact(input, ['action', 'record'])) return ['invalid_input', 'input'];
  if (!operations.includes(input.action)) return ['unknown_action', 'input.action'];
  const source = recovering ? state.regionSync.record : input.record;
  if (!exact(source, recordKeys)) return ['invalid_record', 'input.record'];
  if (source.actor !== context.actor) return ['binding_conflict', 'input.record.actor'];
  if (!revision(source.revision)) return ['invalid_revision', 'input.record.revision'];
  if (source.revision !== (state.revision ?? 0)) return ['binding_conflict', 'input.record.revision'];
  if (!equalData(source.request, context.request)) return ['binding_conflict', 'input.record.request'];
  if (!recovering && own(state, 'regionSync')) {
    const conflict = matchRecord(state.regionSync.record, source, 'state.regionSync.record');
    if (conflict) return conflict;
  }
  if (context.acknowledged !== null) {
    const conflict = matchRecord(context.acknowledged, source, 'context.acknowledged');
    if (conflict) return conflict;
  }
  const coordinateFailure = checkCoordinates(source.request);
  if (coordinateFailure) return coordinateFailure;
  const result = source.envelope?.result;
  if (!record(result)) return ['invalid_result', 'input.record.envelope.result'];
  if (!equalData(result.next, base)) return ['binding_conflict', 'input.record.envelope.result.next'];
  return null;
}

function project(receipt) {
  const { destination, guide } = receipt;
  return {
    region: receipt.region,
    language: receipt.language,
    county: receipt.county,
    role: destination.role,
    settlement: destination.settlement,
    countyFunction: destination.countyFunction,
    progressKey: destination.progressKey,
    siteId: destination.siteId,
    cell: destination.cell,
    at: [...destination.at],
    level: destination.level,
    surface: destination.surface,
    eligible: receipt.eligible,
    travelEligible: receipt.travelEligible,
    status: receipt.status,
    functions: receipt.functions,
    anchors: receipt.anchors,
    requiredExtension: [...receipt.requiredExtension],
    width: receipt.width,
    road: receipt.entrance.road,
    metres: guide.horizontalMetres,
    back: guide.return.points.map(point => [...point])
  };
}

/**
 * The host can stage {phase:'resolved',record} under state.regionSync after
 * compilation and before delivery. The immutable record contains the atlas
 * result against the original save, excluding this transport field. The
 * operation is identified by that save, actor, revision, request and envelope.
 * The host must persist the returned snapshot as a replacement for that same
 * operation. A new operation needs a freshly staged record from the host.
 *
 * A cold consumer may send just {action} when the host staged the exchange.
 * A supplied second record must still match the saved one in full. Both
 * paths check the current host's independent request and resolution.
 * Reload and reconnect rebuild the view and advance a staged publication
 * once. Unload releases the view without losing the last receipt. A matching
 * host acknowledgement survives a later disconnected read. Older saves
 * without a staged operation retain their read-only presentation semantics.
 * No phase implies service completion, entry permission or physical access.
 */
export function syncCompileRegions(state, input, context) {
  const refuse = (reason, field) => ({ ok: false, next: state, events: [], reason, receipt: { field } });
  const hostFailure = checkHost(state, context);
  if (hostFailure) return refuse(...hostFailure);
  const base = { ...state };
  delete base.regionSync;
  const failure = checkRecord(state, input, context, base);
  if (failure) return refuse(...failure);
  const { seed, pair, role, request, resolution } = context;
  const saved = own(state, 'regionSync') ? state.regionSync : null;
  const source = saved ? saved.record : input.record;
  const presented = presentCompileRegions(base, source.envelope, { seed, pair, role, request, resolution });
  if (!presented.ok) return { ...presented, next: state };
  const unloaded = input.action === 'unload';
  const view = unloaded ? null : project(presented.receipt);
  const next = copy(state);
  const acknowledged = context.acknowledged !== null || saved?.phase === 'acknowledged';
  if (saved) {
    if (acknowledged) next.regionSync.phase = 'acknowledged';
    else if (!unloaded && saved.phase === 'resolved') next.regionSync.phase = 'published';
  }
  const pending = saved ? next.regionSync.phase === 'resolved' : !acknowledged;
  return { ok: true, next, events: [], reason: null, receipt: { acknowledged, pending, view } };
}
