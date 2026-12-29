import {receiveAdvanceCalendar} from './receive.js'
import {GENERATOR_ID} from '../../../../Elsewhere/src/revision.js'

const own=(object,key)=>object&&typeof object==='object'?
  Object.getOwnPropertyDescriptor(object,key)?.value:undefined

// The authenticated host supplies data, never a service to call. Inspect
// descriptors before the owner can read, copy or compare any value. A
// repeated reference is legal, a cycle, accessor or executable value is not.
function plain(value,path=new Set(),done=new Set()){
  if(value===null||typeof value==='string'||typeof value==='boolean')return true
  if(typeof value==='number')return Number.isFinite(value)
  if(typeof value!=='object'||path.has(value)||path.size>=32)return false
  if(done.has(value))return true
  const array=Array.isArray(value)
  const proto=Object.getPrototypeOf(value)
  if(array?proto!==Array.prototype:proto!==null&&proto!==Object.prototype)return false
  const keys=Reflect.ownKeys(value)
  if(array&&keys.length!==value.length+1)return false
  path.add(value)
  for(const key of keys){
    if(array&&key==='length')continue
    if(typeof key!=='string'||array&&(!/^(0|[1-9]\d*)$/.test(key)||Number(key)>=value.length))return false
    const d=Object.getOwnPropertyDescriptor(value,key)
    if(!d?.enumerable||!Object.hasOwn(d,'value')||!plain(d.value,path,done))return false
  }
  path.delete(value)
  done.add(value)
  return true
}

// The live Game stores minutes behind its clock getter. A detached consumer
// may supply an own clock value instead. Neither path invokes a getter.
// Only packet crosses the wire. The host supplies the admitted command,
// context and optional matching archived row outside the received packet.
export function bindAdvanceCalendar(game){
  const state=own(game,'calendar')
  const refuse=(reason,field)=>({ok:false,next:state,events:[],reason,receipt:{field,previous:null},recovery:true})
  if(game&&Object.hasOwn(game,'serverReplica')&&own(game,'serverReplica')!==false)
    return refuse('guest','game.serverReplica')
  if(!state)return refuse('missing_checkpoint','game.calendar')
  if(!plain(state))return refuse('invalid_checkpoint','game.calendar')
  const seed=own(game,'seed')
  if(typeof seed!=='string'||state.planKey!==JSON.stringify([GENERATOR_ID,seed,'world',1])||
    Object.hasOwn(game,'savedGenerator')&&own(game,'savedGenerator')!==GENERATOR_ID)
    return refuse('wrong_world','game.seed')
  if(state.mode!==own(game,'mode'))return refuse('mode_conflict','game.mode')
  const frame=own(game,'calendarFrame')
  if(frame==null)return refuse('missing_provider','game.calendarFrame')
  if(!plain(frame)||typeof frame!=='object'||Array.isArray(frame)||
    Object.keys(frame).length!==(Object.hasOwn(frame,'archive')?4:3)||
    !['context','input','packet'].every(key=>Object.hasOwn(frame,key)))
    return refuse('invalid_frame','game.calendarFrame')
  const {input,context,packet}=frame
  if(context?.authority!=='host')return refuse(context?.authority==='guest'?'guest':'invalid_authority','context.authority')
  if(context.phase!=='commit')return refuse('uncommitted','context.phase')
  if(Object.hasOwn(context,'receiptFor'))return refuse('invalid_frame','context.receiptFor')

  // The owner verifies the archived checkpoint, command, receipt, grant and
  // revision. This local lookup has only a data row and no host capability.
  let verified=context
  if(Object.hasOwn(frame,'archive')){
    const row=frame.archive
    if(!row||typeof row!=='object'||Array.isArray(row)||row.command?.id!==context.command?.id||
      row.command?.world!==state.planKey||row.command?.target!==state.target)
      return refuse('invalid_archive','game.calendarFrame.archive')
    verified={...context,receiptFor:()=>row}
  }
  const decoded=receiveAdvanceCalendar(state,input,verified,packet)
  if(!decoded.ok)return decoded
  if(input.phase!=='step')return refuse('non_step','input.phase')
  if(!Number.isSafeInteger(state.gameMs)||!Number.isSafeInteger(decoded.next.gameMs))
    return refuse('display_range','state.gameMs')
  const clock=own(game,Object.hasOwn(game,'clock')?'clock':'minutes')
  if(clock!==state.gameMs/60000)return refuse('clock_drift','game.clock')
  const fresh=decoded.next!==state
  const deltaMs=decoded.next.gameMs-state.gameMs
  return {...decoded,fresh,deltaMs,minutes:decoded.next.gameMs/60000}
}
