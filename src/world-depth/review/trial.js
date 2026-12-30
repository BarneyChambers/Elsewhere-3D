// Raw observation only. A closed attempt, even a complete one, is not a
// hardware verdict. Caller supplies monotonic ms and actual target pixels.
// Keep the world key in the restricted record, never a public support export.
const freeze = Object.freeze
const accepted = freeze({ ok: true })
const refused = (reason, field) => freeze({ ok: false, reason, field })
const id = v => typeof v === 'string' && v.trim().length > 0
const count = v => Number.isSafeInteger(v) && v >= 0
const positive = v => Number.isFinite(v) && v > 0
const time = v => Number.isFinite(v) && v >= 0
const code = v => typeof v === 'string' && /^[a-z][a-z0-9_.-]{0,79}$/.test(v)
const commit = v => typeof v === 'string' && /^[a-f0-9]{40}$/.test(v)
const digest = v => typeof v === 'string' && /^[a-f0-9]{64}$/.test(v)
const record = v => v !== null && typeof v === 'object' && !Array.isArray(v) &&
  [Object.getPrototypeOf({}), null].includes(Object.getPrototypeOf(v))
const choice = (...keys) => v => keys.includes(v)
function data(object, key) {
  const d = Object.getOwnPropertyDescriptor(object, key)
  return d?.enumerable && Object.hasOwn(d, 'value') ? d.value : undefined
}
function list(values, valid) {
  if (!Array.isArray(values) || Reflect.ownKeys(values).length !== values.length + 1) return false
  for (let i = 0; i < values.length; i++) {
    if (!valid(data(values, i))) return false
  }
  return true
}
const pixels = pair => Array.isArray(pair) && pair.length === 2 &&
  list(pair, v => count(v) && v > 0)
const pairCopy = v => freeze([data(v, 0), data(v, 1)])
const headerFields = {
  runId: id, parentRunId: v => v === null || id(v), candidateId: id,
  gameCommit: commit, atlasCommit: commit, pin: commit, generatorId: digest,
  manifestDigest: digest, sourceDigest: digest, worldKey: id,
  mode: choice('explore', 'survival', 'horde'), apparatusId: id,
  browser: id, browserVersion: id, osBuild: id, driver: id, renderer: id,
  displayHz: v => v === null || positive(v), dpr: positive, viewport: pixels,
  preset: choice('Performance', 'Balanced', 'High'), route: id,
  repetition: v => count(v) && v > 0, adaptation: choice('fixed', 'adaptive'),
  startTick: count, controlsDigest: digest, clockOrigin: time,
  thermalStart: v => v === null || Number.isFinite(v)
}

function matchesWorld({ worldKey, generatorId }) {
  let parts
  try { parts = JSON.parse(worldKey) } catch { return false }
  const seed = Array.isArray(parts) && parts[1]
  return id(seed) && seed.length <= 80 && seed.trim() === seed && !/[\r\n]/.test(seed) &&
    worldKey === JSON.stringify([generatorId, seed, 'world', 1])
}

// Use the same exact world tuple as captureRun. Null temperature (degrees C)
// and refresh rate retain missing observations without inventing zeroes.
export function trialHeader(input) {
  if (!record(input)) return refused('invalid_header', 'header')
  const header = {}
  for (const [key, check] of Object.entries(headerFields)) {
    const value = data(input, key)
    if (!check(value)) return refused('invalid_header', 'header.' + key)
    header[key] = key === 'viewport' ? pairCopy(value) : value
  }
  if (Reflect.ownKeys(input).length !== Object.keys(headerFields).length) {
    return refused('unexpected_field', 'header')
  }
  if (header.atlasCommit !== header.pin) return refused('pin_mismatch', 'header.pin')
  if (header.parentRunId === header.runId) return refused('invalid_parent', 'header.parentRunId')
  if (!matchesWorld(header)) return refused('wrong_world', 'header.worldKey')
  return freeze({ ok: true, header: freeze(header) })
}

// Sparse counters are separate from the numeric stream. A missing reading
// must remain distinguishable from a sampled zero. Only admit named numbers
// and activity IDs here. Never copy a whole player or rendering object.
function counts(v) {
  if (!record(v)) return null
  const pairs = []
  for (const key of Reflect.ownKeys(v)) {
    const value = data(v, key)
    if (typeof key !== 'string' || !/^[a-zA-Z][a-zA-Z0-9_.-]*$/.test(key) || !count(value)) return null
    pairs.push([key, value])
  }
  return freeze(Object.fromEntries(pairs))
}
function readings(v) {
  if (!record(v)) return null
  const row = {}
  for (const name of Reflect.ownKeys(v)) {
    const value = data(v, name)
    if (name === 'privateBytes' || name === 'omissions' || name === 'occupancy') {
      row[name] = counts(value)
      if (!row[name]) return null
    } else if (name === 'activityIds') {
      if (!list(value, id)) return null
      row[name] = freeze(Array.from({ length: value.length }, (_, i) => data(value, i)))
    } else if (name === 'pendingSectors' && count(value)) row[name] = value
    else if (name === 'readyDistanceM' && time(value)) row[name] = value
    else return null
  }
  return freeze(row)
}

