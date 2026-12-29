// The atlas owns terrain surveys and role resolution. This reader consumes
// their JSON exchange without changing the saved state or publishing events.
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const own = (value, key) => Object.hasOwn(value, key);
const integer = (value, low, high) => Number.isSafeInteger(value) && value >= low && value <= high;
const text = (value, limit) => typeof value === 'string' && value.length > 0 &&
  value.length <= limit && value.trim() === value && !/[\r\n]/u.test(value);
const identifier = value => text(value, 96) && /^[A-Za-z0-9_.:/-]+$/u.test(value);
const coordinate = value => integer(value, -16777216, 16777216);
const point = value => Array.isArray(value) && value.length === 2 && coordinate(value[0]) && coordinate(value[1]);
const samePoint = (a, b) => a[0] === b[0] && a[1] === b[1];
const fields = (value, required, optional = []) => record(value) &&
  required.every(key => own(value, key)) && Object.keys(value).every(key => required.includes(key) || optional.includes(key));
const list = (value, length) => Array.isArray(value) && value.length === length;
const unique = values => values.every((value, i) => values.indexOf(value) === i);
const functions = ['coastal chain', 'wetlands and resort shore', 'bay metropolis',
  'farm, industrial and lake', 'upland and forest'];
const groups = [0,0,0,1,0,1,1,1,2,2,2,2,2,2,2,1,1,1,1,3,3,3,3,4,4,4,4,4];
const roles = groups.map((_, i) => 'DS' + String(i + 1).padStart(2, '0'));
const surfaces = ['ground', 'terrace', 'deck'];
const needs = [
  ['coast','island'], ['island','coast','cliffs'], ['island','coast'], ['marsh','shallow','freshwater'],
  ['coast','island','shore'], ['marsh','shore'], ['coast'], ['marsh'], [], [], [], ['island','coast'],
  ['coast'], [], ['coast','sand'], ['freshwater','spring'], ['coast','sand'], ['island','coast'],
  ['rock'], ['farm'], ['freshwater','shore'], [], ['lake','freshwater','farm','shore'], ['upland','woodland'],
  ['upland','woodland','farm'], ['upland','rock'], ['upland','lake','freshwater','shore'], ['woodland','lake','shore']
];

function sameData(a, b) {
  if (a === b) return true;
  if (Array.isArray(a)) {
    if (!list(b, a.length)) return false;
    for (let i = 0; i < a.length; i++) {
      if (!own(a, i) || !own(b, i) || !sameData(a[i], b[i])) return false;
    }
    return true;
  }
  if (!record(a) || !record(b)) return false;
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(key => own(b, key) && sameData(a[key], b[key]));
}

function complete(values, allowed) {
  return list(values, allowed.length) && allowed.every(value => values.includes(value));
}

function validRequest(request) {
  if (!fields(request, ['county','functions','terrain','language','settlements','borders','coverage']) ||
      !identifier(request.county) || !text(request.language, 64) || !complete(request.functions, functions) ||
      !complete(request.coverage, roles)) return false;
  const { terrain, settlements, borders } = request;
  if (!Array.isArray(terrain) || !integer(terrain.length, 1, 3) || !unique(terrain) ||
      !Array.from(terrain).every(surface => surfaces.includes(surface))) return false;
  if (!Array.isArray(settlements) || !integer(settlements.length, 1, 28) || !unique(settlements) ||
      !Array.from(settlements).every(identifier)) return false;
  if (!Array.isArray(borders) || !integer(borders.length, 1, 8)) return false;
  for (const ring of borders) {
    if (!Array.isArray(ring) || !integer(ring.length, 4, 129) || !Array.from(ring).every(point) ||
        !samePoint(ring[0], ring.at(-1))) return false;
  }
  return true;
}

