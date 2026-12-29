import {unavailableRestoreLedger} from './unavailable.js'

// This is a read-only presentation boundary. Storage keeps the full B05
// result, including both slots, the recovery checkpoint and any copy log.
// The host passes its private, freshly reopened anchor by reference only
// for the owning local profile. Never deserialize that argument from a
// request, or hand the anchor to a remote reader. Reopening a profile
// replaces the object and invalidates the previous presentation binding.
// Only the shared subrecord is suitable for forwarding to other players.
const freeze=Object.freeze

function restricted() {
  return freeze({
    ok:false,events:freeze([]),reason:'private_restore',
    receipt:freeze({field:'reader',recovery:'preserve_original'}),
    local:null,shared:null,owner:null
  })
}

function presentation(view) {
  // B05 owns these actions. Never copy its checkpoint, diagnostic text,
  // migration source, reader frame or stale preview into presentation.
  return freeze({
    status:view.status,action:view.action,alternative:view.alternative,
    migration:view.migration ?? null,preview:null,locked:false
  })
}

function refusal(result) {
  const {field,recovery,alternative}=result.receipt
  return freeze({
    ok:false,events:freeze([]),reason:result.reason,
    receipt:freeze({field,recovery,...alternative && {alternative}}),
    local:presentation(result.view),shared:null,owner:null
  })
}

export function visibilityRestoreLedger(state,frame,anchor,reader) {
  // Do not even validate a guessed payload for an unbound reader. Different
  // errors, recovery choices and receipt matches would form a lookup oracle.
  if (!anchor || typeof anchor!=='object' || reader!==anchor) return restricted()
  const result=unavailableRestoreLedger(state,frame,anchor)
  if (!result.ok) return refusal(result)

  // A successful old receipt can describe an earlier operation. A staged
  // change can describe a later one. Neither determines what is playable.
  // B05 has checked the selected slot against the native base and binding.
  const published=state.slots[result.published]
  const {schema,seq}=published
  return freeze({
    ok:true,events:freeze([]),reason:null,
    receipt:freeze({schema:result.receipt.schema,seq:result.receipt.seq}),
    local:presentation(result.view),
    shared:freeze({schema,seq}),
    owner:freeze({visits:published.progress.visits})
  })
}
