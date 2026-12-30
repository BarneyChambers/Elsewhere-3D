import {intentDescribeAction} from './intent.js'

// A single localisation key serves every connected surface. The primary
// consumer alone owns dispatch, world events and sound. Read preferences
// from next.action.settings so changing panels never resets them.
function cue(receipt, role, revision, keys, controller) {
  const {planKey, edge, key, actor, hint, binding, mode, remainingMs, icon, cancel, cost} = receipt
  const panels = {keyboard: hint, map: hint, world: hint}
  if (controller === true) panels.controller = hint
  return Object.freeze({
    planKey, revision, role, edge, key, actor, binding,
    bindings: Object.freeze(keys.slice()), mode, remainingMs, icon, cancel, cost,
    panels: Object.freeze(panels)
  })
}

// A refusal can close the prompt without changing its committed revision.
// Keep that value available for reconciliation, but never make it interactive.
// An exit advances the revision and removes the value, even after reload.
// Do not use journal order to break a tie in a damaged save.
function retained(next, controller) {
  const {action, completed} = next
  let current = null
  for (const entry of completed) {
    if (entry.request.revision !== action.revision - 1) continue
    if (current) return null
    current = entry
  }
  if (!current || current.request.phase !== 'press') return null
  const {request, receipt} = current
  if (action.activePrompt && action.activePrompt.edge !== request.edge) return null
  return cue(receipt, request.role, action.revision, request.input.bindings, controller)
}

/**
 * Use the primary journal and reply envelope unchanged. Persist next, never
 * view. Apply next.action.focus on denial as well as exit. Controller support
 * belongs to the current display, independently of the saved request.
 * Only an inspection, a live countdown or a newly accepted press can open
 * the secondary surface. A late acknowledgment cannot reopen an old prompt.
 */
export function secondaryDescribeAction(state, input, context, controller = false) {
  const result = intentDescribeAction(state, input, context)
  const {next, receipt} = result
  if (result.reason === 'invalid_state') return {...result, view: null, visible: false}
  if (result.ok && (context.phase === 'inspect' || receipt.remainingMs > 0)) {
    const view = cue(receipt, context.role, next.action.revision, input.bindings, controller)
    return {...result, view, visible: true}
  }
  // For a published event use the same validated completion as a later
  // reload. In particular, do not source display order from a rejected edit.
  const view = retained(next, controller)
  const visible = result.ok && result.events.length === 1 && view !== null &&
    view.edge === result.events[0].edge
  return {...result, view, visible}
}
