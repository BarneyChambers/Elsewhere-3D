import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {runId,gameFormat,exportRun} from './saves.js'
import {VERSION} from '../Elsewhere/src/world.js'
import {MAX_SAVE_BYTES,readWorldSave,saveWorld} from '../Elsewhere/src/saves.js'
import {resolveRole} from '../Elsewhere/src/world-depth/id/contract.js'
import {resolveRole as lookup} from '../Elsewhere/src/world-depth/resolve.js'
import {secondaryRestoreLedger} from './world-depth/save/client/secondary.js'
import {readNativeCopy,sameProgress,readBackup} from './run-session.js'
import {SharedState,restoreState} from './shared-state.js'
import {evaluateRestoreLedger} from './world-depth/save/owner/evaluate.js'

// Called in the owning simulation. The seat is a live Game reference,
// never a role name or a survivor object supplied by a remote client.
// Storage reopens the prospective native file before publishing its digest.
// Ledger counts alone cannot distinguish two different Trail entries.
export async function reconcileCrewLedger(room,host,state,input,context,text){
  const refuse=(reason,field)=>({ok:false,next:state,events:[],reason,
    receipt:Object.freeze({field,recovery:'preserve_original'})})
  // Recheck the live seat after all asynchronous file reads have completed.
  const copy=await readNativeCopy(text,room?.settings?.seed).catch(()=>null)
  if(!(room instanceof SharedState)||!host?.ready||host.dead||host.health<=0||host.trainTrip||
    host.serverReplica||host.replica||host.guest||room.games.get('host')!==host||
    host.metroParty!==room.games||host.parcelReaders!==room.games||
    host.seed!==room.settings.seed||host.nonce!==room.settings.nonce||host.mode!==room.settings.mode)
    return refuse('permission_denied','host')
  const result=evaluateRestoreLedger(state,input,context)
  if(!result.ok)return result
  const slot=result.next.slots[result.next.active]
  if(context.generator!==GENERATOR_ID||slot.world!==JSON.stringify([GENERATOR_ID,room.settings.seed,'world',1]))
    return refuse('foreign_world','host.world')
  // Reopen the authoritative split checkpoint, including the seat-specific
  // crew pack. The common room cache deliberately excludes other seats.
  let saved
  try{
    const {personal,shared}=room.checkpointGroup(['host'])
    saved=restoreState(room.settings,personal.host,shared)
  }catch{return refuse('checkpoint_conflict','host.checkpoint')}
  return checkedCrew(saved,state,context,result,copy,refuse)
}

// The live seat and the isolated checkpoint worker have distinct custody
// checks. Both must approve the same complete native survivor and pack.
function checkedCrew(saved,state,context,result,copy,refuse){
  const slot=result.next.slots[result.next.active],native=copy?.candidate.saved
  if(!saved||slot.lead!==runId(saved))return refuse('wrong_lead','host.lead')
  if(state.migrations.length&&state.migrations.at(-1).copy!==slot.lead)
    return refuse('checkpoint_conflict','host.migrations')
  const {role,entity,siteId,cargo,count}=slot.shared
  if(role!=='crew-pack'||!saved.partner?.joined||saved.partner.id!==entity||
    siteId!==entity||slot.progress.companion!==entity)return refuse('binding_conflict','host.companion')
  const pack=saved.cache[entity]
  const notes=saved.fieldNotes??[]
  // A crew visit appends to the lead's existing journal, leaving earlier
  // entries intact. A different action with the same count is not a visit.
  if(!pack||count!==(Object.hasOwn(pack,cargo)?pack[cargo]:0)||
    slot.progress.visits!==notes.length||
    notes.slice(context.base.progress.visits).some(n=>n.kind!=='Trail'))
    return refuse('checkpoint_conflict','host.checkpoint')
  // The approval covers a complete portable survivor. Compare every field
  // against the live seat, including health and stores outside the crew.
  // The digest must never certify a file assembled from two checkpoints.
  if(!sameProgress(saved,native))
    return refuse('checkpoint_conflict','host.copy')
  // Return only the owner's checked result. Never expose a group snapshot
  // or perform the underlying actor command again to satisfy a retry.
  return Object.freeze({...result,nativeDigest:copy.digest})
}

