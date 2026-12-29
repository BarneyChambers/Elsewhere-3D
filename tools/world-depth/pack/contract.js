/**
 * PACK.K01. Pure offline inspection. The caller owns publication and retains
 * the accepted state, its revision, package and old transaction receipts.
 *
 * Input is a plain JSON record. All eight fields are required and non-null.
 * recipe is the package ID, source the main mesh ID, licence its permission ID.
 * anchors is a nonempty set of named poses. Each has name and either a local
 * at:[x,y,z] in metres or a role from the same world's resolved ID receipts.
 * A role's optional explicit at must match its world placement. Optional yaw
 * is in radians about positive y, default zero. metres is the positive xyz
 * extent in SI metres. triangles is the ordered sequence of positive u32
 * triangle counts from highest to lowest detail. fallback is a distinct mesh
 * ID. texts lists nonempty localisation keys including every used mesh label.
 * IDs and text keys are exact nonempty strings. No identifier is normalised.
 *
 * Context supplies pair, seed, build (release or development), budget in
 * bytes (u32), roles (accepted resolveRole receipts from atlas), licences
 * [{id,owner,uses}], texts [{key,value}] and the recipe's resource closure.
 * No lookup is simulated here. A missing world pose needs a matching receipt.
 * Entity keys bind the world, canonical role and unsigned 16-bit slot.
 * Progress keys bind the logical role in that world. Levels are signed i16.
 * Each resource has id, kind, owner, licence, lifetime, proxy, bytes (u8[]),
 * dependencies and exclusions (ID sets). Exclusions name incompatible assets.
 * Mesh assets add anchors (names), collision (box, mesh or none) and unit
 * (m, cm or mm). Each LOD is a little-endian u32 triangle count followed by
 * nine unsigned coordinate bytes per triangle, xyz in the declared unit.
 * The fallback also supplies label. Images are tightly packed RGBA8 with
 * positive u32 width and height. Audio is interleaved signed PCM16 with
 * positive u32 frames, one or two channels and integral rate in Hz.
 * Scene assets live until scene removal, voice audio until voice disposal,
 * and package assets until package removal. No acquisition occurs here.
 * The hash is a deterministic non-security fingerprint of canonical metadata
 * and exact source bytes. Approval and durable publication are separate.
 */
const own = (value, key) => Object.hasOwn(value, key);
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value);
const id = value => typeof value === 'string' && value.length > 0 && value.trim().length > 0;
const uint = value => Number.isInteger(value) && value >= 0 && value <= 4294967295;
const positive = value => uint(value) && value > 0;
const u16 = value => uint(value) && value <= 65535;
const i16 = value => Number.isInteger(value) && value >= -32768 && value <= 32767;
const vector = value => Array.isArray(value) && value.length === 3 &&
  [0, 1, 2].every(i => own(value, i) && Number.isFinite(value[i]));
const same = (a, b) => a.length === b.length && a.every((n, i) => n === b[i]);
const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;
const byId = (a, b) => compare(a.id, b.id);
const builds = ['development', 'release'];
const inputFields = ['recipe', 'source', 'licence', 'anchors', 'metres', 'triangles', 'fallback', 'texts'];
const indexPath = (field, i) => field + '[' + i + ']';
const problem = (reason, field) => ({ reason, field });

function shape(row, required, optional, path) {
  if (!record(row)) return problem('invalid_record', path);
  for (const name of required) {
    if (!own(row, name)) return problem('missing_field', path + '.' + name);
  }
  for (const name of Object.keys(row).sort()) {
    if (!required.includes(name) && !optional.includes(name)) return problem('unknown_field', path + '.' + name);
  }
  return null;
}

function names(values, field, nonempty = false) {
  if (!Array.isArray(values) || (nonempty && !values.length)) return problem('invalid_list', field);
  const seen = Object.create(null);
  for (let i = 0; i < values.length; i++) {
    const value = values[i];
    if (!own(values, i) || !id(value)) return problem('invalid_id', indexPath(field, i));
    if (own(seen, value)) return problem('duplicate_id', indexPath(field, i));
    seen[value] = true;
  }
  return null;
}

