import {refuseCaptureRun} from './refuse.js'

// Inspect the exact decoded measurement. The owner checks the manifest,
// counters, aggregate overflow, grant and saved receipts before this scan.
// A read never reserves capacity or replaces a slow or omitted frame.
export function limitsCaptureRun(state, input, context) {
  const checked = refuseCaptureRun(state, input, context)
  if (!checked.ok) return checked

  const {seed, samples} = checked.input
  let peakMemoryBytes = 0
  let shortestFrameUs = Number.MAX_SAFE_INTEGER
  let longestFrameUs = 0
  for (const sample of samples) {
    peakMemoryBytes = Math.max(peakMemoryBytes, sample.memoryBytes)
    // Large valid frame lists must not become function argument lists.
    for (const duration of sample.frameUs) {
      shortestFrameUs = Math.min(shortestFrameUs, duration)
      longestFrameUs = Math.max(longestFrameUs, duration)
    }
  }

  const limits = Object.freeze({
    seedUnits: seed.length,
    remainingSeedUnits: 80 - seed.length,
    sampleCount: samples.length,
    shortestFrameUs,
    longestFrameUs,
    peakMemoryBytes
  })
  return Object.freeze({...checked, limits})
}
