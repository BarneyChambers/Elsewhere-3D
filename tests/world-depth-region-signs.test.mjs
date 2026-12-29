import { receiveCompileRegions } from '../src/world-depth/reg/client/receive.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, GENERATOR_ID, restoreWorld, saveWorld } from '../Elsewhere/src/index.js';
import { coastalCeiling } from '../Elsewhere/src/geography.js';
import { resolveRole } from '../Elsewhere/src/world-depth/id/contract.js';
import { compileRegions } from '../Elsewhere/src/world-depth/reg/contract.js';

import { cityAt } from '../src/regions.js';
import { branchName, localTenant, storeType } from '../src/regional-signs.js';

const isolated = String.fromCharCode(112, 97, 105, 114, 45, 55296, 45, 65);
const functions = ['coastal chain', 'wetlands and resort shore', 'bay metropolis',
  'farm, industrial and lake', 'upland and forest'];
const codes = Array.from({ length: 28 }, (_, i) => 'DS' + String(i + 1).padStart(2, '0'));
const planKey = seed => JSON.stringify([GENERATOR_ID, seed, 'world', 1]);
// The contract treats the pair labels as opaque. The generator and native
// World come from this checkout. Release pin verification runs separately.
const pair = { game: 'regional-game', atlas: 'regional-atlas', pin: 'regional-atlas', generator: GENERATOR_ID };
const options = { cacheScale: 0.25 };

function issue(world) {
  const [x, z] = world.home.p.map(n => Math.round(n) || 0);
  const county = world.home.id + '/county';
  const borders = [[[x-9,z-9],[x+9,z-9],[x+9,z+9],[x-9,z+9],[x-9,z-9]]];
  const state = { planKey: planKey(world.seed), revision: 7, lastReceipt: { role: 'prior', revision: 7 } };
  const input = { county, functions: [...functions], terrain: ['ground','terrace','deck'],
    language: world.languageAt(x,z).code, settlements: [world.home.id], borders, coverage: [...codes] };
  return { state, input };
}

function read(world, progress, context = {}) {
  const { state, input } = progress;
  const before = structuredClone(progress);
  const identities = [];
  const answer = compileRegions(state, input, { world, seed: world.seed, pair, coastalCeiling,
    resolveRole(...args) {
      const value = resolveRole(...args);
      assert.equal(value.next, state);
      assert.deepEqual(value.events, []);
      if (value.ok) identities.push(value.receipt);
      return value;
    }, ...context });
  assert.equal(answer.next, state);
  assert.deepEqual(answer.events, []);
  assert.deepEqual(progress, before);
  return { answer, identities };
}

// Signs are read from an existing city and its language. The regional
// reservation alone does not create a tenant, building or traversal.
function readSigns(world, reservation, reverse) {
  const addresses = [...reservation.addresses];
  if (reverse) addresses.reverse();
  const rows = [];
  const cached = new Set();
  for (const [role,,index,settlement] of addresses) {
    const at = reservation.cells[index].slice(0,2);
    const city = cityAt(world, settlement, at);
    assert.equal(settlement, world.home.id);
    assert.equal(city.lang, reservation.language);
    assert.equal(city.name, world.home.name);
    assert.equal(cityAt(world, settlement+'/'+role, at), city);
    cached.add(city);
    const bakery = storeType(city.lang, 'bakery');
    const pharmacy = storeType(city.lang, 'pharmacy');
    assert.ok(bakery && pharmacy);
    assert.notEqual(bakery, pharmacy);
    assert.equal(pharmacy, storeType(city.lang, 'doctors'));
    const branch = (index-1) % 8;
    const label = localTenant({ city }, { index: branch });
    assert.equal(label, branchName(city.lang, branch));
    assert.equal(localTenant({ city }, null), null);
    rows.push({ role, at, settlement, lang:city.lang, family:city.family, bakery, pharmacy,
      local:label ?? null, city:city.name });
  }
  assert.equal(cached.size, 1);
  assert.equal(rows.length, 28);
  return reverse ? rows.reverse() : rows;
}

for (const seed of ['0','00',isolated]) {
  test('regional sign readers preserve town and language on a cold retry '+JSON.stringify(seed), async () => {
    const world = createWorld(seed, options);
    const request = issue(world);
    const prior = await saveWorld(world, { progress:request });
    const { answer, identities } = read(world, request);
    assert.equal(answer.ok, true);
    assert.equal(identities.length, 28);
    const shown = readSigns(world, answer.receipt, false);

    const cold = await restoreWorld(prior, options);
    assert.equal(cold.world.seed, seed);
    assert.deepEqual(cold.progress, request);
    const recovered = read(cold.world, cold.progress);
    assert.deepEqual(recovered.answer, answer);
    verifyDestinations(cold.progress, recovered, { answer, identities }, seed);
    assert.deepEqual(readSigns(cold.world, recovered.answer.receipt, true), shown);
    assert.equal(await saveWorld(cold.world, { progress:cold.progress }), prior);
    const other = createWorld(seed === '0' ? '00' : '0', options);
    const denied = read(cold.world, cold.progress, { world:other });
    assert.equal(denied.answer.ok, false);
    assert.equal(denied.answer.reason, 'version_conflict');
    assert.equal(denied.answer.receipt.field, 'context.world.seed');
    assert.deepEqual(denied.identities, []);
    assert.deepEqual(readSigns(cold.world, recovered.answer.receipt, false), shown);
    return { seed, shown, refusal:denied.answer };
  });
}

function verifyDestinations(request, result, previous, seed) {
  const { state, input } = request;
  const { planKey, county, language, origin, region, extensions, cells, access, addresses,
    pitch = null, expansion = null } = previous.answer.receipt;
  for (const identity of result.identities) {
    const { role } = identity;
    const prior = previous.identities.find(row => row.role === role);
    const resolution = structuredClone({ planKey, schema:1, role, county, language, origin, region,
      at:prior.at, extensions, cells, access, addresses, pitch, expansion });
    const context = { seed, pair, role, request:input, resolution };
    const receive = envelope => receiveCompileRegions(state, envelope, context);
    const message = { schema:1, result:result.answer, identity };
    const accepted = receive(message);
    assert.equal(accepted.ok, true, JSON.stringify(accepted.receipt));
    assert.equal(accepted.next, state);
    assert.equal(accepted.receipt.anchors, codes.length);
    assert.equal(accepted.receipt.functions, functions.length);
    assert.deepEqual(accepted.receipt.destination.at, prior.at);
    if (role !== 'DS01') continue;
    const lifted = structuredClone(message);
    lifted.identity.at[1] += 1;
    const rerouted = structuredClone(message);
    const index = previous.answer.receipt.addresses.find(row => row[0] === role)[2];
    const spot = rerouted.result.receipt.cells[index];
    spot[3] = spot[3] === 'ground' ? 'deck' : 'ground';
    for (const changed of [lifted, rerouted, { ...message, schema:2 }]) {
      const rejected = receive(changed);
      assert.equal(rejected.ok, false);
      assert.equal(rejected.next, state);
      assert.deepEqual(rejected.events, []);
    }
    assert.deepEqual(receive(message), accepted);
  }
}