function checkTopology(r, request) {
  const base = 'input.result.receipt.';
  if (!point(r.origin)) return base + 'origin';
  if (r.returnCell !== 0) return base + 'returnCell';
  if (r.width !== 6) return base + 'width';
  if (r.level !== 0) return base + 'level';
  if (!integer(r.rejectedObstructions, 0, Number.MAX_SAFE_INTEGER)) return base + 'rejectedObstructions';
  const repacked = own(r, 'pitch');
  if (repacked !== own(r, 'expansion') || (repacked && r.pitch !== 24)) return base + 'pitch';
  const pitch = repacked ? 24 : 32;
  if (!list(r.cells, 29)) return base + 'cells';
  const positions = [];
  for (let i = 0; i < r.cells.length; i++) {
    const cell = r.cells[i], field = base + 'cells[' + i + ']';
    if (!list(cell, 4)) return field;
    const [x,z,parent,surface] = cell;
    if (!coordinate(x) || !coordinate(z) || !request.terrain.includes(surface) ||
        positions.some(p => samePoint(p, cell))) return field;
    if (i === 0) {
      if (parent !== -1) return field;
    } else {
      if (!integer(parent, 0, i - 1)) return field;
      const [a,b] = r.cells[parent];
      if ((x !== a && z !== b) || Math.abs(x - a) + Math.abs(z - b) !== pitch) return field;
    }
    positions.push(cell);
  }
  if (repacked) {
    const expansion = r.expansion;
    if (!fields(expansion, ['originalCapacity','annex']) || !integer(expansion.originalCapacity, 0, 28) ||
        !Array.isArray(expansion.annex) || expansion.annex.length > 29) return base + 'expansion';
    for (let i = 0; i < expansion.annex.length; i++) {
      const index = expansion.annex[i];
      if (!integer(index, 0, 28) || (i && index <= expansion.annex[i - 1])) return base + 'expansion.annex';
    }
  }
  const access = r.access;
  if (!fields(access, ['road','radius','path','surfaces']) || !Array.isArray(access.path) ||
      !access.path.length || !list(access.surfaces, access.path.length - 1)) return base + 'access';
  for (let i = 0; i < access.path.length; i++) {
    const p = access.path[i];
    if (!point(p)) return base + 'access.path';
    if (i) {
      const previous = access.path[i - 1];
      if ((p[0] === previous[0]) === (p[1] === previous[1]) ||
          !request.terrain.includes(access.surfaces[i - 1])) return base + 'access.path';
    }
  }
  if (!samePoint(access.path.at(-1), r.cells[0])) return base + 'access.path';
  if (access.road === null) {
    if (access.radius !== 0 || !samePoint(access.path[0], r.origin)) return base + 'access.road';
  } else {
    if (typeof access.road !== 'string' || !access.road.length || ![96,192,384,768,1536,3072].includes(access.radius))
      return base + 'access.road';
    const [x,z] = access.path[0];
    if (Math.hypot(x - r.origin[0], z - r.origin[1]) > access.radius) return base + 'access.radius';
  }
  return null;
}

function checkAddresses(r, request) {
  const base = 'input.result.receipt.';
  if (!list(r.addresses, 28)) return base + 'addresses';
  const assigned = [], occupied = [];
  for (let i = 0; i < r.addresses.length; i++) {
    const address = r.addresses[i], field = base + 'addresses[' + i + ']';
    if (!list(address, 4)) return field;
    const [role,group,cell,settlement] = address;
    const index = roles.indexOf(role);
    if (index < 0 || assigned.includes(role) || group !== functions[groups[index]] ||
        !integer(cell, 1, 28) || occupied.includes(cell) || !request.settlements.includes(settlement)) return field;
    assigned.push(role);
    occupied.push(cell);
  }
  if (!Array.isArray(r.extensions) || r.extensions.length > 28) return base + 'extensions';
  const extended = [];
  for (let i = 0; i < r.extensions.length; i++) {
    const row = r.extensions[i], field = base + 'extensions[' + i + ']';
    if (!list(row, 3)) return field;
    const [role,cell,missing] = row;
    const index = roles.indexOf(role);
    if (index < 0 || extended.includes(role) || occupied[assigned.indexOf(role)] !== cell ||
        !Array.isArray(missing) || !missing.length || missing.length > needs[index].length ||
        !unique(missing) || !Array.from(missing).every(tag => needs[index].includes(tag))) return field;
    extended.push(role);
  }
  return null;
}

