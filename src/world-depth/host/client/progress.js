import {visibilityApplyCommand} from './visibility.js'

// One cursor per selected control, kept privately by the trusted consumer.
// Only display crosses the presentation boundary. A discarded reply has no
// display and must leave the existing presentation in place. The caller owns
// the monotone submission sequence, independently of simulation and UI ticks.
const base = Object.getPrototypeOf({})
const uint = n => Number.isInteger(n) && n >= 0 && n <= 4294967295
const id = x => typeof x === 'string' && x.length > 0
const phases = ['idle','pending','resolved','rejected','superseded']
const operations = ['idle','submit','reply','session','cosmetic']
const cursorKeys = ['status','sequence','scope','request','worldRevision','revision','generation','frame','boundary']

function own(value,key) {
  if (!value || typeof value !== 'object') return undefined
  const d = Object.getOwnPropertyDescriptor(value,key)
  return d?.enumerable && Object.hasOwn(d,'value') ? d.value : undefined
}

function record(value,keys) {
  return value !== null && typeof value === 'object' && Object.getPrototypeOf(value) === base &&
    Reflect.ownKeys(value).length === keys.length && keys.every(key => own(value,key) !== undefined)
}

function validSession(value) {
  return record(value,['connection','generation','invite']) && id(value.connection) &&
    uint(value.generation) && (value.invite === null || id(value.invite))
}

function sameSession(a,b) {
  return validSession(a) && validSession(b) && a.connection === b.connection &&
    a.generation === b.generation && a.invite === b.invite
}

function sessionCopy(session) {
  const {connection,generation,invite} = session
  return {connection,generation,invite}
}

function validCursor(value) {
  if (value === null) return true
  if (!record(value,cursorKeys) || !phases.includes(value.status) || !uint(value.sequence) ||
      !uint(value.worldRevision) || !uint(value.revision) || !uint(value.generation) ||
      !(value.frame === null || uint(value.frame))) return false
  if (value.status === 'idle') return value.scope === null && value.request === null &&
    value.sequence === 0 && value.worldRevision === 0 && value.revision === 0 &&
    value.generation === 0 && value.frame === null && value.boundary === null
  if (value.sequence === 0 || !id(value.scope) || !id(value.request)) return false
  if (value.status !== 'pending' && value.frame !== null) return false
  if (value.boundary === null) return value.status === 'superseded'
  return validSession(value.boundary) && value.boundary.generation === value.generation
}

function empty() {
  return {status:'idle',sequence:0,scope:null,request:null,worldRevision:0,revision:0,
    generation:0,frame:null,boundary:null}
}

function neutral(pending) {
  return {ok:true,events:[],reason:null,receipt:null,shared:null,owner:null,
    local:{ui:pending ? 'keep' : 'clear',pending,locked:false,preview:null,success:false,action:null}}
}

function output(cursor,display,paint=true,discarded=false) {
  return {status:cursor?.status ?? 'idle',cursor,display,paint,discarded}
}

function discard(cursor) {
  return output(cursor,null,false,true)
}

function invalid(cursor,field) {
  const display = neutral(cursor?.status === 'pending')
  display.ok = false
  display.reason = 'invalid_progress'
  display.receipt = {field,recovery:'resync_host'}
  return output(cursor,display,false,true)
}

