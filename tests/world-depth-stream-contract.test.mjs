import test from 'node:test';
import assert from 'node:assert/strict';
import {liveExample} from './survey-replay.mjs';
import prior from '../src/world-depth/stream/examples.json' with { type: 'json' };
import {setResidency} from '../src/world-depth/stream/contract.js';
import {GENERATOR_ID} from '../Elsewhere/src/revision.js';
import {at, clip, tile, tileKey} from '../src/geo.js';

const examples = liveExample(prior);
const copy = value => JSON.parse(JSON.stringify(value));
const world = seed => JSON.stringify([GENERATOR_ID, seed, 'world', 1]);
const units = seed => Array.from({length: seed.length}, (_, i) => seed.charCodeAt(i));
const effects = result => result.events.map(event => [event.type, event.handle]);

function call(state, input, context) {
  const before = copy({state, input, context});
  const result = setResidency(state, input, context);
  assert.deepEqual({state, input, context}, before);
  assert.deepEqual(copy(result), result);
  return result;
}

function refusal(state, input, context, reason, field, discard) {
  const result = call(state, input, context);
  const receipt = discard ? {field, discard} : {field};
  assert.deepEqual(result, {ok: false, next: state, events: [], reason, receipt});
  return result;
}

function accepted(state, input, context) {
  const result = call(state, input, context);
  assert.equal(result.ok, true, JSON.stringify(result.receipt));
  assert.equal(result.reason, null);
  assert.equal(result.next.revision, state.revision + 1);
  assert.deepEqual(result.next.lastReceipt, result.receipt);
  assert.equal(result.next.stream.journal.length, (state.stream?.journal.length ?? 0) + 1);
  for (const event of result.events) {
    assert.deepEqual(JSON.parse(event.key), [state.planKey, input.sector, context.id, event.type, event.handle]);
    assert.deepEqual(event.sector, input.sector);
  }
  const retry = call(copy(result.next), copy(input), copy(context));
  assert.deepEqual(retry, {ok: true, next: result.next, events: [], reason: null, receipt: result.receipt});
  return result;
}

function start(seed = examples.initial.context.seed) {
  const initial = copy(examples.initial);
  initial.state.planKey = world(seed);
  initial.context.seed = seed;
  return initial;
}

function contextFor(state, phase, id, extra = {}) {
  const {pair, payer, target} = examples.initial.context;
  return {pair, seed: JSON.parse(state.planKey)[1], payer, target, expectedRevision: state.revision, phase, id, ...extra};
}

test('the producer saves the exact near sector shared by both edge observers', () => {
  const {state, input, context} = copy(examples.initial);
  assert.equal(context.pair.generator, GENERATOR_ID);
  assert.equal(context.pair.atlas, context.pair.pin);
  assert.equal(state.planKey, world(context.seed));
  assert.deepEqual(units(context.seed), examples.seedUnits);
  assert.equal(Object.hasOwn(state, 'stream'), false);
  assert.equal(Object.hasOwn(context, 'interactions'), false);
  assert.equal(Object.hasOwn(context, 'approaches'), false);
  assert.equal(input.lod, 0);
  assert.deepEqual(input.consumers, examples.observers.map(observer => observer.id));
  assert.deepEqual(examples.observers.map(observer => observer.at[0]), [input.bounds[0], input.bounds[2]]);
  for (const observer of examples.observers) {
    const [east, up, south] = observer.at;
    assert.deepEqual(at([east, south], up), observer.at);
    assert.equal(tileKey(tile(east), tile(south)), tileKey(...input.sector));
  }
  const result = accepted(state, input, context);
  assert.deepEqual(result.next, examples.positive.state);
  assert.deepEqual(effects(result), [['bind', 'local']]);
  assert.equal(result.next.stream.resources, 1);
  const readContext = contextFor(result.next, 'inspect', 'read');
  const read = call(result.next, input, readContext);
  assert.deepEqual(read, {ok: true, next: result.next, events: [], reason: null, receipt: examples.read});
  assert.deepEqual(call(copy(result.next), input, readContext), read);
  assert.equal(read.next.stream.journal.length, 1);
  const durable = copy(result.next);
  input.bounds[0] = -100;
  input.consumers.length = 0;
  context.target[0] = 99;
  result.receipt.revision = 99;
  result.events[0].sector[0] = 99;
  assert.deepEqual(result.next, durable);
});

