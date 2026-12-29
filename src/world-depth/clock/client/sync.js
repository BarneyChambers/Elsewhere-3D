import {advanceCalendar} from '../contract.js'
import {presentAdvanceCalendar} from './present.js'

const routes=['reload','unload','reconnect']

function refuse(next,reason,field) {
  return {ok:false,next,events:[],reason,receipt:{field,previous:null}}
}

// The host supplies its durable checkpoint and authenticated command again.
// A missing acknowledgement never proves that a transaction was lost.
// Replaying the owner distinguishes a new proposal from a saved receipt,
// including a retired receipt looked up through the host's archive.
// Publish next and events together. Display and resume are transient only.
export function syncAdvanceCalendar(state,input,context,route='reload') {
  if(!routes.includes(route))return refuse(state,'invalid_route','route')
  const result=advanceCalendar(state,input,context)
  if(!result.ok)return result
  if(context.phase!=='commit')return refuse(state,'not_committed','context.phase')

  // Rebuild the display through the same verified boundary used by a fresh
  // client. An older acknowledgement cannot roll back the visible clock or
  // revive a continuation that a later page has already completed.
  const packet={version:1,result}
  const view=presentAdvanceCalendar(state,input,context,packet)
  if(!view.ok) {
    return {ok:false,next:state,events:[],reason:view.reason,receipt:view.receipt}
  }
  const {version,status,units,deltaMs,text,receipt}=view
  const display={version,status,units,deltaMs,text,revision:receipt.revision}
  // A page is a separate command. Return the last verified continuation to
  // the host for admission with zero additional ticks. Never drain a queue
  // in a reload call or manufacture a replacement command for a retry.
  return {...result,display,resume:receipt.resume??null}
}
