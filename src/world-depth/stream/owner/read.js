import {schemaSetResidency} from './schema.js'

// Preview a command against the accepted sector. The caller publishes only
// through setResidency. In particular, a preview never owns a GPU handle or
// emits a bind, invalidation or disposal event.
function visitOf(stream) {
  if (!stream) return null
  const {number, skippedInteractive, mainThreadStalls, retainedObjects, cacheBytes} = stream.visit
  return {number, skippedInteractive, mainThreadStalls, retainedObjects, cacheBytes}
}

function acceptedBundle(stream) {
  const active = stream?.active
  if (!active) return null
  const {handle, collision, view, bounds, bytes, epoch, lod, teardown} = active
  return {handle, collision, view, bounds: bounds.slice(), bytes, epoch, lod, teardown}
}

// The schema validates the complete request before any fields are copied.
// Read only the six exchange fields, never a renderer's cached representation.
function requestOf(input) {
  return {
    sector: input.sector.slice(),
    bounds: input.bounds.slice(),
    lod: input.lod,
    consumers: input.consumers.slice(),
    epoch: input.epoch,
    bytes: input.bytes
  }
}

export function readSetResidency(state, input, context) {
  const result = schemaSetResidency(state, input, context)
  if (!result.ok) {
    const receipt = {field: result.receipt.field}
    if (result.receipt.discard) receipt.discard = result.receipt.discard.slice()
    return {ok: false, events: [], reason: result.reason, receipt}
  }

  // The accepted bundle may still own collision for a pending generation.
  // Inspect and replay return the accepted state, including any later visit.
  // Never reconstruct current gauges from a historical command receipt.
  const stream = state.stream
  const record = {
    planKey: state.planKey,
    revision: state.revision,
    input: requestOf(input),
    status: stream?.status ?? 'absent',
    near: stream?.near ?? false,
    control: stream?.control ?? false,
    active: acceptedBundle(stream),
    visit: visitOf(stream),
    proposedVisit: visitOf(result.next.stream)
  }
  return {ok: true, record, events: [], reason: null, receipt: {...result.receipt}}
}
