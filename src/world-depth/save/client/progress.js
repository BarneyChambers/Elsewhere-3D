import {visibilityRestoreLedger} from './visibility.js'

function read(record,key) {
  if (!record || typeof record!=='object' || Array.isArray(record)) return
  const d=Object.getOwnPropertyDescriptor(record,key)
  if (d?.enumerable && Object.hasOwn(d,'value')) return d.value
}

function empty(status,reason=null,field=null,cosmetic=false) {
  return {ok:reason===null,status,events:[],reason,receipt:field?{field}:null,
    local:null,shared:null,owner:null,cosmetic}
}

function sample(paint) {
  const frame=read(paint,'frame'),last=read(paint,'last')
  return Number.isSafeInteger(frame) && frame>=0 &&
    (last===null || Number.isSafeInteger(last) && last>=0 && frame-last>=4)
}

// The local reader keeps one immutable {reader,slot,mode,input,context} per
// dispatch. A callback closes over that exact request. Only result comes
// from the host. Switching profile, reopening a slot or replacing the request
// invalidates old callbacks, including two reads of the same sequence.
// A superseded result is discarded without repainting the current view.
export function progressRestoreLedger(state,request,anchor,delivery=null,paint=null) {
  const stale=()=>empty('superseded','superseded','request')
  if (request===null) return delivery===null ? empty('idle') : stale()
  const reader=read(request,'reader')
  if (!anchor || typeof anchor!=='object' || reader!==anchor ||
      delivery!==null && read(delivery,'request')!==request) return stale()
  const slot=read(request,'slot'),active=read(state,'active')
  const slots=read(state,'slots')
  if (!slot || (active!==0 && active!==1) || !Array.isArray(slots) ||
      Object.getOwnPropertyDescriptor(slots,active)?.value!==slot) return stale()

  const mode=read(request,'mode')
  if (mode!=='host' && mode!=='local') return empty('rejected','invalid_frame','request.mode')
  if (delivery===null) return empty('pending',null,null,sample(paint))
  // Never let an explicitly missing host reply turn into a local read.
  const frame={mode,input:read(request,'input'),context:read(request,'context')}
  if (mode==='host') frame.result=read(delivery,'result')
  else if (Object.hasOwn(delivery,'result')) return empty('rejected','invalid_frame','delivery.result')

  const view=visibilityRestoreLedger(state,frame,anchor,reader)
  // A successful proposal is still waiting for the storage owner. Only a
  // fresh read against the published slot can resolve it. The paint budget
  // is deliberately irrelevant to this decision and every refusal.
  const status=!view.ok?'rejected':view.local.status==='staged'?'pending':'resolved'
  return {...view,status,cosmetic:false}
}