// These strings are private comparison keys, never transport identifiers.
// Serialize only verified primitive fields in a fixed order. In particular,
// cargo, amount, payer and expected revision cannot be replaced on receipt.
function selection(state,context,reader) {
  const input = own(context,'input')
  const payload = own(input,'payload')
  const authority = own(context,'authority')
  const binding = own(authority,'binding')
  const pending = own(context,'pending')
  if (!validSession(pending) || !record(input,['id','actor','world','kind','target','revision','tick','payload']) ||
      !record(payload,['payer','cargo','count']) || !record(binding,['schema','planKey','role','entity','siteId']) ||
      !['id','actor','world','target'].every(key => id(input[key])) ||
      !['pack.take','pack.inspect'].includes(input.kind) || !uint(input.revision) ||
      !id(payload.payer) || !id(payload.cargo) || !uint(payload.count) ||
      payload.count < 1 || payload.count > 10000 || !uint(own(state,'worldRevision')) ||
      !id(binding.siteId) || binding.schema !== 1 || !id(binding.role)) return null
  const tick = input.tick
  if (!(Number.isSafeInteger(tick) && tick >= 0 || typeof tick === 'string' &&
      /^[1-9][0-9]{15,19}$/.test(tick) && BigInt(tick) > 9007199254740991n &&
      BigInt(tick) <= 18446744073709551615n)) return null
  const target = own(state,'target')
  let selected = own(target,'id') === input.target ? target : null
  const others = own(state,'otherTargets')
  if (!Array.isArray(others)) return null
  for (let index = 0; index < others.length; index++) {
    const item = own(others,index)
    if (own(item,'id') === input.target) {
      if (selected) return null
      selected = item
    }
  }
  const revision = own(selected,'revision')
  if (!uint(revision) || binding.role !== own(selected,'role') || binding.siteId !== own(selected,'siteId'))
    return null
  const scope = JSON.stringify([reader.world,reader.actor,reader.payer,reader.owner,reader.epoch,
    own(state,'mode'),pending.connection,input.target,binding.role,binding.siteId])
  const request = JSON.stringify([input.id,input.actor,input.world,input.kind,input.target,input.revision,
    payload.payer,payload.cargo,payload.count,tick,pending.generation,pending.invite])
  return {scope,request,revision,generation:pending.generation,worldRevision:state.worldRevision,
    boundary:sessionCopy(pending)}
}

// A null packet exercises the existing audience, game identity and session
// checks without manufacturing a host decision. The expected unverified
// packet is used only as a permission check for a local pending indication.
function permission(game,state,context,reader) {
  return visibilityApplyCommand(game,state,null,context,reader)
}

// The generation is a high-water mark independent of submission sequence.
// A null boundary closes that generation, including at the u32 maximum.
// Otherwise only the retained connection and invite can use that generation.
function admits(previous,current) {
  if (current.generation !== previous.generation) return current.generation > previous.generation
  return sameSession(previous.boundary,current.boundary)
}

function supersede(previous,display,active) {
  if (active !== null && (!validSession(active) || active.generation < previous.generation ||
      active.generation === previous.generation && previous.boundary === null))
    return discard(previous)
  const boundary = active === null ? null : sessionCopy(active)
  const generation = boundary === null ? previous.generation : boundary.generation
  return output({...previous,status:'superseded',frame:null,generation,boundary},display)
}

// Resolution, refusal and replacement end the outstanding decision. The
// connection owner still has to retire the session before another submission.
// It supplies the last accepted boundary in pending and the newly observed
// session in session. Keep the old request and revision watermarks intact.
function followSession(previous,state,context,reader,gate) {
  if (gate.reason === 'not_authorized') return output(previous,gate,false,true)
  const retained = selection(state,context,reader)
  if (!retained || retained.scope !== previous.scope) return discard(previous)
  const pending = own(context,'pending')
  const active = own(context,'session')
  if (previous.boundary === null) {
    // A closed generation can only be followed by a strictly newer session.
    // No arithmetic on the generation is needed at the unsigned maximum.
    if (!validSession(active) || active.generation <= previous.generation ||
        pending.generation !== previous.generation || gate.reason !== 'session_changed' ||
        gate.local.ui !== 'reset') return discard(previous)
    return supersede(previous,gate,active)
  }
  if (!sameSession(pending,previous.boundary)) return discard(previous)
  if (gate.reason === 'not_connected' && gate.local.ui === 'reset' && active === null)
    return supersede(previous,gate,null)
  if (gate.reason === 'session_changed' && gate.local.ui === 'reset')
    return supersede(previous,gate,active)
  if (gate.reason === 'unverified_reply' && sameSession(active,previous.boundary))
    return output(previous,null,false)
  return discard(previous)
}

