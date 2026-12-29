import {receiveApplyCommand} from './receive.js'

// Only these host responses establish the target, grant and history needed
// to show inventory. Earlier authority failures must not expose a pack.
const targetRefusals = [
  'stale_revision','stale_tick','wrong_cargo','not_eligible','already_claimed',
  'insufficient_stock','capacity','revision_overflow'
]

function committedPack(result,context) {
  if (result.ui !== 'clear') return null
  const {next,receipt,reason} = result
  const prior = reason === 'id_conflict' ? receipt.prior : null
  if (!result.ok && !prior && !targetRefusals.includes(reason)) return null

  // A changed request can name a different target. Show the original
  // transfer only when the current binding still names that same pack.
  const {input,authority} = context
  const id = result.ok ? receipt.target : prior ? prior.target : input.target
  if (id !== authority.binding.entity || id !== input.target) return null
  const target = next.target.id === id ? next.target : next.otherTargets.find(item => item.id === id)
  const grant = next.grants.find(item => item.connection === authority.connection)
  if (!target || !grant) return null

  // Availability is for a fresh one-item take at the current revision.
  // A replay's receipt can be older than the current inventory.
  const available = grant.eligible && grant.capacity > 0 && target.stock > 0 &&
    (target.holder === null || target.holder === grant.actor) &&
    target.revision < 4294967295 && next.worldRevision < 4294967295
  return {
    world:next.world,worldRevision:next.worldRevision,target:target.id,
    role:target.role,siteId:target.siteId,source:target.source,cargo:target.cargo,
    unit:'item',remaining:target.stock,revision:target.revision,holder:target.holder,
    capacity:grant.capacity,available
  }
}

function statusOf(result) {
  if (result.ui === 'keep') return 'pending'
  if (result.ui === 'reset') return result.reason === 'not_connected' ? 'disconnected' : 'session_changed'
  if (!result.ok) return 'refused'
  return result.receipt.kind === 'pack.inspect' ? 'inspected' : 'committed'
}

function description(status,result,pack) {
  const {receipt,reason} = result
  let message
  if (status === 'committed') message = receipt.actor + ' took ' + receipt.count + ' × ' + receipt.cargo + '.'
  else if (status === 'inspected') message = 'Pack inspected.'
  else if (status === 'disconnected') message = 'Disconnected. Rejoin to refresh the pack.'
  else if (status === 'session_changed') message = 'Session changed. Previous request dismissed.'
  else if (status === 'pending') message = 'Awaiting confirmation (' + reason + ').'
  else message = 'Request refused (' + reason + ').'
  if (!pack) return message
  return message + ' ' + pack.remaining + ' × ' + pack.cargo + ' remaining. ' +
    (pack.available ? 'Take available.' : 'Take unavailable.')
}

// Same arguments as receiveApplyCommand. The caller retains its committed
// store and applies ui only to the locally pending request. This read-only
// view never publishes the host's event or applies a second inventory delta.
// Render text as plain text. Receipt preserves the original transfer even
// when an authenticated reconnect checkpoint has advanced beyond it.
export function presentApplyCommand(state,packet,context) {
  const result = receiveApplyCommand(state,packet,context)
  const status = statusOf(result)
  const pack = committedPack(result,context)
  return {
    ok:result.ok,reason:result.reason,receipt:result.receipt,events:[],
    ui:result.ui,pending:result.ui === 'keep',status,pack,
    text:description(status,result,pack)
  }
}