function catalog(rows, key, path, check) {
  if (!Array.isArray(rows)) return problem('invalid_list', path);
  const entries = Object.create(null);
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const field = indexPath(path, i);
    if (!own(rows, i) || !record(row) || !own(row, key) || !id(row[key]))
      return problem('invalid_id', field + '.' + key);
    if (own(entries, row[key])) return problem('duplicate_id', field + '.' + key);
    const error = check(row, field);
    if (error) return error;
    entries[row[key]] = { row, field };
  }
  return { entries };
}

function checkInput(input) {
  const error = shape(input, inputFields, [], 'input');
  if (error) return error;
  for (const key of ['recipe', 'source', 'licence', 'fallback']) {
    if (!id(input[key])) return problem('invalid_id', 'input.' + key);
  }
  if (input.source === input.fallback) return problem('missing_fallback', 'input.fallback');
  if (!Array.isArray(input.metres) || input.metres.length !== 3) return problem('invalid_dimension', 'input.metres');
  for (let i = 0; i < 3; i++) {
    if (!own(input.metres, i) || !Number.isFinite(input.metres[i]) || input.metres[i] <= 0)
      return problem('invalid_dimension', indexPath('input.metres', i));
  }
  if (!Array.isArray(input.triangles) || !input.triangles.length) return problem('invalid_lod', 'input.triangles');
  for (let i = 0; i < input.triangles.length; i++) {
    const count = input.triangles[i];
    if (!own(input.triangles, i) || !positive(count) || (i && count >= input.triangles[i - 1]))
      return problem('invalid_lod', indexPath('input.triangles', i));
  }
  if (!Array.isArray(input.anchors) || !input.anchors.length) return problem('invalid_list', 'input.anchors');
  return names(input.texts, 'input.texts', true);
}

function checkPermission(row, path) {
  const error = shape(row, ['id', 'owner', 'uses'], [], path);
  if (error) return error;
  if (!id(row.owner)) return problem('missing_provenance', path + '.owner');
  const invalid = names(row.uses, path + '.uses', true);
  if (invalid) return invalid;
  for (let i = 0; i < row.uses.length; i++) {
    if (!builds.includes(row.uses[i])) return problem('invalid_use', indexPath(path + '.uses', i));
  }
  return null;
}

function checkText(row, path) {
  const error = shape(row, ['key', 'value'], [], path);
  if (error) return error;
  return id(row.value) ? null : problem('missing_text', path + '.value');
}

function checkRole(row, path, key) {
  const required = ['planKey', 'schema', 'role', 'canonicalRole', 'entity', 'siteId', 'at', 'level', 'slot', 'progressKey'];
  const error = shape(row, required, ['source'], path);
  if (error) return error;
  if (row.planKey !== key) return problem('version_conflict', path + '.planKey');
  if (row.schema !== 1) return problem('version_conflict', path + '.schema');
  for (const name of ['canonicalRole', 'entity', 'siteId', 'source']) {
    if (own(row, name) && !id(row[name])) return problem('invalid_id', path + '.' + name);
  }
  if (!vector(row.at)) return problem('invalid_position', path + '.at');
  if (!i16(row.level)) return problem('invalid_level', path + '.level');
  if (!u16(row.slot)) return problem('invalid_slot', path + '.slot');
  if (row.entity !== JSON.stringify([key, 'entity', row.canonicalRole, row.slot]))
    return problem('binding_conflict', path + '.entity');
  if (row.progressKey !== JSON.stringify([key, 'progress', row.role, row.slot]))
    return problem('binding_conflict', path + '.progressKey');
  return null;
}

// An alias can have its own progress key, but one world-qualified entity
// cannot occupy two sites in a single package, even in separate previews.
function checkPlacements(rows) {
  const byEntity = Object.create(null);
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    const previous = byEntity[row.entity];
    if (!previous) {
      byEntity[row.entity] = row;
      continue;
    }
    const path = indexPath('context.roles', i);
    for (const field of ['siteId', 'level', 'source']) {
      if (own(previous, field) !== own(row, field) || previous[field] !== row[field])
        return problem('binding_conflict', path + '.' + field);
    }
    if (!same(previous.at, row.at)) return problem('binding_conflict', path + '.at');
  }
  return null;
}

