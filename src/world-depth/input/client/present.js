import {describeAction} from '../contract.js'
import {receiveDescribeAction} from './receive.js'

// The transport and the contract own validation, edge history and focus.
// Forward their one result. A view never creates an additional command.
function unavailable(result) {
  return {
    visible: false,
    available: false,
    status: 'denied',
    focus: result.next?.focus ?? null,
    reason: result.reason,
    field: result.receipt.field,
    text: result.reason,
    audio: null,
    panels: {}
  }
}

function prompt(result, context) {
  const {next, receipt} = result
  const {planKey, key, actor, edge, mode, binding, hint, cancel, cost, icon, audio, remainingMs} = receipt
  const accepted = Object.hasOwn(next.acceptedEdges ?? {}, edge)
  const current = next.activePrompt?.edge === edge && next.focus === actor
  const inspecting = context.phase === 'inspect'
  const exiting = context.phase === 'exit'
  const obsolete = !inspecting && !exiting && accepted && !current
  const guarded = context.layer !== 'world' || context.capture || context.remap !== 'ready'
  const visible = !exiting && !obsolete && !guarded
  const status = exiting ? 'closed' : obsolete ? 'replayed' : guarded ? 'hidden' :
    inspecting ? 'inspect' : remainingMs > 0 ? 'waiting' : 'active'
  const bindings = Object.hasOwn(next.bindings, key) ? [...next.bindings[key]] : []
  const available = visible && remainingMs === 0 && bindings.includes(binding)
  const panels = {}
  if (visible) {
    panels.keyboard = hint
    panels.map = hint
    panels.world = hint
    if (context.controller === true) panels.controller = hint
  }
  // Hint and icon are localisation and asset keys. Text remains usable when
  // colour, sound, animation and pointer lock are all unavailable.
  const timing = mode === 'assisted' ? ` (${remainingMs} ms remaining)` : ''
  const text = visible ? `${hint} · ${mode} ${bindings.join(' / ')}${timing} · ${cost} units · Cancel ${cancel}` : ''
  return {
    planKey, revision: next.revision, key, actor, role: context.role, edge,
    focus: next.focus, returnFocus: next.returnFocus ?? null,
    visible, available, status, label: hint, panels, bindings, binding,
    mode, remainingMs, cost, costUnit: 'activity', cancel, icon,
    audio: visible ? audio : null, text, settings: {...next.settings}
  }
}

// Context is the B01 envelope plus an optional controller capability flag.
// Only the local contract may validate an incoming reply. In particular a
// transport-supplied provider cannot replace the local owner.
export function presentDescribeAction(state, input, context) {
  const source = context !== null && typeof context === 'object' && !Array.isArray(context)
    ? {...context, describeAction} : context
  const result = receiveDescribeAction(state, input, source)
  const view = result.ok ? prompt(result, source) : unavailable(result)
  return {...result, view}
}
