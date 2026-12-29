import {receiveMoveChapter} from './receive.js'

// Read only the owner's reconstruction. The command acknowledgement can be
// historical or prospective, so it is separate from the current household.
function currentView(state,destination) {
  const {schema,planKey,epoch,household,campaign,revision,chapter,lead,leads,home,
    publicReturn,links,contacts,paused,facts,changes,lock,clock}=state
  const available=contacts.filter(id=>!paused.includes(id))
  return {
    schema,planKey,epoch,household,campaign,revision,chapter,lead,leads,home,
    clock,contacts,paused,facts,changes,lock,destination,
    resume:{home:home.base,vehicle:links.vehicle,companion:links.companion,
      jobBoard:links.jobBoard,freeRoam:publicReturn,available},
    units:{money:'minor units',storage:'items',gameMs:'ms',tick:'ticks',at:'m',up:'y'}
  }
}

// All returned records are detached, including historical receipts and the
// arrays owned by a save supplied for a read-only operation.
function detached(value) {
  if(value===null||typeof value!=='object')return value
  if(Array.isArray(value))return Object.freeze(value.map(detached))
  return Object.freeze(Object.fromEntries(Object.entries(value).map(([key,item])=>[key,detached(item)])))
}

/**
 * Opt-in tooling view of moveChapter(state,input,context) and its JSON reply.
 * The host alone publishes the transaction. Presentation never issues an
 * effect, alters a save or promotes an inspection to a completed handover.
 * A denial exposes only the verified recovery receipt. Keep the existing
 * display and use its public return until the command can be retried.
 */
export function presentMoveChapter(state,input,context,result) {
  const accepted=receiveMoveChapter(state,input,context,result)
  const {ok,reason,receipt}=accepted
  if(!ok)return detached({ok,reason,receipt,events:[],status:'refused',view:null})

  const current=accepted.next
  const replay=state.history.some(row=>row.id===receipt.commandId)
  const status=replay?'replay':receipt.action==='resume'?'resume':
    context.phase==='inspect'?'inspect':'committed'
  // An inspection may describe a future address. A replay may describe an
  // earlier logical role, before a physical placement became available.
  const latest=current.history.at(-1)?.receipt
  const destination=status==='resume'?receipt.destination:latest?.destination??null
  const view=currentView(current,destination)
  return detached({ok,reason,receipt,events:[],status,view})
}