function poseManifest(poses, roles, declared) {
  const anchors = [];
  const used = Object.create(null);
  const seen = Object.create(null);
  for (let i = 0; i < poses.length; i++) {
    const pose = poses[i];
    const path = indexPath('input.anchors', i);
    const error = shape(pose, ['name'], ['at', 'role', 'yaw'], path);
    if (error) return error;
    if (!id(pose.name) || !declared.includes(pose.name)) return problem('dangling_anchor', path + '.name');
    if (own(seen, pose.name)) return problem('duplicate_id', path + '.name');
    seen[pose.name] = true;
    if (own(pose, 'yaw') && !Number.isFinite(pose.yaw)) return problem('invalid_pose', path + '.yaw');
    if (own(pose, 'at') && !vector(pose.at)) return problem('invalid_position', path + '.at');
    let at = pose.at;
    const hasRole = own(pose, 'role');
    if (hasRole) {
      if (!id(pose.role) || !own(roles, pose.role)) return problem('missing_required_role', path + '.role');
      const row = roles[pose.role].row;
      if (own(pose, 'at') && !same(pose.at, row.at)) return problem('binding_conflict', path + '.at');
      at = row.at;
      used[row.role] = {
        planKey: row.planKey, schema: 1, role: row.role, canonicalRole: row.canonicalRole,
        entity: row.entity, siteId: row.siteId, at: row.at.slice(), level: row.level, slot: row.slot,
        ...(own(row, 'source') ? { source: row.source } : {}), progressKey: row.progressKey
      };
    }
    if (!vector(at)) return problem('missing_position', path + '.at');
    anchors.push({ name: pose.name, at: at.slice(), yaw: pose.yaw ?? 0, ...(hasRole ? { role: pose.role } : {}) });
  }
  if (anchors.length !== declared.length) return problem('dangling_anchor', 'input.anchors');
  anchors.sort((a, b) => compare(a.name, b.name));
  const manifest = Object.keys(used).sort().map(name => used[name]);
  return { anchors, roles: manifest, previews: manifest.map(row => ({
    planKey: row.planKey, role: row.role, siteId: row.siteId, entity: row.entity
  })) };
}

function checkResource(row, path, build) {
  const common = ['id', 'kind', 'owner', 'licence', 'lifetime', 'proxy', 'bytes', 'dependencies', 'exclusions'];
  if (!['mesh', 'image', 'audio'].includes(row.kind)) return problem('invalid_kind', path + '.kind');
  const extra = row.kind === 'mesh' ? ['anchors', 'collision', 'unit'] :
    row.kind === 'audio' ? ['frames', 'channels', 'rate'] : ['width', 'height'];
  const error = shape(row, common.concat(extra), row.kind === 'mesh' ? ['label'] : [], path);
  if (error) return error;
  if (!id(row.owner)) return problem('missing_provenance', path + '.owner');
  if (!id(row.licence)) return problem('unlicensed', path + '.licence');
  if (typeof row.proxy !== 'boolean') return problem('invalid_proxy', path + '.proxy');
  if (row.proxy && build !== 'development') return problem('proxy_forbidden', path + '.proxy');
  if (row.lifetime !== 'package' && row.lifetime !== (row.kind === 'audio' ? 'voice' : 'scene'))
    return problem('invalid_lifetime', path + '.lifetime');
  for (const key of ['dependencies', 'exclusions']) {
    const invalid = names(row[key], path + '.' + key);
    if (invalid) return invalid;
  }
  if (!Array.isArray(row.bytes) || !positive(row.bytes.length)) return problem('invalid_bytes', path + '.bytes');
  for (let i = 0; i < row.bytes.length; i++) {
    if (!own(row.bytes, i) || !uint(row.bytes[i]) || row.bytes[i] > 255)
      return problem('invalid_byte', indexPath(path + '.bytes', i));
  }
  if (row.kind === 'mesh') {
    if (!['m', 'cm', 'mm'].includes(row.unit)) return problem('invalid_unit', path + '.unit');
    if (!['none', 'box', 'mesh'].includes(row.collision)) return problem('invalid_collision', path + '.collision');
    if (own(row, 'label') && !id(row.label)) return problem('missing_text', path + '.label');
    return names(row.anchors, path + '.anchors');
  }
  if (row.kind === 'image') {
    if (!positive(row.width)) return problem('invalid_image', path + '.width');
    if (!positive(row.height) || row.width * row.height * 4 !== row.bytes.length)
      return problem('invalid_image', path + '.height');
  } else {
    if (![1, 2].includes(row.channels)) return problem('invalid_audio', path + '.channels');
    if (!positive(row.rate) || row.rate > 384000) return problem('invalid_audio', path + '.rate');
    if (!positive(row.frames) || row.frames * row.channels * 2 !== row.bytes.length)
      return problem('invalid_audio', path + '.frames');
  }
  return null;
}