// control = {type,previous,sequence,frame}. Pass null as previous on opening
// a control. Submit with a strictly newer sequence. Reply with the sequence
// retained at submission. Session changes use the old pending context and
// the actual new active session (null on disconnect). For consecutive changes
// pass the last accepted boundary as pending and retain the same sequence.
// Reopen a different world, seat, grant or control with a separate cursor.
// Reconnect by submitting the retained command with a fresh generation and
// sequence. The receiver alone validates a separately authenticated checkpoint.
export function progressApplyCommand(game,state,packet,context,reader,control) {
  const previous = own(control,'previous')
  if (!validCursor(previous)) return invalid(null,'control.previous')
  if (!record(control,['type','previous','sequence','frame']) || !operations.includes(control.type) ||
      !uint(control.sequence) || !uint(control.frame)) return invalid(previous,'control')
  const {type,sequence,frame} = control
  if (type === 'idle') {
    if (previous !== null || sequence !== 0 || packet !== null) return discard(previous)
    return output(empty(),neutral(false))
  }
  if (sequence === 0) return invalid(previous,'control.sequence')
  if (type !== 'reply' && packet !== null) return invalid(previous,'packet')
  if (type === 'submit') {
    if (previous && sequence <= previous.sequence) return discard(previous)
  } else {
    if (!previous || sequence !== previous.sequence) return discard(previous)
    if (previous.status !== 'pending') {
      // Completed controls still own their session boundary. Authenticate
      // lifecycle changes before discarding late replies or cosmetic work.
      if (type !== 'session' || previous.status === 'idle') return discard(previous)
      const gate = permission(game,state,context,reader)
      return followSession(previous,state,context,reader,gate)
    }
  }

  const gate = permission(game,state,context,reader)
  if (gate.reason !== 'unverified_reply') {
    // An unrelated reader cannot cancel or learn an outstanding decision.
    if (gate.reason === 'not_authorized') return output(previous,gate,false,true)
    if (type === 'submit') return output(previous,gate,false,true)
    if (gate.local.ui === 'reset') {
      const pending = own(context,'pending')
      if (!sameSession(pending,previous.boundary)) return discard(previous)
      const retained = selection(state,context,reader)
      if (!retained || retained.scope !== previous.scope || retained.request !== previous.request)
        return discard(previous)
      // A world reset cannot authorise a new session. Only a validated
      // replacement from the connection owner opens a named boundary.
      const active = gate.reason === 'session_changed' ? own(context,'session') : null
      return supersede(previous,gate,active)
    }
    return output(previous,gate,false,true)
  }
  const current = selection(state,context,reader)
  if (!current) return invalid(previous,'context.input')
  if (previous && previous.status !== 'idle') {
    if (current.scope !== previous.scope || !admits(previous,current) ||
        current.worldRevision < previous.worldRevision || current.revision < previous.revision)
      return discard(previous)
    if (type !== 'submit' && current.request !== previous.request) return discard(previous)
  }
  if (type === 'submit') {
    const cursor = {status:'pending',sequence,...current,frame:null}
    return output(cursor,neutral(true))
  }
  if (type === 'session') return output(previous,null,false)
  if (type === 'cosmetic') {
    // UI frame samples are independent of authoritative simulation ticks.
    // No sample can complete, expire, delay or resubmit a command.
    if (previous.frame !== null && (frame <= previous.frame || frame - previous.frame < 4))
      return output(previous,null,false)
    return output({...previous,frame},neutral(true))
  }
  if (!sameSession(own(packet,'session'),context.pending) || own(packet,'id') !== context.input.id)
    return discard(previous)
  const display = visibilityApplyCommand(game,state,packet,context,reader)
  if (display.local.ui === 'keep') return output(previous,display)
  if (display.local.ui === 'reset') return supersede(previous,display,null)

  // Only a verified clear can advance the watermarks. The checkpoint has
  // already been replayed by receiveApplyCommand at this point. A replay's
  // receipt may be older than the selected pack's current shared revision.
  const checkpoint = own(context,'checkpoint')
  const worldRevision = checkpoint === undefined ? current.worldRevision : own(checkpoint,'worldRevision')
  const revision = display.shared?.revision ?? current.revision
  if (!uint(worldRevision) || !uint(revision) || worldRevision < previous.worldRevision ||
      revision < previous.revision) return discard(previous)
  const committed = display.ok && display.local.success
  if (committed && worldRevision === 4294967295) return discard(previous)
  const cursor = {...previous,status:display.ok ? 'resolved' : 'rejected',frame:null,
    worldRevision:committed ? worldRevision + 1 : worldRevision,revision}
  return output(cursor,display)
}