const chunkSize = 512
function columns() {
  return { index: [], stampMs: [], intervalMs: [], worldWidth: [], worldHeight: [],
    uiWidth: [], uiHeight: [] }
}
function seal(columns) {
  for (const values of Object.values(columns)) freeze(values)
  return freeze(columns)
}

// The caller owns the clock. Supply each completed interval once, using
// zero-based contiguous frame indices. Report external interruptions via
// note(stampMs, kind) and call close(reason) even on a script exception.
// Refusals record the next expected index without entering the timing data.
export function makeTrial(input) {
  const owner = trialHeader(input)
  if (!owner.ok) return owner
  const { header } = owner
  const chunks = [], samples = [], diagnostics = []
  let block, terminal, size = 0, lastFrame = -1, lastTime = -1, refusals = 0

  function reject(reason, field) {
    const error = refused(reason, field)
    if (!terminal) {
      diagnostics.push(freeze({ index: size, reason, field }))
      refusals++
    }
    return error
  }

  function append(frame) {
    if (terminal) return refused('trial_closed', 'frame')
    if (!record(frame)) return reject('invalid_frame', 'frame')
    const index = data(frame, 'index')
    if (!count(index)) return reject('invalid_index', 'frame.index')
    if (index !== size) return reject(index < size ? 'repeated_frame' : 'missing_frame', 'frame.index')
    const stampMs = data(frame, 'stampMs')
    if (!time(stampMs)) return reject('invalid_timestamp', 'frame.stampMs')
    if (stampMs <= lastFrame || stampMs < lastTime) return reject('time_order', 'frame.stampMs')
    const intervalMs = data(frame, 'intervalMs')
    if (!positive(intervalMs)) return reject('invalid_interval', 'frame.intervalMs')
    const world = data(frame, 'world'), ui = data(frame, 'ui')
    if (!pixels(world)) return reject('invalid_size', 'frame.world')
    if (!pixels(ui)) return reject('invalid_size', 'frame.ui')
    const sampled = Object.hasOwn(frame, 'counters')
    if (Reflect.ownKeys(frame).length !== (sampled ? 6 : 5)) {
      return reject('unexpected_field', 'frame')
    }
    const counters = sampled && readings(data(frame, 'counters'))
    if (sampled && !counters) return reject('invalid_counters', 'frame.counters')

    // Publish a complete row only after the last check. Packed JS number
    // arrays preserve binary64 and freeze directly into the JSON record.
    if (!block) block = columns()
    block.index.push(index)
    block.stampMs.push(stampMs)
    block.intervalMs.push(intervalMs)
    block.worldWidth.push(world[0])
    block.worldHeight.push(world[1])
    block.uiWidth.push(ui[0])
    block.uiHeight.push(ui[1])
    if (sampled) samples.push(freeze({ index, counters }))
    size++
    lastTime = lastFrame = stampMs
    if (block.index.length === chunkSize) {
      chunks.push(seal(block))
      block = null
    }
    return accepted
  }

  function note(stampMs, kind) {
    if (terminal) return refused('trial_closed', 'note')
    if (!time(stampMs)) return reject('invalid_timestamp', 'note.stampMs')
    if (stampMs < lastTime) return reject('time_order', 'note.stampMs')
    if (!code(kind)) return reject('invalid_event', 'note.kind')
    diagnostics.push(freeze({ index: size, stampMs, kind }))
    lastTime = stampMs
    return accepted
  }

  function close(reason) {
    if (terminal) return reason === terminal.closeReason ? terminal : refused('trial_closed', 'close.reason')
    if (!code(reason)) return reject('invalid_reason', 'close.reason')
    if (block) chunks.push(seal(block))
    const counts = { frames: size, chunks: chunks.length, samples: samples.length,
      notes: diagnostics.length - refusals, refusals }
    terminal = freeze({ format: 'elsewhere.trial/1', header, closeReason: reason,
      counts: freeze(counts), chunks: freeze(chunks), samples: freeze(samples),
      diagnostics: freeze(diagnostics) })
    return terminal
  }
  return freeze({ ok: true, header, append, note, close, get frameCount() { return size } })
}