function decodeMesh(row, path) {
  const bytes = row.bytes;
  const divisor = row.unit === 'm' ? 1 : row.unit === 'cm' ? 100 : 1000;
  const triangles = [];
  let bounds;
  let p = 0;
  while (p < bytes.length) {
    const field = indexPath(path + '.bytes', p);
    if (bytes.length - p < 4) return problem('truncated_mesh', field);
    const count = bytes[p] + bytes[p + 1] * 256 + bytes[p + 2] * 65536 + bytes[p + 3] * 16777216;
    p += 4;
    if (!count || (triangles.length && count >= triangles[triangles.length - 1])) return problem('invalid_lod', field);
    if (count * 9 > bytes.length - p) return problem('truncated_mesh', field);
    triangles.push(count);
    const min = [255, 255, 255];
    const max = [0, 0, 0];
    for (let t = 0; t < count; t++) {
      const ax = bytes[p + 3] - bytes[p];
      const ay = bytes[p + 4] - bytes[p + 1];
      const az = bytes[p + 5] - bytes[p + 2];
      const bx = bytes[p + 6] - bytes[p];
      const by = bytes[p + 7] - bytes[p + 1];
      const bz = bytes[p + 8] - bytes[p + 2];
      if (ay * bz === az * by && az * bx === ax * bz && ax * by === ay * bx)
        return problem('degenerate_triangle', indexPath(path + '.bytes', p));
      for (let j = 0; j < 9; j++) {
        const axis = j % 3;
        const n = bytes[p++];
        min[axis] = Math.min(min[axis], n);
        max[axis] = Math.max(max[axis], n);
      }
    }
    const level = { min: min.map(n => n / divisor), max: max.map(n => n / divisor) };
    if (bounds && (!same(bounds.min, level.min) || !same(bounds.max, level.max)))
      return problem('lod_bounds_mismatch', field);
    bounds = level;
  }
  return { triangles, bounds };
}

function missingResources(input, resources, texts) {
  const missing = [];
  const check = (table, name, reason, field) => {
    if (!own(table, name)) missing.push({ id: name, reason, field });
  };
  check(resources, input.source, 'missing_source', 'input.source');
  check(resources, input.fallback, 'missing_fallback', 'input.fallback');
  input.texts.forEach((key, i) => check(texts, key, 'missing_text', indexPath('input.texts', i)));
  for (const { row, field } of Object.values(resources)) {
    row.dependencies.forEach((name, i) => check(resources, name, 'missing_dependency', indexPath(field + '.dependencies', i)));
    if (own(row, 'label')) check(texts, row.label, 'missing_text', field + '.label');
  }
  missing.sort((a, b) => byId(a, b) || compare(a.reason, b.reason) || compare(a.field, b.field));
  return missing;
}

