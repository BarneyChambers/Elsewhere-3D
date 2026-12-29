import {receiveMoveChapter} from './receive.js'
import {GENERATOR_ID} from '../../../../Elsewhere/src/revision.js'

function own(record,key) {
  const field=record&&typeof record==='object'&&Object.getOwnPropertyDescriptor(record,key)
  if(field?.enumerable&&Object.hasOwn(field,'value'))return field.value
}

// A saved checkpoint or a reply can be edited outside the game. Only inspect
// own data. In particular a truncated history must not cause a getter to run
// while the receiver reconstructs an earlier handover.
function plain(value,path=new Set(),checked=new Set()) {
  if(value===null||typeof value==='string'||typeof value==='boolean')return true
  if(typeof value==='number')return Number.isFinite(value)
  if(typeof value!=='object'||path.size>=32||path.has(value))return false
  if(checked.has(value))return true
  const array=Array.isArray(value)
  const proto=Object.getPrototypeOf(value)
  if(array?proto!==Array.prototype:proto!==Object.prototype&&proto!==null)return false
  const keys=Reflect.ownKeys(value)
  if(array&&keys.length!==value.length+1)return false
  path.add(value)
  for(const key of keys) {
    if(array&&key==='length')continue
    if(typeof key!=='string'||array&&(!/^(0|[1-9]\d*)$/.test(key)||Number(key)>=value.length))return false
    if(!plain(own(value,key),path,checked))return false
  }
  path.delete(value)
  checked.add(value)
  return true
}

// The caller opts in with a saved ARC checkpoint and a separate host frame.
// A retained game with no ARC selection keeps its own resume path. Only the
// caller can publish next and events together. Never install the wire object.
export function bindMoveChapter(game) {
  const state=own(game,'arc')
  const refuse=(reason,field,publicReturn=null,previous=null)=>({
    ok:false,next:state,events:[],reason,receipt:{field,previous,publicReturn},
    fresh:false,resume:null,publicReturn
  })
  if(state==null)return refuse('missing_checkpoint','game.arc')
  if(!plain(state)||typeof state!=='object'||Array.isArray(state))return refuse('invalid_state','state')
  const seed=own(game,'seed')
  if(typeof seed!=='string'||state.planKey!==JSON.stringify([GENERATOR_ID,seed,'world',1])||
    own(game,'savedGenerator')!==GENERATOR_ID)return refuse('wrong_world','game.seed')
  if(!state.clock||own(game,'mode')!==state.clock.mode)return refuse('mode_conflict','game.mode')
  // A selected party is known independently of the serialized sidecar.
  // Never fall back to that sidecar's links for a different household.
  if(Object.hasOwn(game,'household')&&
    (typeof state.household!=='string'||own(game,'household')!==state.household))
    return refuse('wrong_household','game.household')
  // A broken sidecar can still contain an edited public return. If delivery
  // fails, never promote a value that contradicts the acknowledged receipt.
  const last=Array.isArray(state.history)?state.history.at(-1)?.receipt:null
  const fallback=typeof state.publicReturn==='string'&&state.publicReturn&&
    (state.revision===0&&state.chapter===0&&state.history?.length===0||
      last?.revision===state.revision&&last?.resume?.freeRoam===state.publicReturn)
    ?state.publicReturn:null
  const frame=own(game,'arcFrame')
  if(frame==null)return refuse('missing_provider','game.arcFrame',fallback)
  if(!plain(frame)||typeof frame!=='object'||Array.isArray(frame)||
    Object.keys(frame).length!==3||!['input','context','result'].every(key=>Object.hasOwn(frame,key)))
    return refuse('invalid_frame','game.arcFrame',fallback)
  const {input,context,result}=frame
  if(context?.phase!=='commit')return refuse('uncommitted','context.phase',fallback)
  // A paused room carries a separate, previously rejected owner response.
  // Only that same refusal may be reopened. A fresh command must travel
  // through the checkpoint writer before it can replace the old address.
  const paused=own(game,'refusal')
  if(paused!=null&&(!plain(paused)||paused.reason!=='missing_destination'||!input?.next||
    paused.commandId!==context.command?.id||!fallback||paused.publicReturn!==fallback))
    return refuse('invalid_frame','game.refusal')
  const reply=receiveMoveChapter(state,input,context,result)
  if(paused!=null){
    const unplaced=reply.ok&&reply.next!==state&&reply.next.chapter>0&&!reply.receipt.destination?.at
    if(unplaced?paused.field!=='context.route.binding.at':
      (reply.ok||reply.reason!==paused.reason||reply.receipt.field!==paused.field||
       reply.receipt.publicReturn!==fallback))return refuse('invalid_frame','game.refusal')
  }
  if(!reply.ok){
    const publicReturn=reply.receipt.publicReturn===fallback?fallback:null
    return {...reply,receipt:{...reply.receipt,publicReturn},fresh:false,resume:null,publicReturn}
  }

  // An acknowledgement of an already published command refers to its own
  // chapter. It can confirm delivery but cannot reopen that chapter or restore
  // links. A read without an action asks the owner for the current links.
  const fresh=reply.next!==state
  const read=reply.receipt.action==='resume'
  if(!fresh&&!read)return {...reply,fresh:false,resume:null,publicReturn:state.publicReturn}
  // The contract still reads historical logical bindings. A playable move or
  // resume beyond the handover needs an actual placed destination.
  if(reply.next.chapter>0&&!reply.receipt.destination?.at){
    const previous=state.history.at(-1)?.receipt
    return refuse('missing_destination','context.route.binding.at',fallback,
      previous?JSON.parse(JSON.stringify(previous)):null)
  }
  const resume=reply.receipt.resume
  return {...reply,fresh,resume,publicReturn:resume.freeRoam}
}
