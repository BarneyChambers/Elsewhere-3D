import {eligibleCaptureRun} from '../owner/eligible.js'
import {receiveCaptureRun} from './receive.js'

function unavailable(reason,field) {
  return Object.freeze({ok:false,available:false,status:'unavailable',reason,field,
    events:Object.freeze([])})
}

// An inspectable read of one committed version. Keep raw microseconds,
// omissions, memory samples and action order. No reranking by speed, no
// inferred clock, and no hardware or release decision. Do not send events.
export function presentCaptureRun(state,input,context) {
  const check=eligibleCaptureRun(state,input,context)
  if(!check.ok)return unavailable(check.reason,check.receipt.field)
  if(context.phase!=='commit')return unavailable('not_committed','context.phase')
  const reply=receiveCaptureRun(state,input,context)
  if(!reply.ok)return unavailable(reply.reason,reply.receipt.field)
  const {receipt,next}=reply
  const entry=next.runs.find(row=>row.command.id===context.command.id)
  if(!entry)return unavailable('not_committed','state.runs')

  // The accepted receipt binds the order of each row. An earlier command
  // may arrive after a newer one. Label both revisions without combining
  // the old timing series with the new status or exposing private history.
  const {pair,tier,settings,route,samples}=entry.command.payload
  const current=next.revision===receipt.version
  const reading={
    ok:true,available:true,status:current?'current':'historical',reason:null,events:[],
    version:receipt.version,currentVersion:next.revision,commandId:entry.command.id,
    planKey:receipt.planKey,pair,route,tier,profile:settings.profile,session:settings.session,
    cohort:settings.cohort,mode:settings.mode,preset:settings.quality,viewport:settings.viewport,
    window:settings.window,frameCount:receipt.frameCount,activeSeconds:receipt.activeSeconds,
    actionHistory:receipt.actionHistory,samples,
    units:{frameUs:'us',activeUs:'us',setupUs:'us',loadingUs:'us',memoryBytes:'bytes',
      activeSeconds:'s',viewport:'px'},
    text:[route,settings.mode,settings.session,settings.cohort,'tier '+tier,settings.quality,
      settings.viewport.join(' × ')+' px',receipt.frameCount+' frames',
      receipt.activeSeconds+' s','version '+receipt.version+(current?'':' of '+next.revision)].join(' · ')
  }
  // A retry can return the caller's reloaded state by identity.
  const snapshot=JSON.parse(JSON.stringify(reading))
  function lock(value) {
    if(value&&typeof value==='object'){
      for(const item of Object.values(value))lock(item)
      Object.freeze(value)
    }
    return value
  }
  return lock(snapshot)
}