// Retain the surveyed cells and entrance independently at the host, alongside
// the role lookup. A different adjacent parent can still be an unsurveyed edge.
// Use explicit nulls for the two absent compact-layout fields on a 32 m grid.
function validResolution(value, planKey, role, request) {
  if (!fields(value, ['planKey','schema','role','county','language','origin','region','at','extensions',
    'cells','access','addresses','pitch','expansion'])) return false;
  if (value.schema !== 1 || value.planKey !== planKey || value.role !== role ||
      value.county !== request.county || value.language !== request.language || !point(value.origin) ||
      typeof value.region !== 'string' || !value.region.length || !list(value.at, 3) ||
      !coordinate(value.at[0]) || !Number.isFinite(value.at[1]) || !coordinate(value.at[2]) ||
      !Array.isArray(value.extensions) || value.extensions.length > 28 ||
      !list(value.cells, 29) || !list(value.addresses, 28) ||
      !fields(value.access, ['road','radius','path','surfaces'])) return false;
  return (value.pitch === null && value.expansion === null) ||
    (value.pitch === 24 && fields(value.expansion, ['originalCapacity','annex']));
}

function checkResolution(r, resolution) {
  const base = 'input.result.receipt.';
  if (!samePoint(r.origin, resolution.origin)) return base + 'origin';
  if (r.region !== resolution.region) return base + 'region';
  if (!sameData(r.extensions, resolution.extensions)) return base + 'extensions';
  if (!sameData(r.addresses, resolution.addresses)) return base + 'addresses';
  if ((r.pitch ?? null) !== resolution.pitch) return base + 'pitch';
  if (!sameData(r.expansion ?? null, resolution.expansion)) return base + 'expansion';
  for (let i = 0; i < r.cells.length; i++) {
    const expected = resolution.cells[i];
    const field = base + 'cells[' + i + ']';
    if (!list(expected, 4)) return field;
    for (let j = 0; j < 4; j++) {
      if (r.cells[i][j] !== expected[j]) return field + '[' + j + ']';
    }
  }
  for (const key of ['road','radius','path','surfaces']) {
    if (!sameData(r.access[key], resolution.access[key])) return base + 'access.' + key;
  }
  return null;
}

/**
 * Read a schema-1 envelope containing the unchanged compileRegions result
 * and the requested resolveRole receipt. The trusted context supplies the
 * request, role, exact seed, pair and independently retained resolution.
 * Eligibility means a connected reservation. Construction remains explicit.
 */
