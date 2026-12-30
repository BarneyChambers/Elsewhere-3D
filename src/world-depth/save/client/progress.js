import {visibilityRestoreLedger} from './visibility.js'

function read(record,key) {
  if (!record || typeof record!=='object' || Array.isArray(record)) return
  const descriptor=Object.getOwnPropertyDescriptor(record,key)
  if (descriptor?.enumerable && Object.hasOwn(descriptor,'value')) return descriptor.value
}

function empty(status,reason=null,field=null,cosmetic=false) {
  return Object.freeze({
    ok:reason===null,status,events:Object.freeze([]),reason,
    receipt:field?Object.freeze({field}):null,
    local:null,shared:null,owner:null,cosmetic
  })
}

function sample(paint) {
  const frame=read(paint,'frame')
  const last=read(paint,'last')
  return Number.isSafeInteger(frame) && frame>=0 &&
    (last===null || Number.isSafeInteger(last) && last>=0 && frame-last>=4)
}

function selected(state,slot) {
  const active=read(state,'active')
  const slots=read(state,'slots')
  if (!slot || typeof slot!=='object' || (active!==0 && active!==1) ||
      !Array.isArray(slots) || slots.length!==2) return false
  const entry=Object.getOwnPropertyDescriptor(slots,active)
  return entry?.enumerable && Object.hasOwn(entry,'value') && entry.value===slot
}

// The local reader retains one immutable {reader,slot,mode,input,context}
// per dispatch. Pass the current request as the second argument. A callback
// closes over its own request and supplies it in delivery.request. Only the
// result comes from the host. A fresh dispatch replaces the current object
// even when retrying the same revision. Reopening replaces the anchor too.
// Discard superseded callbacks without replacing the current presentation.
export function progressRestoreLedger(state,request,anchor,delivery=null,paint=null) {
  const stale=()=>empty('superseded','superseded','request')
  if (request===null) return delivery===null?empty('idle'):stale()
  const reader=read(request,'reader')
  if (!anchor || typeof anchor!=='object' || reader!==anchor ||
      delivery!==null && read(delivery,'request')!==request ||
      !selected(state,read(request,'slot'))) return stale()

  const mode=read(request,'mode')
  if (mode!=='host' && mode!=='local') return empty('rejected','invalid_frame','request.mode')
  // Only a cosmetic refresh may be skipped. A delivery always reaches the
  // visibility boundary, even if the previous frame was just painted.
  if (delivery===null) return empty('pending',null,null,sample(paint))
  const frame={mode,input:read(request,'input'),context:read(request,'context')}
  if (mode==='host') {
    // Preserve the explicit host mode on an absent or malformed reply.
    // The receiver compares it against the entire locally rebuilt result.
    frame.result=read(delivery,'result')
  } else if (Object.hasOwn(delivery,'result')) {
    return empty('rejected','invalid_frame','delivery.result')
  }

  const view=visibilityRestoreLedger(state,frame,anchor,reader)
  // A calculated slot cannot change the published sequence. A verified
  // old receipt may coexist with a newer published sequence. Only the
  // visibility owner can provide the current shared and personal fields.
  const status=!view.ok?'rejected':view.local.status==='staged'?'pending':'resolved'
  return Object.freeze({...view,status,cosmetic:false})
}