// Iterative depth-first traversal keeps long valid dependency chains off the
// call stack. The original indices survive sorting for precise refusal paths.
function closure(input, resources) {
  const marks = Object.create(null);
  const used = [];
  function push(stack, name) {
    const { row, field } = resources[name];
    const edges = row.dependencies.map((target, i) => ({ id: target, field: indexPath(field + '.dependencies', i) }));
    edges.sort(byId);
    marks[name] = 1;
    stack.push({ name, edges, cursor: 0 });
  }
  for (const root of [input.source, input.fallback]) {
    if (marks[root] === 2) continue;
    const stack = [];
    push(stack, root);
    while (stack.length) {
      const frame = stack[stack.length - 1];
      if (frame.cursor === frame.edges.length) {
        marks[frame.name] = 2;
        used.push(frame.name);
        stack.pop();
        continue;
      }
      const edge = frame.edges[frame.cursor++];
      if (marks[edge.id] === 1) return problem('dependency_cycle', edge.field);
      if (marks[edge.id] !== 2) push(stack, edge.id);
    }
  }
  for (const name of Object.keys(resources).sort()) {
    const { row, field } = resources[name];
    if (!own(marks, name)) return problem('orphan_resource', field + '.id');
    for (let i = 0; i < row.exclusions.length; i++) {
      if (own(marks, row.exclusions[i])) return problem('excluded_resource', indexPath(field + '.exclusions', i));
    }
  }
  return { used: used.sort() };
}

// Two independent 32-bit rolling accumulators consume both bytes of every
// UTF-16 unit. JSON serialisation supplies boundaries between metadata fields.
function fingerprint(value) {
  const data = JSON.stringify(value);
  let a = 2166136261;
  let b = 2246822519;
  for (let i = 0; i < data.length; i++) {
    const unit = data.charCodeAt(i);
    a = Math.imul(a ^ (unit & 255), 16777619);
    a = Math.imul(a ^ (unit >>> 8), 16777619);
    b = Math.imul(b ^ unit, 3266489917);
    b ^= b >>> 13;
  }
  const hex = n => (n >>> 0).toString(16).padStart(8, '0');
  return hex(a) + hex(b);
}

function inventoryFor(used, resources, permissions, build, budget) {
  const inventory = [];
  let bytes = 0;
  for (const name of used) {
    const { row, field } = resources[name];
    const permission = permissions[row.licence]?.row;
    if (!permission || permission.owner !== row.owner || !permission.uses.includes(build))
      return problem('unlicensed', field + '.licence');
    bytes += row.bytes.length;
    if (bytes > budget) return problem('over_budget', 'context.budget');
    const entry = {
      id: name, kind: row.kind, owner: row.owner, licence: row.licence, uses: permission.uses.slice().sort(),
      lifetime: row.lifetime, proxy: row.proxy, bytes: row.bytes.length, hash: fingerprint(row.bytes),
      dependencies: row.dependencies.slice().sort(), exclusions: row.exclusions.slice().sort()
    };
    if (row.kind === 'mesh') {
      const decoded = decodeMesh(row, field);
      if (decoded.reason) return decoded;
      entry.unit = row.unit;
      entry.collision = row.collision;
      entry.anchors = row.anchors.slice().sort();
      entry.triangles = decoded.triangles;
      entry.bounds = decoded.bounds;
      if (own(row, 'label')) entry.label = row.label;
    } else if (row.kind === 'image') {
      entry.width = row.width;
      entry.height = row.height;
    } else {
      entry.frames = row.frames;
      entry.channels = row.channels;
      entry.rate = row.rate;
    }
    inventory.push(entry);
  }
  return { inventory, bytes };
}

