import { readRestoreLedger } from './read.js'

// No export was supplied. Do not treat an empty object, a malformed record
// or a denied request as absence. The read owner retains the precise field
// and recovery instructions for every supplied envelope.
const absent = Object.freeze({field: 'input', recovery: 'preserve_original'})

export function refuseRestoreLedger(state, input, context) {
  if (input === undefined || input === null) {
    return {ok: false, next: state, events: [], reason: 'missing_input', receipt: absent}
  }

  // Keep the contract receipt intact, including the published sequence on a
  // gap and the retained slot on corruption. Only a successful proposal may
  // advance the marker. Publication remains with the caller.
  const result = readRestoreLedger(state, input, context)
  if (result.ok) return result
  return {ok: false, next: state, events: [], reason: result.reason, receipt: result.receipt}
}
