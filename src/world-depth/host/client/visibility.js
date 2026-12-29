import {unavailableApplyCommand} from './unavailable.js'

// This is the last presentation boundary, inside the trusted consumer. The
// connection owner supplies reader independently of the inbound packet. Never
// send the arguments or the intermediate owner result to a display client.
// Each response replaces one local preview. Only shared may be copied to a
// group already authorised to see this selected pack. No host store or event
// stream is part of this interface.
const base = Object.getPrototypeOf({})
const id = value => typeof value === 'string' && value.length > 0
const uint = value => Number.isInteger(value) && value >= 0 && value <= 4294967295

function own(value,key) {
  if (!value || typeof value !== 'object') return undefined
  const field = Object.getOwnPropertyDescriptor(value,key)
  return field?.enumerable && Object.hasOwn(field,'value') ? field.value : undefined
}

function record(value,keys) {
  return value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === base &&
    Reflect.ownKeys(value).length === keys.length && keys.every(key => own(value,key) !== undefined)
}

function validSession(value) {
  return record(value,['connection','generation','invite']) && id(value.connection) &&
    uint(value.generation) && (value.invite === null || id(value.invite))
}

function sameSession(left,right) {
  return validSession(left) && validSession(right) && left.connection === right.connection &&
    left.generation === right.generation && left.invite === right.invite
}

// Do not use a packet, a seat label alone or a successful receipt to select
// the audience. A replacement session may discard a preview, but may not read
// the old session's decision. A disconnected seat can only clear its own UI.
function audience(game,state,context,reader) {
  if (!record(reader,['world','actor','payer','owner','epoch','session']) ||
      !['world','actor','payer','owner'].every(key => id(reader[key])) ||
      !uint(reader.epoch) || !validSession(reader.session)) return false
  const authority = own(context,'authority')
  const input = own(context,'input')
  const mode = own(state,'mode')
  if (reader.world !== own(state,'world') || reader.world !== own(input,'world') ||
      reader.owner !== own(state,'owner') || reader.epoch !== own(state,'epoch') ||
      reader.actor !== own(input,'actor') || reader.payer !== own(own(input,'payload'),'payer') ||
      own(authority,'mode') !== mode || own(authority,'connection') !== reader.session.connection ||
      !['actor','payer','owner','epoch'].every(key => reader[key] === own(authority,key))) return false
  if (mode === 'trusted-host') {
    if (own(game,'serverReplica') !== true || own(game,'roadSeat') !== reader.actor ||
        !id(reader.session.invite)) return false
  } else if (mode !== 'solo' || reader.session.invite !== null) return false
  const active = own(context,'session')
  const pending = own(context,'pending')
  if (!validSession(pending) || pending.connection !== reader.session.connection ||
      !sameSession(reader.session,active === null ? pending : active)) return false
  const binding = own(authority,'binding')
  const role = own(binding,'role')
  if (!id(role) || own(binding,'planKey') !== reader.world ||
      !id(own(input,'target')) || own(binding,'entity') !== own(input,'target')) return false
  const grants = own(state,'grants')
  if (!Array.isArray(grants)) return false
  let found = false
  for (let index = 0; index < grants.length; index++) {
    const grant = own(grants,index)
    if (own(grant,'connection') !== reader.session.connection && own(grant,'actor') !== reader.actor) continue
    if (found || own(grant,'connection') !== reader.session.connection ||
        own(grant,'actor') !== reader.actor || own(grant,'payer') !== reader.payer) return false
    const roles = own(grant,'roles')
    if (!Array.isArray(roles)) return false
    for (let i = 0; i < roles.length; i++) {
      if (own(roles,i) === role) found = true
    }
    if (!found) return false
  }
  return found
}

function local(ui,success,action) {
  return {ui,pending:ui === 'keep',locked:false,preview:null,success,action}
}

function refusal(reason,field,recovery,ui,action) {
  return {ok:false,events:[],reason,receipt:{field,recovery},shared:null,owner:null,
    local:local(ui,false,action)}
}

const rejoin = () => ({kind:'rejoin',label:'Rejoin the current session'})
const refresh = () => ({kind:'resync_host',label:'Refresh from the host'})
const denied = () => refusal('not_authorized','reader','rejoin','reset',rejoin())