export function receiveCompileRegions(state, input, context) {
  const fail = (reason, field) => ({ ok: false, next: state, events: [], reason, receipt: { field } });
  if (!record(state)) return fail('invalid_state', 'state');
  if (!record(context)) return fail('invalid_context', 'context');
  const { seed, pair, role, request, resolution } = context;
  if (!text(seed, 80)) return fail('invalid_seed', 'context.seed');
  if (!record(pair)) return fail('invalid_pair', 'context.pair');
  for (const key of ['game','atlas','pin','generator']) {
    if (!text(pair[key], 128)) return fail('invalid_pair', 'context.pair.' + key);
  }
  if (pair.atlas !== pair.pin) return fail('version_conflict', 'context.pair.pin');
  const planKey = JSON.stringify([pair.generator, seed, 'world', 1]);
  if (state.planKey !== planKey) return fail('version_conflict', 'state.planKey');
  if (own(state, 'revision') && !integer(state.revision, 0, Number.MAX_SAFE_INTEGER))
    return fail('invalid_revision', 'state.revision');
  if (!fields(input, ['schema','result'], ['identity'])) return fail('invalid_input', 'input');
  if (!integer(input.schema, 0, 65535)) return fail('invalid_schema', 'input.schema');
  if (input.schema !== 1) return fail('version_conflict', 'input.schema');
  if (!roles.includes(role)) return fail('missing_required_role', 'context.role');
  const { result, identity } = input;
  if (!fields(result, ['ok','next','events','reason','receipt']) || typeof result.ok !== 'boolean')
    return fail('invalid_result', 'input.result');
  if (!record(result.next) || result.next.planKey !== planKey)
    return fail('version_conflict', 'input.result.next.planKey');
  if (!sameData(state, result.next)) return fail('state_conflict', 'input.result.next');
  if (!list(result.events, 0)) return fail('unexpected_events', 'input.result.events');
  const r = result.receipt;
  if (!result.ok) {
    if (!text(result.reason, 128) || !fields(r, ['field']) || typeof r.field !== 'string' || !r.field.length)
      return fail('invalid_result', 'input.result.receipt');
    return fail(result.reason, r.field);
  }
  if (result.reason !== null) return fail('invalid_result', 'input.result.reason');
  if (!validRequest(request)) return fail('invalid_request', 'context.request');
  if (!fields(r, ['access','addresses','cells','county','extensions','language','level','origin',
    'planKey','region','rejectedObstructions','returnCell','width'], ['pitch','expansion']))
    return fail('invalid_result', 'input.result.receipt');
  if (r.planKey !== planKey) return fail('version_conflict', 'input.result.receipt.planKey');
  if (r.county !== request.county) return fail('binding_conflict', 'input.result.receipt.county');
  if (r.language !== request.language) return fail('binding_conflict', 'input.result.receipt.language');
  if (typeof r.region !== 'string' || !r.region.length) return fail('invalid_result', 'input.result.receipt.region');
  const topology = checkTopology(r, request);
  if (topology) return fail('invalid_topology', topology);
  const addresses = checkAddresses(r, request);
  if (addresses) return fail('binding_conflict', addresses);
  if (!fields(identity, ['planKey','schema','role','canonicalRole','entity','siteId','at','level','slot','progressKey']))
    return fail('invalid_identity', 'input.identity');
  if (identity.schema !== input.schema) return fail('version_conflict', 'input.identity.schema');
  if (identity.planKey !== planKey) return fail('version_conflict', 'input.identity.planKey');
  const address = r.addresses.find(row => row[0] === role);
  const [,countyFunction,cell,settlement] = address;
  const [x,z,,surface] = r.cells[cell];
  const expected = { role, canonicalRole: role, slot: 0, level: r.level,
    entity: JSON.stringify([planKey, 'entity', role, 0]),
    siteId: r.county + '/' + x + '/' + z,
    progressKey: JSON.stringify([planKey, 'progress', role, 0]) };
  for (const key of Object.keys(expected)) {
    if (identity[key] !== expected[key]) return fail('binding_conflict', 'input.identity.' + key);
  }
  if (!list(identity.at, 3) || identity.at[0] !== x || !Number.isFinite(identity.at[1]) || identity.at[2] !== z)
    return fail('binding_conflict', 'input.identity.at');
  if (!own(context, 'resolution') || !validResolution(resolution, planKey, role, request))
    return fail('invalid_resolution', 'context.resolution');
  if (!sameData(identity.at, resolution.at)) return fail('binding_conflict', 'input.identity.at');
  const conflict = checkResolution(r, resolution);
  if (conflict) return fail('binding_conflict', conflict);
  const route = [];
  for (let index = cell; index !== -1; index = r.cells[index][2]) route.push(index);
  const extension = r.extensions.find(row => row[0] === role);
  const destination = { ...identity, at: [...identity.at], countyFunction, cell, settlement, surface };
  const receipt = { schema: input.schema, planKey, county: r.county, region: r.region, language: r.language,
    destination, eligible: true, requiredExtension: extension ? [...extension[2]] : [],
    returnCell: r.returnCell, route, width: r.width, anchors: r.addresses.length, functions: functions.length };
  return { ok: true, next: state, events: [], reason: null, receipt };
}