const pair={generator:GENERATOR_ID,game:gameFormat,pin:GENERATOR_ID,atlas:GENERATOR_ID}

// Initialise from the real joined host and its private pack. An initial
// inspection is not a transfer and creates no gameplay receipt.
function fresh(saved,cargo,baseDigest){
  const {seed,partner}=saved,key=JSON.stringify([GENERATOR_ID,seed,'world',1])
  const role='crew-pack',entity=partner.id,at=[partner.p[0],partner.y,partner.p[1]]
  const plan={key,seed,version:1,bindings:[{role,id:entity,siteId:entity,at,slot:0,level:0}]}
  const input={schema:1,planKey:key,role,entity,slot:0,level:0}
  const located=resolveRole({planKey:key},input,{plan,pair,lookup})
  if(!located.ok)return
  const {siteId,planKey,schema}=located.receipt,lead=runId(saved)
  const binding={siteId,planKey,schema,role,entity}
  const base={world:key,schema,seq:0,shared:{role,entity,siteId,cargo,count:saved.cache[entity][cargo]??0},
    progress:{lead,companion:entity,visits:saved.fieldNotes?.length??0}}
  const ledger={active:0,slots:[{...base,baseDigest,lead,changes:[],receipts:[]},null],migrations:[]}
  return {context:{lead,generator:GENERATOR_ID,baseDigest,base,binding,available:2},
    journal:{ledger,pending:null,completed:[]}}
}

// Private server checkpoint input only. The gateway supplies the validated
// split capture, never a document, command or count from a connected client.
// Only a real net transfer or appended Trail note can advance this journal.
export async function prepareCrewCopy(game,personal,shared,cargo,previous,stows){
  const saved=restoreState(game,personal,shared)
  if(!saved?.partner?.joined&&!previous)return {unchanged:true}
  if(!saved?.partner?.joined||saved.health<=0||saved.trainTrip||saved.slot||!saved.partner.id.endsWith('/host'))
    return {unsupported:true}
  const pack=saved.cache[saved.partner.id]
  if(!pack)return {unsupported:true}
  const text=await exportRun(saved),copy=await readNativeCopy(text,game.seed)
  if(!copy)return
  const prior=previous||fresh(saved,cargo,copy.digest)
  if(!prior)return
  const {context,journal}=prior,{ledger}=journal,slot=ledger.slots[ledger.active]
  if(slot.shared.cargo!==cargo||slot.shared.entity!==saved.partner.id||slot.lead!==runId(saved))return {unsupported:true}
  const {world,lead,schema,baseDigest}=slot,changes=[]
  let seq=slot.seq
  function add(kind,subject,amount){
    if(!amount)return
    const id=JSON.stringify([baseDigest,++seq])
    changes.push({schema,seq,id,target:saved.partner.id,lead,kind,subject,amount})
  }
  if(previous){
    const notes=saved.fieldNotes??[],old=previous.saved.fieldNotes??[]
    // Only net additions and appended Trail notes belong to the SAVE
    // contract. A removal or rewrite is not a transient storage failure.
    if(!sameProgress(notes.slice(0,old.length),old)||notes.slice(old.length).some(n=>n.kind!=='Trail')||
       (pack[cargo]??0)<slot.shared.count)return {unsupported:true}
    const priorPack={...previous.saved.cache[saved.partner.id]}
    if((pack[cargo]??0)>slot.shared.count)priorPack[cargo]=pack[cargo]
    if(!sameProgress(priorPack,pack))return {unsupported:true}
    add('cargo.add',cargo,(pack[cargo]??0)-slot.shared.count)
    add('lead.visit',saved.partner.id,notes.length-old.length)
    if(!changes.length)return {unchanged:true}
  }
  const receipts=changes.map(row=>row.id)
  const input={world,lead,schema,seq,baseDigest,changes,receipts}
  const evaluated=evaluateRestoreLedger(ledger,input,context)
  if(!evaluated.ok)return
  const result=checkedCrew(saved,ledger,context,evaluated,copy,()=>null)
  if(!result?.ok)return
  const {active,slots,migrations}=result.next
  const copies=previous?previous.copies.slice():[null,null]
  copies[active]=text
  const published={active,slot:slots[active],digest:result.nativeDigest,migrations}
  if(previous&&stows){
    const {entity,count}=slot.shared
    // Retain only this committed interval. The previous file was reopened
    // by the store, and the other slot still owns those exact native bytes.
    published.inventory={prior:previous.digest,rows:stows.filter(r=>
      r.entity===entity&&r.cargo===cargo&&r.to>count)}
  }
  const frame={mode:'host',input,context,result}
  const approval={baseFile:previous?.baseFile??text,frame,published,copies,id:receipts[0]??null}
  // Reopen the native base, both projections and exact selected bytes
  // before the SQLite owner can advance the marker.
  const check=await openCrewCopy(approval)
  // Replaying a fixed capture cannot repair an unsupported transition.
  // A missing provider or storage failure still retains the exact capture.
  if(check?.unsupportedTransfer)return {unsupported:true}
  if(!check?.saved||!sameProgress(check.saved,saved))return
  if(!previous)return {approval,journal}
  const queued=secondaryRestoreLedger(journal,{id:approval.id,input},context)
  if(!queued.ok||!queued.send)return
  return {approval,journal:{...queued.next,ledger:{active:ledger.active,slots,migrations}}}
}