// The receiver owns packet validation. Collapse internal paths, grant data,
// history errors and diagnostic values into a single recovery instruction.
function unsettled(result) {
  if (result.reason === 'not_connected' && result.ui === 'reset')
    return refusal('not_connected','context.session','rejoin','reset',rejoin())
  if (result.reason === 'session_changed' && result.ui === 'reset')
    return refusal('session_changed','context.pending','rejoin','reset',rejoin())
  if (result.reason === 'session_conflict' && result.ui === 'keep')
    return refusal('session_conflict','packet.session','rejoin','keep',rejoin())
  if (result.receipt.recovery === 'reload_matching_world')
    return refusal('world_conflict','world','reload_matching_world',result.ui,
      {kind:'reload_matching_world',label:'Reopen the matching world'})
  if (result.ui === 'reset') return denied()
  return refusal('unverified_reply','packet','resync_host','keep',refresh())
}

// Copy only the closed set of display fields. Even when a future owner adds
// information to the recovery object it cannot travel through this adapter.
function recovery(action) {
  if (!action) return null
  const {kind,label} = action
  if (kind === 'take_less') return {kind,label,count:action.count}
  if (kind === 'inspect_pack') return {kind,label,command:'pack.inspect',revision:action.revision}
  if (['make_room','review_receipt','new_request','select_cargo','review_request',
    'refresh_selection','select_pack','rejoin','resync_host','reload_matching_world'].includes(kind))
    return {kind,label}
  return refresh()
}

function settledRefusal(result) {
  const {reason,receipt,view} = result
  const action = recovery(view.action)
  if (reason === 'stale_revision') {
    const response = refusal(reason,'input.revision','resync_target','clear',action)
    // This revision is scoped to the retained selection. Never copy the
    // holder, raw entity key, position, stock or world key from resync.
    response.receipt.resync = {revision:receipt.resync.revision}
    response.shared = {revision:receipt.resync.revision}
    return response
  }
  if (reason === 'id_conflict')
    return refusal(reason,'input.id','correct_request','clear',action)
  if (reason === 'capacity' || reason === 'insufficient_stock')
    return refusal(reason,'input.payload.count','correct_request','clear',action)
  if (reason === 'already_claimed' || reason === 'not_eligible' || reason === 'revision_overflow')
    return refusal(reason,'input.target','correct_request','clear',action)
  if (reason === 'wrong_cargo')
    return refusal(reason,'input.payload.cargo','correct_request','clear',action)
  if (reason === 'stale_tick')
    return refusal(reason,'input.tick','correct_request','clear',action)
  if (reason === 'wrong_target')
    return refusal(reason,'input.target','correct_request','clear',action)
  if (['invalid_command','invalid_payload','invalid_revision','invalid_tick','unknown_kind'].includes(reason))
    return refusal(reason,'input','correct_request','clear',action)
  if (['wrong_actor','wrong_payer','wrong_owner','wrong_epoch','wrong_mode','not_connected',
    'role_conflict','invalid_grant'].includes(reason)) return denied()
  if (reason === 'world_conflict') return unsettled(result)
  return refusal('unavailable','command','resync_host','clear',refresh())
}

// A receipt describes the original decision. The shared revision describes
// the current selected pack, which can have advanced since that decision.
// Inventory publication remains exclusively with the existing host owner.
export function visibilityApplyCommand(game,state,packet,context,reader) {
  if (!audience(game,state,context,reader)) return denied()
  const result = unavailableApplyCommand(game,state,packet,context)
  if (result.ui !== 'clear') return unsettled(result)
  if (!result.ok) return settledRefusal(result)
  const r = result.receipt
  const target = result.next.target.id === r.target ? result.next.target :
    result.next.otherTargets.find(item => item.id === r.target)
  if (!target || r.actor !== reader.actor || r.payer !== reader.payer || r.world !== reader.world ||
      r.target !== context.input.target || r.id !== context.input.id) return denied()
  const receipt = {id:r.id,kind:r.kind,tick:r.tick,version:r.version}
  const owner = r.kind === 'pack.take' ? {cargo:r.cargo,count:r.count} : {cargo:r.cargo,remaining:r.remaining}
  return {ok:true,events:[],reason:null,receipt,shared:{revision:target.revision},owner,
    local:local('clear',result.view.success,null)}
}
