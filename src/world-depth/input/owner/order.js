import {evaluateDescribeAction} from './evaluate.js'
import {schemaDescribeAction} from './schema.js'

// Roles are unique within a validated candidate list. Exact JS string order
// therefore resolves every distance tie without a draw or an insertion index.
function compareFocus(a, b) {
  if (a.priority !== b.priority) return a.priority > b.priority ? -1 : 1
  if (a.distance2 !== b.distance2) return a.distance2 < b.distance2 ? -1 : 1
  if (a.role === b.role) return 0
  return a.role < b.role ? -1 : 1
}

export function orderDescribeAction(state, input, context) {
  // Check the complete original list before filtering. Invalid or duplicate
  // roles on ineligible records must still invalidate the request. The schema
  // check is pure, so no event or state from this check is published.
  const checked = schemaDescribeAction(state, input, context)
  if (!checked.ok && checked.reason !== 'focus_changed') {
    if (checked.next === state) return checked
    return evaluateDescribeAction(state, input, context)
  }
  // Exit and delivered edges belong to the saved prompt, even if the target
  // has moved, disappeared or been replaced since the original press.
  if (context.phase === 'exit' || (context.phase === 'press' &&
      Object.hasOwn(state.acceptedEdges ?? {}, context.edge))) {
    return evaluateDescribeAction(state, input, context)
  }
  const candidates = context.candidates.filter(candidate => candidate.eligible)
  candidates.sort(compareFocus)
  // Keep the requested actor intact. A stale selection must be refused, never
  // redirected to a different actor with the same action and physical key.
  return evaluateDescribeAction(state, input, {...context, candidates})
}