test('one changed epoch refuses the late bundle and preserves live local collision', () => {
  const good = copy(examples.positive);
  const bad = copy(examples.invalid);
  assert.deepEqual(bad.state, good.state);
  assert.deepEqual(bad.context, good.context);
  assert.deepEqual(bad.input, {...good.input, epoch: 4});
  assert.equal(bad.state.stream.epoch, 5);
  const result = call(bad.state, bad.input, bad.context);
  assert.deepEqual(result, bad.expected);
  assert.deepEqual(call(copy(bad.state), copy(bad.input), copy(bad.context)), result);
  assert.deepEqual(result.receipt.discard, ['next']);
  assert.equal(result.next.stream.active.collision, 'local');
  assert.equal(result.next.stream.control, true);
  assert.deepEqual(result.next.stream.visit, good.state.stream.visit);
  refusal(bad.state, bad.input, {...bad.context, handle: 'local'}, 'stale_epoch', 'input.epoch');
  const saved = JSON.stringify(good);
  const calculated = call(good.state, good.input, good.context);
  assert.deepEqual(calculated, good.expected);
  const reopened = JSON.parse(saved);
  const restored = accepted(reopened.state, reopened.input, reopened.context);
  assert.deepEqual(restored, calculated);
  assert.equal(restored.next.stream.journal.length, examples.receiptCount);
  assert.deepEqual(effects(restored), [['bind', 'next'], ['dispose', 'local']]);
  assert.equal(restored.next.stream.control, false);
  const state = copy(restored.next);
  refusal(state, {...good.input, bytes: 193}, good.context, 'command_conflict', 'context.id');
  refusal(state, good.input, {...good.context, payer: 'other'}, 'command_conflict', 'context.id');
  refusal(state, good.input, {...good.context, expectedRevision: 2}, 'command_conflict', 'context.id');
  refusal(state, good.input, {...good.context, id: 'late', handle: 'fresh'}, 'revision_conflict', 'context.expectedRevision', ['fresh']);
  refusal(state, good.input, {...good.context, seed: String.fromCharCode(...examples.otherSeedUnits)}, 'version_conflict', 'state.planKey');
  refusal(state, good.input, {...good.context, target: [1, 0]}, 'target_conflict', 'context.target');
});

test('consumer keeps one bundle through the first departure and disposes only at final release', () => {
  const {state, input, context} = copy(examples.positive);
  const swap = accepted(state, input, context);
  let current = copy(swap.next);
  const resources = [current.stream.resources];
  const disposals = [];
  for (const step of examples.consumer) {
    const request = {...input, ...step.input};
    const command = contextFor(current, step.context.phase, step.context.id, step.context);
    const result = accepted(current, request, command);
    assert.deepEqual(result.receipt, step.receipt);
    assert.deepEqual(effects(result), step.effects);
    assert.deepEqual(result.next.stream.visit, step.visit);
    assert.equal(result.next.stream.active?.collision ?? null, step.collision);
    assert.deepEqual(result.next.stream.consumers, request.consumers);
    resources.push(result.next.stream.resources);
    disposals.push(...result.events.filter(event => event.type === 'dispose').map(event => event.handle));
    current = copy(result.next);
  }
  assert.deepEqual(resources, [1, 1, 1, 0]);
  assert.deepEqual(disposals, ['next']);
  assert.equal(current.stream.near, false);
  assert.equal(current.stream.active, null);
  assert.equal(current.stream.journal.length, 5);
  for (const previous of [examples.initial, examples.positive]) {
    const replay = call(copy(current), copy(previous.input), copy(previous.context));
    assert.deepEqual(replay, {ok: true, next: current, events: [], reason: null,
      receipt: previous === examples.initial ? state.lastReceipt : swap.receipt});
  }
  const reentry = {...input, epoch: 7};
  const ready = contextFor(current, 'ready', 'return', {handle: 'return-view', frame: false, ground: false});
  refusal(current, input, ready, 'retired_epoch', 'input.epoch', ['return-view']);
  const rebuilt = accepted(current, reentry, ready);
  assert.deepEqual(rebuilt.next.stream.visit, {number: 2, skippedInteractive: 0, mainThreadStalls: 0, retainedObjects: 1, cacheBytes: 192});
  assert.equal(rebuilt.next.stream.control, false);
  const presented = accepted(rebuilt.next, reentry, contextFor(rebuilt.next, 'present', 'return-frame', {frame: true, ground: true}));
  assert.equal(presented.next.stream.control, true);
  assert.equal(presented.next.stream.active.collision, 'return-view');
});