export function validateRecipe(state, input, context) {
  const fail = (reason, field, extra = {}) => ({ ok: false, next: state, events: [], reason, receipt: { field, ...extra } });
  const reject = error => fail(error.reason, error.field);
  const invalid = checkInput(input);
  if (invalid) return reject(invalid);
  if (!record(context) || !record(context.pair)) return fail('invalid_pair', 'context.pair');
  const { pair, seed, build, budget } = context;
  if (!id(pair.generator) || !id(pair.game) || !id(pair.atlas) || pair.pin !== pair.atlas)
    return fail('version_conflict', 'context.pair');
  if (typeof seed !== 'string' || seed.length < 1 || seed.length > 80 || seed.trim() !== seed || /[\r\n]/.test(seed))
    return fail('invalid_seed', 'context.seed');
  const planKey = JSON.stringify([pair.generator, seed, 'world', 1]);
  if (!record(state) || state.planKey !== planKey) return fail('version_conflict', 'state.planKey');
  if (!uint(state.revision)) return fail('invalid_revision', 'state.revision');
  if (!builds.includes(build)) return fail('invalid_build', 'context.build');
  if (!uint(budget)) return fail('invalid_budget', 'context.budget');
  const roles = catalog(context.roles, 'role', 'context.roles', (row, path) => checkRole(row, path, planKey));
  if (roles.reason) return reject(roles);
  const disagreement = checkPlacements(context.roles);
  if (disagreement) return reject(disagreement);
  const permissions = catalog(context.licences, 'id', 'context.licences', checkPermission);
  if (permissions.reason) return reject(permissions);
  const permission = permissions.entries[input.licence]?.row;
  if (!permission || !permission.uses.includes(build)) return fail('unlicensed', 'input.licence');
  const texts = catalog(context.texts, 'key', 'context.texts', checkText);
  if (texts.reason) return reject(texts);
  const assets = catalog(context.resources, 'id', 'context.resources', (row, path) => checkResource(row, path, build));
  if (assets.reason) return reject(assets);
  const resources = assets.entries;
  const missing = missingResources(input, resources, texts.entries);
  if (missing.length) return fail(missing[0].reason, missing[0].field, { missing });
  const source = resources[input.source].row;
  const fallback = resources[input.fallback].row;
  if (source.kind !== 'mesh') return fail('invalid_kind', 'input.source');
  if (source.licence !== input.licence || source.owner !== permission.owner) return fail('unlicensed', 'input.licence');
  if (fallback.kind !== 'mesh' || !id(fallback.label) || !input.texts.includes(fallback.label))
    return fail('invalid_fallback', 'input.fallback');
  const graph = closure(input, resources);
  if (graph.reason) return reject(graph);
  // The catalogue can be larger than this recipe. Every label consumed by
  // the package must also be in its own exported localisation inventory.
  for (const name of graph.used) {
    const { row, field } = resources[name];
    if (own(row, 'label') && !input.texts.includes(row.label))
      return fail('undeclared_text', field + '.label');
  }
  const manifest = poseManifest(input.anchors, roles.entries, source.anchors);
  if (manifest.reason) return reject(manifest);
  const cooked = inventoryFor(graph.used, resources, permissions.entries, build, budget);
  if (cooked.reason) return reject(cooked);
  const main = cooked.inventory.find(row => row.id === input.source);
  const alternate = cooked.inventory.find(row => row.id === input.fallback);
  if (!same(main.triangles, input.triangles)) return fail('lod_mismatch', 'input.triangles');
  for (let i = 0; i < 3; i++) {
    const measured = main.bounds.max[i] - main.bounds.min[i];
    const target = input.metres[i];
    if (measured <= 0 || measured < target * 0.99 - target * Number.EPSILON ||
        measured > target * 1.01 + target * Number.EPSILON)
      return fail('scale_mismatch', indexPath('input.metres', i));
  }
  if (!same(main.bounds.min, alternate.bounds.min) || !same(main.bounds.max, alternate.bounds.max) ||
      main.collision !== alternate.collision || !same(main.anchors, alternate.anchors))
    return fail('fallback_mismatch', 'input.fallback');
  const labels = input.texts.slice().sort().map(key => ({ key, value: texts.entries[key].row.value }));
  const receipt = {
    planKey, recipe: input.recipe, source: input.source, licence: input.licence, build,
    metres: input.metres.slice(), bounds: main.bounds, fallback: { id: fallback.id, label: fallback.label },
    texts: labels, ...manifest, ...cooked
  };
  receipt.hash = fingerprint([receipt, graph.used.map(name => resources[name].row.bytes)]);
  return { ok: true, next: state, events: [], reason: null, receipt };
}
