import {intentSetResidency} from './intent.js'

// The display list and collision reader share a sector row. Its identity
// survives a handle swap. During a replacement the accepted active bundle
// still owns the old bounds, detail, view and collision. Never substitute
// the pending generation's geometry or the transport receipt for that row.
function sectorRow(state) {
  const stream = state.stream
  if (!stream) return null
  const {
    sector, epoch, status, active, binding, consumers, interactions, approaches,
    frame, ground, control, resources, cacheBytes, visit
  } = stream
  const row = {
    id: JSON.stringify([state.planKey, sector]),
    revision: state.revision,
    sector, epoch, status, active, binding, consumers, interactions, approaches,
    frame, ground, control, resources, cacheBytes, visit
  }
  // A display packet can outlive its save and be edited by its recipient.
  // Keep the journal, outbox and effect keys exclusively on the host side.
  return JSON.parse(JSON.stringify(row))
}

// Only the primary adapter interprets requests, checks replies and emits
// effects. A queued request, refusal or historical retry leaves the currently
// published row intact. On a refusal the caller keeps its previous display.
// A released row has no active bundle and can be removed from the display.
export function secondarySetResidency(state, input, context) {
  const result = intentSetResidency(state, input, context)
  // A malformed snapshot may contain accessors or cycles. Do not inspect it
  // again after the primary adapter rejects its data tree.
  if (!result.ok && result.reason === 'invalid_state' && result.receipt.field === 'state') {
    return {...result, secondary: null}
  }
  return {...result, secondary: sectorRow(result.next)}
}
