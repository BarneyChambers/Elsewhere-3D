import {bindApplyCommand} from './bind.js'

// The caller owns one pending command. The returned view replaces its transient
// preview only. Inventory, the durable claim and unrelated controls stay with
// their existing owners. A retained claim can still receive a matching reply.
const action = (kind,label,extra = {}) => ({kind,label,...extra})
const refresh = () => action('resync_host','Refresh from the host')
const rejoin = () => action('rejoin','Rejoin the current session')
const reload = () => action('reload_matching_world','Reopen the matching world')
const review = () => action('review_request','Review the selection')

function inspect(revision) {
  return action('inspect_pack','Check the pack again',{command:'pack.inspect',revision})
}

// Read target data only after the owner has validated the store, grant and
// selection. An offer describes a new user choice, never an automatic send.
function packAction(result,input) {
  const {next,reason}=result
  const target=next.target.id===input.target ? next.target :
    next.otherTargets.find(item=>item.id===input.target)
  if (!target) return refresh()
  if (reason==='already_claimed' || reason==='not_eligible' || reason==='revision_overflow')
    return inspect(target.revision)
  if (reason==='wrong_cargo') return action('select_cargo','Choose an item in this pack')
  const grant=next.grants.find(item=>item.actor===input.actor)
  if (!grant) return refresh()
  const available=Math.min(grant.capacity,target.stock,input.payload.count)
  if (target.stock===0) return inspect(target.revision)
  if (grant.capacity===0) return action('make_room','Make room in your bag')
  if (target.revision===4294967295 || next.worldRevision===4294967295)
    return inspect(target.revision)
  if (available>0 && available<input.payload.count)
    return action('take_less','Take '+available+' instead',{count:available})
  return review()
}

function recovery(result,context) {
  const {reason,receipt}=result
  // A packet that did not settle the active request cannot supply a target,
  // amount, revision or prior receipt for a replacement command.
  if (result.ui==='keep') {
    if (receipt.recovery==='reload_matching_world') return reload()
    if (receipt.recovery==='rejoin') return rejoin()
    return refresh()
  }
  if (receipt.recovery==='reload_matching_world') return reload()
  if (receipt.recovery==='rejoin') return rejoin()
  switch (reason) {
    case 'id_conflict':
      return Object.hasOwn(receipt,'prior') ?
        action('review_receipt','Review the original pickup') :
        action('new_request','Start a new request')
    case 'stale_revision':
      return inspect(receipt.resync.revision)
    case 'capacity':
    case 'insufficient_stock':
    case 'already_claimed':
    case 'not_eligible':
    case 'revision_overflow':
    case 'wrong_cargo':
      return packAction(result,context.input)
    case 'wrong_actor':
    case 'wrong_payer':
    case 'wrong_owner':
    case 'wrong_mode':
    case 'role_conflict':
    case 'invalid_grant':
      return rejoin()
    case 'invalid_history':
    case 'invalid_target':
    case 'invalid_state':
    case 'invalid_clock':
    case 'invalid_context':
      return refresh()
    case 'wrong_target':
      return action('select_pack','Choose a nearby pack')
    case 'stale_tick':
      return action('refresh_selection','Refresh the selection and try again')
    default:
      return review()
  }
}

// Use the same local game, last confirmed store, frame packet and retained
// context as bindApplyCommand. Pass a null active session on disconnect.
// Only the connection owner may supply context.checkpoint. Never turn a
// preview, a transport acknowledgement or a retry into a second pickup.
export function unavailableApplyCommand(game,state,packet,context) {
  const result=bindApplyCommand(game,state,packet,context)
  const view={
    locked:false,
    preview:null,
    success:result.ok && result.events.length===1,
    action:result.ok ? null : recovery(result,context)
  }
  // A matching checkpoint may be a mutable save buffer. Detach it before
  // handing it to the client. Ordinary refusals retain the exact prior state.
  const next=result.next!==state && result.next===context?.checkpoint ?
    JSON.parse(JSON.stringify(result.next)) : result.next
  return {...result,next,view}
}
