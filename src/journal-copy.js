import {saveWorld} from '../Elsewhere/src/saves.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {migrateRestoreLedger} from './world-depth/save/owner/migrate.js'

// Explicit local copy only. This was the archived two-copy decision journal,
// never an earlier version of the SAVE envelope. Keep the writer's bytes
// independent of both native files and of the storage publication marker.
function project(previous,request,context,copies){
  let state
  try{
    if(typeof previous==='string')state=JSON.parse(previous)
  }catch{/* The original file remains the recovery source. */}
  const result=migrateRestoreLedger(state,request,context)
  if(!result.ok)return result
  if(!result.migrationLog||Array.isArray(request)||!Array.isArray(copies)||copies.length!==2||
    typeof copies[0]!=='string'||typeof copies[1]!=='string')
    return {ok:false,next:state,events:[],reason:'invalid_journal',
      receipt:{field:'previous',recovery:'preserve_original'}}
  const journal=Object.freeze({previous,request:structuredClone(request),log:result.migrationLog})
  const progress={checkpoint:result.next,copies:copies.slice(),journal}
  return {ok:true,progress}
}

// Persist the exact source and its log in the same file. This is only an
// inactive proposal. The storage owner still verifies the native survivor
// and independently publishes its marker, as for an ordinary crew backup.
export async function stageJournalCopy(world,previous,request,context,copies){
  const proposal=project(previous,request,context,copies)
  if(!proposal.ok)return proposal
  if(context.base.world!==JSON.stringify([GENERATOR_ID,world.seed,'world',1]))
    return {ok:false,reason:'foreign_world',events:[],
      receipt:{field:'context.base.world',recovery:'open_pinned_version'}}
  const text=await saveWorld(world,{progress:proposal.progress})
  return {ok:true,staged:true,events:[],text}
}

const field=(row,key)=>row&&typeof row==='object'?Object.getOwnPropertyDescriptor(row,key)?.value:undefined

function native(slot){
  const copy={...slot}
  delete copy.decisionVersion
  delete copy.decisions
  delete copy.decisionProof
  return copy
}

export async function readJournalCopy(data,source,current,read,same){
  const {seed,progress}=data
  const {checkpoint,copies,journal}=progress
  const frame=field(source,'frame'),published=field(source,'published')
  const previous=field(source,'previous'),active=field(published,'active')
  const refuse=(reason='checkpoint_conflict',key='progress.journal',receipt)=>({
    seed,problem:'Cannot verify this journal copy. Keep the original and reopen its matching version.',
    ledger:{ok:false,next:checkpoint,events:[],reason,staged:false,published:null,
      receipt:receipt??{field:key,recovery:'preserve_original'}}
  })
  if(field(frame,'mode')!=='local'||Object.hasOwn(source,'secondary')||
    field(published,'inventory')!==undefined)return refuse('invalid_frame','source.frame')
  if(typeof previous!=='string'||previous!==journal?.previous)return refuse('missing_provider','source.previous')
  if((active!==0&&active!==1)||(checkpoint?.active!==0&&checkpoint?.active!==1))return refuse()
  const context=field(frame,'context')
  const state={...checkpoint,active}
  const checked=migrateRestoreLedger(state,field(frame,'input'),context)
  if(!checked.ok)return refuse(checked.reason,null,checked.receipt)
  // Regenerate both sealed slots and the log from the original, not from
  // the archive's own claims. The real retry still uses today's capacity.
  const capacity=state.slots[checkpoint.active]?.changes?.length
  if(!Number.isSafeInteger(capacity))return refuse()
  const projection=project(previous,journal.request,{...context,available:capacity},copies)
  if(!projection.ok)return refuse(projection.reason,null,projection.receipt)
  if(!same(progress,projection.progress))return refuse()
  const before=JSON.parse(previous)
  const retained=active===before.active
  const selected=retained?before.slots[active]:checkpoint.slots[active]
  if(!same(field(published,'slot'),selected))return refuse('checkpoint_conflict','published.slot')
  // This copy covers one transition. Do not fold a different operation into
  // an approved inactive slot or remove its history from subsequent saves.
  if(checked.next!==state&&!same(checked.next,checkpoint))return refuse('slot_conflict','frame.input')
  const plain={...state,slots:state.slots.map(native)}
  const marker={active,slot:plain.slots[active],digest:field(published,'digest'),migrations:field(published,'migrations')}
  const reopened=await read({...data,progress:{checkpoint:plain,copies}},
    {baseFile:field(source,'baseFile'),published:marker,frame},current)
  if(!reopened?.ledger?.ok)return reopened?.ledger?refuse(reopened.ledger.reason,null,reopened.ledger.receipt):reopened
  if(!same(reopened.ledger.receipt,checked.receipt))return refuse('result_mismatch','frame.input')
  return {...reopened,ledger:{...reopened.ledger,next:checked.next,
    migrationLog:projection.progress.journal.log,migrationPending:retained}}
}