test('interaction and visible approach separately pin near collision without observers', () => {
  for (const field of ['interactions', 'approaches']) {
    const state = copy(examples.positive.state);
    const input = {...examples.initial.input, consumers: []};
    const pin = {[field]: ['east']};
    const retain = contextFor(state, 'retain', 'pin', pin);
    refusal(state, {...input, lod: 1}, retain, 'near_required', 'input.lod');
    const pinned = accepted(state, input, retain);
    assert.equal(pinned.next.stream.near, true);
    assert.equal(pinned.next.stream.active.collision, 'local');
    assert.deepEqual(pinned.events, []);
    const release = contextFor(pinned.next, 'release', 'close');
    refusal(pinned.next, input, {...release, ...pin}, 'sector_in_use', 'context.' + field);
    const released = accepted(pinned.next, input, release);
    assert.deepEqual(effects(released), [['dispose', 'local']]);
    assert.equal(released.next.stream.resources, 0);
  }
});

test('graphics loss preserves collision until replacement and requires frame plus ground', () => {
  let state = copy(examples.positive.state);
  for (const step of examples.recovery) {
    const input = {...examples.initial.input, epoch: step.epoch};
    const context = contextFor(state, step.phase, step.id);
    for (const name of ['handle', 'frame', 'ground']) {
      if (Object.hasOwn(step, name)) context[name] = step[name];
    }
    const result = accepted(state, input, context);
    assert.equal(result.next.stream.status, step.status);
    assert.equal(result.next.stream.active.collision, step.collision);
    assert.equal(result.next.stream.control, step.control);
    assert.deepEqual(effects(result), step.effects);
    if (step.phase === 'lost' || step.phase === 'request') {
      assert.equal(result.next.stream.active.view, false);
      refusal(result.next, input, contextFor(result.next, 'present', 'too-soon', {frame: true, ground: true}), 'view_unavailable', 'context.phase');
    }
    state = copy(result.next);
  }
  assert.equal(state.stream.active.view, true);
  assert.equal(state.stream.active.epoch, 6);
  assert.equal(state.stream.resources, 1);
  const live = copy(examples.positive.state);
  const input = {...examples.initial.input, epoch: 6, bytes: 192};
  const pending = accepted(live, input, contextFor(live, 'request', 'prefetch'));
  assert.deepEqual(pending.next.stream.active, live.stream.active);
  assert.equal(pending.next.stream.control, true);
  assert.equal(pending.next.stream.cacheBytes, 128);
  const late = {...examples.invalid.context, expectedRevision: pending.next.revision};
  refusal(pending.next, examples.invalid.input, late, 'stale_epoch', 'input.epoch', ['next']);
  const replacement = accepted(pending.next, input, contextFor(pending.next, 'ready', 'finish', {handle: 'replacement', frame: false, ground: true}));
  assert.deepEqual(effects(replacement), [['bind', 'replacement'], ['dispose', 'local']]);
  assert.equal(replacement.next.stream.control, false);
});

test('fifty alternating crossings retain the opposite observer and account for every contract handle', () => {
  const boundary = examples.boundary;
  const initial = copy(examples.initial);
  const opened = accepted(initial.state, initial.input, initial.context);
  let state = opened.next;
  const bound = opened.events.map(event => event.handle);
  const disposed = [];
  let missing = 0;
  for (let index = 0; index < boundary.crossings; index++) {
    const inward = index % 2 === 1;
    const from = inward ? boundary.outside : boundary.inside;
    const to = inward ? boundary.inside : boundary.outside;
    assert.deepEqual(clip(from, to, initial.input.bounds), inward ? boundary.inwardClip : boundary.outwardClip);
    const consumers = inward ? initial.input.consumers : ['east'];
    const input = {...initial.input, consumers};
    const context = contextFor(state, 'retain', 'cross-' + index, {skippedInteractive: 0, mainThreadStalls: 0});
    const result = accepted(state, input, context);
    assert.deepEqual(result.events, []);
    state = result.next;
    assert.deepEqual(state.stream.consumers, consumers);
    assert.equal(state.stream.resources, 1);
    assert.equal(state.stream.visit.cacheBytes, 128);
    assert.equal(state.stream.visit.retainedObjects, 1);
    if (!state.stream.active?.view || state.stream.active.collision !== 'local') missing++;
  }
  const closed = accepted(state, {...initial.input, consumers: []}, contextFor(state, 'release', 'final'));
  disposed.push(...closed.events.map(event => event.handle));
  assert.deepEqual(effects(closed), [['dispose', 'local']]);
  assert.deepEqual(disposed, bound);
  assert.equal(missing, 0);
  assert.equal(closed.next.stream.visit.retainedObjects, 0);
  assert.equal(closed.next.stream.visit.cacheBytes, 0);
  assert.equal(closed.next.stream.journal.length, boundary.crossings + 2);
});