// The caller retains private ownership of this view. No part of the
// journal, its native copies or its callbacks belongs in a room frame.
export async function openCrewCopy(approval,secondary,current=()=>true){
  const {baseFile,frame,published,copies}=approval
  const checkpoint=frame.result.next
  const seed=JSON.parse(frame.input.world)[1]
  const archive=await saveWorld({seed,generatorId:GENERATOR_ID,version:VERSION},
    {progress:{checkpoint,copies},compact:true})
  return readBackup(new Blob([archive]),current,{baseFile,frame,published,...secondary&&{secondary}})
}

// The archived writer and the room writer have independent sequence numbers.
// Only their native saves can establish that both observed the same moves.
// A local copy has a new run slot. Every other survivor field must agree.
export async function compareJournalCopy(host,archive,records,current){
  if(typeof archive!=='string'||typeof records!=='string'||archive.length>MAX_SAVE_BYTES||
    records.length>MAX_SAVE_BYTES*4||!current())return
  const {original,launch,source}=JSON.parse(records)
  if(typeof original!=='string'||typeof source?.baseFile!=='string'||source.frame?.mode!=='local')return
  const base=await readBackup(new Blob([source.baseFile]),current,{original,launch})
  if(!base?.saved?.slot||base.migrations?.length!==1||!current())return
  const local=await readBackup(new Blob([archive]),current,source)
  const ledger=local?.ledger
  if(!local?.saved||!ledger?.ok||ledger.staged||ledger.migrationPending!==false||
    ledger.migrationLog?.length!==1||ledger.events.length||
    !sameProgress(ledger.next.migrations,base.migrations)||!current())return
  const {slot}=base.saved
  if(!sameProgress(local.saved,{...host.saved,slot}))return
  const here=ledger.next,there=host.journal.ledger
  const log=ledger.migrationLog[0]
  if(ledger.receipt.seq!==log.toSeq||log.fromSeq!==here.slots[1-here.active].seq)return
  for(const i of [0,1]){
    const a=here.slots[here.active^i],b=there.slots[there.active^i]
    if(!a||!b||a.shared.role!=='crew-pack'||a.world!==b.world||!sameProgress(a.shared,b.shared)||
      a.progress.companion!==b.progress.companion||a.progress.visits!==b.progress.visits)return
  }
  const {progress}=await readWorldSave(archive)
  const retained=await readNativeCopy(progress.copies[1-here.active],base.seed)
  const prior=await readNativeCopy(host.copies[1-there.active],base.seed)
  if(!prior||!retained||!current()||
    !sameProgress(retained.candidate.saved,{...prior.candidate.saved,slot}))return
  return {ok:true,events:[],accepted:host.accepted,local:ledger.receipt,host:host.receipt,
    migrations:base.migrations,log:ledger.migrationLog}
}
