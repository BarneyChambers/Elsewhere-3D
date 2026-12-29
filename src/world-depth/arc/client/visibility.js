import {unavailableMoveChapter} from './unavailable.js'

// The host retains the checkpoint, command, receipts and effects. Readers
// cannot grant themselves access by supplying a role or a lead ID. Only the
// five logical links and current chapter selection cross this boundary.
function view(ok,reason,field,shared,local) {
  return {ok,reason,receipt:{field},events:[],shared,local}
}

function closed() {
  return view(false,'unavailable','chapter',null,{
    message:'The chapter change could not be confirmed.',
    action:'reopen',label:'Reopen the last confirmed save'
  })
}

// Preserve the existing public refusal code for both placement failures.
// The private owner receipt retains the actual diagnosis. Only the confirmed
// chapter determines which recovery action is available to the reader.
function destinationRefusal(publicReturn,chapter) {
  const entry=chapter===0
  return view(false,'missing_destination','context.route.binding',
    {freeRoam:publicReturn},{
      message:'The home entrance is unavailable. Your chapter has not changed.',
      action:entry?'resume':'return',
      label:entry?'Return to free roam':'Stay at the last public return'
    })
}

function refusal(result) {
  const {reason,publicReturn}=result
  if(reason==='missing_checkpoint')return view(false,reason,'game.arc',null,{
    message:null,action:'continue',label:'Continue your current run'
  })
  // Never forward arbitrary field paths, recovery inputs, prior receipts or
  // fallback values from a malformed frame.
  if(publicReturn===null)return closed()
  if(reason==='missing_destination'||reason==='inaccessible_destination') {
    return destinationRefusal(publicReturn,result.next.chapter)
  }
  const {message,action}=result.view
  if(reason==='locked'&&action?.kind==='recover')return view(false,reason,'state.lock',
    {freeRoam:publicReturn},{message,action:'recover',label:action.label})
  if(reason==='missing_predecessor'&&action?.kind==='resume')return view(false,reason,'context.route.requires',
    {freeRoam:publicReturn},{message,action:'resume',label:action.label})
  return closed()
}

/**
 * Read-only consumer of the same opt-in game argument as the refusal UI.
 * Replace the previous view in full. Historical acknowledgements carry no
 * links or scene cue. The host publishes private next and events together.
 * This projection never gives a reader a save, inventory or executable action.
 */
export function visibilityMoveChapter(game) {
  const result=unavailableMoveChapter(game)
  if(!result.ok)return refusal(result)
  if(!result.resume)return view(true,null,null,null,null)
  const {home,vehicle,companion,jobBoard,freeRoam}=result.resume
  const {chapter,lead}=result.next
  return view(true,null,null,{chapter,lead,home,vehicle,companion,jobBoard,freeRoam},
    {success:result.fresh})
}