test('exact UTF-16 identity and independent fixture journeys survive reversed creation order', () => {
  const seeds = [examples.seedUnits, examples.otherSeedUnits].map(row => String.fromCharCode(...row));
  function journey(seed) {
    const initial = start(seed);
    const direction = seed.charCodeAt(0) % 2;
    const observer = examples.observers[direction];
    const extent = Math.abs(observer.at[0]) + seed.length;
    initial.input.bounds = [-extent, -8, extent, 8];
    initial.input.bytes += seed.length;
    initial.input.consumers = [observer.id];
    const opened = accepted(initial.state, initial.input, initial.context);
    const input = {...initial.input, consumers: []};
    const context = contextFor(opened.next, 'release', 'depart');
    const saved = JSON.stringify({state: opened.next, input, context});
    const first = call(opened.next, input, context);
    const restore = JSON.parse(saved);
    const result = accepted(restore.state, restore.input, restore.context);
    assert.deepEqual(result, first);
    assert.equal(result.next.stream.resources, 0);
    return {key: opened.next.planKey, owner: opened.next.stream.consumers, bounds: opened.next.stream.bounds, event: result.events[0], receipt: result.receipt};
  }
  const forward = seeds.map(journey);
  const backward = seeds.slice().reverse().map(journey).reverse();
  assert.deepEqual(backward, forward);
  assert.notEqual(forward[0].key, forward[1].key);
  assert.notDeepEqual(forward[0].owner, forward[1].owner);
  assert.notDeepEqual(forward[0].bounds, forward[1].bounds);
  assert.notEqual(forward[0].event.key, forward[1].event.key);
  for (const row of examples.utf16) {
    const seed = String.fromCharCode(...row);
    const {state, input, context} = copy(start(seed));
    const result = accepted(state, input, context);
    assert.deepEqual(units(JSON.parse(copy(result.next).planKey)[1]), row);
    assert.deepEqual(units(context.seed), row);
    assert.equal(result.next.planKey, world(seed));
  }
  for (const row of [[32, 97], [97, 32], [97, 10, 98], [97, 13, 98], []]) {
    const {state, input, context} = start(String.fromCharCode(...row));
    refusal(state, input, context, 'invalid_seed', 'context.seed');
  }
});

test('numeric limits, absent fields and damaged saves refuse without publishing effects', () => {
  const {state, input, context} = copy(examples.initial);
  const {minI32, maxI32, maxU32, maxLod} = examples.limits;
  const edge = [minI32, maxI32];
  const maximum = accepted(state, {...input, sector: edge, epoch: maxU32, bytes: maxU32}, {...context, target: edge});
  assert.equal(maximum.next.stream.cacheBytes, maxU32);
  assert.equal(maximum.next.stream.epoch, maxU32);
  for (const [patch, reason, field] of [
    [{sector: [minI32 - 1, 0]}, 'invalid_sector', 'input.sector[0]'],
    [{sector: [0, maxI32 + 1]}, 'invalid_sector', 'input.sector[1]'],
    [{bounds: [1, 0, 0, 0]}, 'invalid_bounds', 'input.bounds'],
    [{lod: maxLod + 1}, 'invalid_lod', 'input.lod'],
    [{epoch: maxU32 + 1}, 'invalid_epoch', 'input.epoch'],
    [{bytes: -1}, 'invalid_bytes', 'input.bytes'],
    [{consumers: ['east', 'east']}, 'duplicate_consumer', 'input.consumers[1]']
  ]) refusal(state, {...input, ...patch}, context, reason, field);
  const absent = copy(input);
  delete absent.bytes;
  refusal(state, absent, context, 'missing_field', 'input.bytes');
  const zero = accepted(state, {...input, bytes: 0, epoch: 0}, context);
  assert.equal(zero.next.stream.cacheBytes, 0);
  assert.equal(zero.next.stream.resources, 1);
  const overflow = {...state, revision: maxU32};
  refusal(overflow, input, {...context, expectedRevision: maxU32}, 'revision_overflow', 'state.revision', ['local']);
  const damaged = copy(examples.positive.state);
  damaged.stream.active.collision = 'other';
  refusal(damaged, examples.positive.input, examples.positive.context, 'invalid_state', 'state.stream.active');
  const counters = accepted(state, input, {...context, skippedInteractive: maxU32});
  refusal(counters.next, input, contextFor(counters.next, 'retain', 'overflow', {skippedInteractive: 1}), 'counter_overflow', 'state.stream.visit.skippedInteractive');
});
