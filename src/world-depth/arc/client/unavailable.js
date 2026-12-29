import {bindMoveChapter} from './bind.js'

// A view replaces the whole proposal. It never patches a survivor, a saved
// command, a map guide or the private checkpoint held by the host.
function currentInput(state) {
  return {
    household:state.household,
    lead:state.lead,
    chapter:state.chapter,
    base:state.home.base,
    facts:state.facts.slice(),
    paused:state.paused.slice()
  }
}

function alternative(result) {
  const {reason,publicReturn,next}=result
  if(reason==='missing_checkpoint')return {
    kind:'continue',label:'Continue your current run'
  }
  // These denials follow full state and history validation by the owner.
  // A new read needs its own host command. Never reuse the refused payload
  // with a different action or let the client manufacture a placement.
  if(reason==='locked'&&publicReturn!==null)return {
    kind:'recover',label:'Finish the visit',input:{...currentInput(next),next:'recover'}
  }
  if(reason==='missing_destination'||reason==='inaccessible_destination') {
    if(publicReturn!==null&&next.chapter===0)return {
      kind:'resume',label:'Return to free roam',input:currentInput(next)
    }
    if(publicReturn!==null)return {
      kind:'return',label:'Stay at the last public return',publicReturn
    }
  }
  if(reason==='missing_predecessor'&&publicReturn!==null)return {
    kind:'resume',label:'Continue the current chapter',input:currentInput(next)
  }
  if(reason==='clock_pending')return {
    kind:'interruption',label:'Resolve the current interruption'
  }
  if(reason==='guest'||reason==='invalid_authority')return {
    kind:'host',label:'Ask the host to resume the chapter'
  }
  if(reason==='stale_revision'||reason==='id_conflict'||reason==='facts_conflict'||
    reason==='contacts_conflict'||reason==='wrong_lead'||reason==='invalid_transition'||
    reason==='visit_closed'||reason==='no_lock')return {
    kind:'refresh',label:'Refresh the current chapter'
  }
  return {kind:'reopen',label:'Reopen the last confirmed save'}
}

function notice(reason) {
  if(reason==='missing_checkpoint')return null
  if(reason==='missing_destination')return 'The home entrance is unavailable. Your chapter has not changed.'
  if(reason==='inaccessible_destination')return 'The route home is blocked. Your chapter has not changed.'
  if(reason==='locked')return 'Finish the visit before changing chapters.'
  if(reason==='missing_predecessor')return 'There is more to do before the handover.'
  if(reason==='clock_pending')return 'An interruption needs your attention.'
  if(reason==='guest'||reason==='invalid_authority')return 'The host must confirm this move.'
  return 'The chapter change could not be confirmed.'
}

// Same opt-in game argument as bindMoveChapter. Replace the caller's
// transient view with view, even on refusal. Publish only an accepted fresh
// next and its events together. An old acknowledgement never reopens a
// scene. A read carries all five current links through result.resume.
export function unavailableMoveChapter(game) {
  const result=bindMoveChapter(game)
  const view={
    preview:null,
    inputLocked:false,
    success:result.ok&&result.fresh,
    message:result.ok?null:notice(result.reason),
    action:result.ok?null:alternative(result)
  }
  return {...result,view}
}
