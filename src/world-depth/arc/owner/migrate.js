import {eventsMoveChapter} from './events.js'

const own=(row,key)=>{
  const item=row&&typeof row==='object'&&Object.getOwnPropertyDescriptor(row,key)
  return item?.enumerable&&Object.hasOwn(item,'value')?item.value:undefined
}

function pinned(next,field,reason='unrecoverable_save'){
  const receipt=Object.freeze({field,previous:null,publicReturn:null,route:'pinned-build'})
  return Object.freeze({ok:false,next,events:Object.freeze([]),reason,receipt})
}

// The preceding dedicated host persisted a household_chapters.checkpoint
// string. Its world save count can advance while the chapter is unchanged.
// The household ledger has always used schema 1. Never invent a revision
// from history length or treat a world-save counter as a schema number.
const keys=['room','seed','mode','nonce','generator','household','revision','arc','receipt','events']
export function projectHouseholdCheckpoint(bytes,world){
  const fail=(field,reason)=>pinned(bytes,field,reason)
  let record
  try{
    if(typeof bytes!=='string')return fail('checkpoint')
    record=JSON.parse(bytes)
    // This host writes compact JSON, once. Duplicate or lossy fields are unsafe.
    if(!record||JSON.stringify(record)!==bytes)return fail('checkpoint')
  }catch{
    return fail('checkpoint')
  }
  const paused=Object.hasOwn(record,'refusal')
  const layout=paused?[...keys,'refusal','pausedFrame']:keys
  if(Object.keys(record).length!==layout.length||!layout.every(key=>Object.hasOwn(record,key)))
    return fail('checkpoint.layout','unsupported_schema')
  if(record.arc?.schema!==1)return fail('state.schema','unsupported_schema')
  for(const key of ['room','seed','mode','nonce','generator']){
    if(record[key]!==own(world,key))return fail('checkpoint.'+key)
  }
  const {arc,household,receipt,revision,seed,generator}=record
  const latest=own(world,'revision')
  if(!Number.isSafeInteger(latest)||!Number.isSafeInteger(revision)||revision<1||revision>latest)
    return fail('checkpoint.revision')
  if(!household||household!==arc.household||arc.planKey!==JSON.stringify([generator,seed,'world',1])||
    arc.clock?.mode!==record.mode)return fail('checkpoint.arc')
  if(!Array.isArray(record.events)||!Array.isArray(arc.history)||arc.history.length!==arc.revision||
    (paused&&(!record.refusal||!record.pausedFrame)))return fail('checkpoint.history')
  if(arc.revision===0?!paused||receipt!==null:
    receipt?.revision!==arc.revision||JSON.stringify(receipt)!==JSON.stringify(arc.history.at(-1)?.receipt))
    return fail('checkpoint.receipt')
  // Projection alone grants no rights. The host still needs a fresh provider
  // and the chapter owner must verify the entire ledger and live command.
  return {ok:true,checkpoint:record}
}

// In-memory saves take the ordinary command path. For an archived room the
// last argument is the host's independent selection, never data from the save.
// A historical retry, read, inspection or refusal keeps the original bytes.
export function migrateMoveChapter(state,input,context,order,world){
  if(typeof state!=='string'){
    if(own(state,'schema')!==1)return pinned(state,'state.schema','unsupported_schema')
    return eventsMoveChapter(state,input,context,order)
  }
  const saved=projectHouseholdCheckpoint(state,world)
  if(!saved.ok)return saved
  const {arc,household,refusal}=saved.checkpoint
  if(household!==own(world,'household'))return pinned(state,'checkpoint.household')
  // Only the live host may re-authorize a paused destination and its old frame.
  if(refusal)return pinned(state,'checkpoint.refusal')
  const result=eventsMoveChapter(arc,input,context,order)
  if(!result.ok&&['invalid_state','invalid_history'].includes(result.reason))
    return pinned(state,result.receipt.field,result.reason)
  if(result.next===arc)return Object.freeze({...result,next:state})
  return result
}

Object.defineProperty(migrateMoveChapter,'graph',{value:eventsMoveChapter.graph,enumerable:true})
