import {limitsCaptureRun} from './limits.js'

// One rolling eight-frame window per inspection. The byte ledger covers only
// the backing store owned by this adapter. The accepted measurement, history,
// frozen result and upstream validation work are outside that scratch scope.
const windowSize = 8

function ledger(buffers, releases) {
  let bytes = 0
  for (const buffer of buffers) bytes += buffer.byteLength
  return Object.freeze({handles: releases.length, records: buffers.length, bytes})
}

function acquire(buffers, releases) {
  const window = Uint8Array.of(0, 0, 0, 0, 0, 0, 0, 0)
  buffers.push(window)
  releases.push(() => {
    window.fill(0)
    buffers.pop()
  })
  return window
}

// The schema has already checked every descriptor and ruled out cycles.
// A shallow freeze alone cannot protect a mutable frame list or trace edge.
function immutable(value) {
  if (value === null || typeof value !== 'object') return true
  if (!Object.isFrozen(value)) return false
  if (Array.isArray(value)) {
    for (const item of value) {
      if (!immutable(item)) return false
    }
  } else {
    for (const key of Object.keys(value)) {
      if (!immutable(value[key])) return false
    }
  }
  return true
}

// Reuse previously published data only after validating this exact request.
// Mutable branches use the owner's independent, deeply frozen snapshot.
function durableInput(input, snapshot) {
  if (immutable(input)) return input
  const pair = immutable(input.pair) ? input.pair : snapshot.pair
  const settings = immutable(input.settings) ? input.settings : snapshot.settings
  const samples = immutable(input.samples) ? input.samples : snapshot.samples
  if (pair === snapshot.pair && settings === snapshot.settings && samples === snapshot.samples) {
    return snapshot
  }
  return Object.freeze({...snapshot, pair, settings, samples})
}

function analyse(input) {
  const buffers = []
  const releases = []
  const before = ledger(buffers, releases)
  const frameBudgetUs = Math.floor(1000000 / input.settings.hardware.displayHz)
  let peak
  let index = 0
  let lateFrames = 0
  let inWindow = 0
  let maxLateInWindow = 0
  try {
    const window = acquire(buffers, releases)
    peak = ledger(buffers, releases)
    // Keep the window across sample boundaries. Setup and loading have no
    // frame slots. Preserve every original duration, including slow frames.
    for (const sample of input.samples) {
      for (const duration of sample.frameUs) {
        const late = duration > frameBudgetUs ? 1 : 0
        inWindow += late - window[index]
        window[index] = late
        index = (index + 1) % windowSize
        lateFrames += late
        maxLateInWindow = Math.max(maxLateInWindow, inWindow)
      }
    }
  } finally {
    while (releases.length) releases.pop()()
  }
  const after = ledger(buffers, releases)
  return Object.freeze({windowSize, frameBudgetUs, lateFrames, maxLateInWindow,
    before, peak, after})
}

// Inspection never publishes or reserves a run. The validated receipt belongs
// to the contract, including the original action history on a restored retry.
// Only the input snapshot participates in immutable subrecord reuse.
export function allocationCaptureRun(state, input, context) {
  const checked = limitsCaptureRun(state, input, context)
  if (!checked.ok) return checked
  const durable = durableInput(input, checked.input)
  const allocation = analyse(checked.input)
  return Object.freeze({...checked, input: durable, allocation})
}
