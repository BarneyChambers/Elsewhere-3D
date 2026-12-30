import {mapChanged,runId,backupNotice,gameFormat,exportRun,requireGameWorld} from './saves.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {MAX_SAVE_BYTES,readWorldSave} from '../Elsewhere/src/saves.js'
import {bankChoice,checkpointName} from './save-status.js'
import {failureCode} from './runtime.js'
import {validateLocalCheckpoint,validateSurvivor} from './survivor-save.js'
import {attemptMark,replaySet,replaySource} from './replay-start.js'
import {readJournalCopy} from './journal-copy.js'
import {tripState} from './postcards.js'
import {bindRestoreLedger} from './world-depth/save/client/bind.js'
import {secondaryRestoreLedger,recoverSecondaryLedger} from './world-depth/save/client/secondary.js'

// A slow catalogue, file read or export may finish after the player has
// left the menu and even returned to another instance of the same screen.
// A later action owns the panel, including its failure and download paths.
export function panelRequest(app){
  const ticket=app.panelTicket={}
  const {game,panelId}=app
  return ()=>app.panelTicket===ticket&&app.game===game&&app.panelId===panelId&&!app.loading
}

// Compare the parsed data directly for local conflicts and requested
// exports, avoiding two more strings the size of a campaign.
export function sameProgress(actual,expected){
  if(actual===expected)return true
  if(!actual||!expected||typeof actual!=='object'||typeof expected!=='object')return false
  if(Array.isArray(actual))return Array.isArray(expected)&&actual.length===expected.length&&
    actual.every((item,i)=>sameProgress(item,expected[i]))
  if(Array.isArray(expected))return false
  const keys=Object.keys(actual)
  return keys.length===Object.keys(expected).length&&
    keys.every(k=>Object.hasOwn(expected,k)&&sameProgress(actual[k],expected[k]))
}

// A positive worker reply only guarantees a non-empty string. Reopen the
// actual native file, including compressed saves, before offering a download.
// A valid file for another survivor or an earlier tick is still a failure.
async function verifyBackup(text,state){
  try{
    const {seed,progress,camera,lakeStage}=await readWorldSave(text)
    if(!lakeStage&&seed===state.seed&&camera.x===state.p[0]&&camera.y===state.p[1]&&
      sameProgress(validateSurvivor(progress,seed),state))return text
  }catch{/* Never replace a rejected worker result with a different save. */}
  throw Object.assign(Error('Could not verify the exported checkpoint.'),{code:'BACKUP_VERIFICATION'})
}

// A stopped worker can fall back to the local serializer. Keep one frozen
// point in play time even if the simulation advances during that request.
export async function backupBody(app,selected,current){
  const {game,world}=app
  const state=selected||(game?validateLocalCheckpoint(structuredClone(game.snapshot())):app.saved)
  if(!state||state.format!==gameFormat)throw Error('No valid survivor')
  let text
  if(!selected&&game&&world){
    if(state.seed!==game.seed||world.seed!=null&&world.seed!==state.seed||mapChanged(state))
      throw Error('World generator mismatch')
    try{text=await world.ask('save',{progress:state})}
    catch(error){
      if(!current())return
      if(world.worker||world.stopped||app.world!==world||/mismatch|unexpected data|invalid reply/i.test(error?.message))
        throw error
      text=await exportRun(state)
    }
  }else if(current())text=await exportRun(state)
  if(current())return verifyBackup(text,state)
}

export function exportProblem(error){
  const text=error?.message||''
  if(error?.code==='BACKUP_VERIFICATION')
    return 'Backup failed its check. No file was downloaded. Retry or export the last confirmed checkpoint from Saved games.'
  if(/generator|matching game|current map|different world/i.test(text))
    return 'Use the matching game to export this save, or open a copy on the current map.'
  if(/gzip|compression support/i.test(text))
    return 'Large backups need browser compression. Keep your local save and update the browser.'
  if(/32 MiB/i.test(text))return 'This backup exceeds the 32 MiB expanded file limit. Keep your local save and previous backup.'
  if(error?.code==='SAVE_TOO_LARGE'||/MiB/i.test(text))
    return 'This backup exceeds the file limit. Keep your local save and previous backup.'
  return 'Backup unavailable. Retry the export here or use Saved games to export the last confirmed checkpoint.'
}

function priorCheckpoint(app,g){
  return app.saved&&runId(app.saved)===runId(g)?' Last confirmed on this device · '+checkpointName(app.saved)+'.':''
}

// Invalidate the damaged run before panel changes, blur or pagehide can
// request another write. A menu change cannot make it playable again.
export function stopRun(app,error){
  const g=app.game,room=!!app.online
  const details=failureCode(app,error)
  app.failedRun=g
  if(g)g.ready=false
  app.panelTicket=null
  app.playing=app.packChanged=false
  let checkpoint=''
  if(!room&&g&&app.saved){
    try{if(runId(app.saved)===runId(g))checkpoint=checkpointName(app.saved)}catch{}
  }
  return {...details,room,checkpoint}
}

// Write the synchronous checkpoint in this call, including on pagehide.
// Neither a validation failure nor a storage rejection owns the old save.
// An older completion can never replace the latest status or release a
// different survivor's selection.
export function saveLocal(app,g){
  if(app.failedRun===g||app.panelId==='error')return Promise.resolve(false)
  let state,problem=''
  delete g.checkpointReceipt
  app.saveProblem=''
  try{state=validateLocalCheckpoint(structuredClone(g.snapshot()))}
  catch{problem='This survivor could not be validated. Keep your previous save.'}
  let request
  if(state){
    try{request=app.records.put(state)}catch{}
  }
  // A failed validation can follow a still-pending valid checkpoint.
  // Keep its claim until that earlier transaction settles.
  const write=request?Promise.resolve(request).catch(()=>null):Promise.resolve(app.lastWrite).then(()=>null,()=>null)
  app.lastWrite=write
  return write.then(result=>{
    if(app.game!==g||app.failedRun===g||g.dead)return false
    const saved=result?.saved===true
    if(app.lastWrite!==write){
      // A follow-up can fail validation before a good transaction
      // commits. Keep the actual receipt without replacing newer UI.
      if(saved&&runId(state)===runId(g)&&(!app.saved||runId(app.saved)!==runId(g)||state.savedAt>app.saved.savedAt))
        app.saved=state
      return false
    }
    app.saveWarning=!saved
    if(saved){
      app.saved=state
      app.singleCopy=!result.checkpoint||!result.catalogue
    }
    else{
      app.saveProblem=result?.conflict?'This save changed in another tab. Export this survivor before leaving.':
        (problem||'Local storage is full or unavailable.')+priorCheckpoint(app,g)
      g.message('Could not save. Pause and export a backup before leaving.',8)
    }
    if(app.panelId==='pause'||app.panelId==='victory'||app.panelId==='success'){
      const status=saved?'Saved on this device · '+checkpointName(state):
        'Save failed · '+app.saveProblem+' Export a backup before leaving.'
      const copies=saved&&app.singleCopy?'Only one local copy. Export a backup.':''
      g.checkpointReceipt=[status,copies,backupNotice(state)].filter(Boolean).join(' · ')
      app.saveStatus(g.checkpointReceipt)
    }
    return saved
  })
}

async function fileDigest(bytes){
  const hash=await globalThis.crypto.subtle.digest('SHA-256',bytes)
  return Array.from(new Uint8Array(hash),v=>v.toString(16).padStart(2,'0')).join('')
}

// The storage owner retains the original local record and the explicit copy
// launch separately from the new portable file. Reopen both before recording
// a migration. Neither a link nor an imported file can opt itself in.
async function migrationCopy(data,text,original,launch){
  const candidate=importOptions(data)
  const refuse=()=>({seed:candidate.seed,point:candidate.point,
    problem:'Could not confirm this migration. Keep the original and reopen a separate copy.'})
  if(!candidate.saved||typeof original!=='string'||!launch?.mapCopy)return refuse()
  let before
  try{
    const {info,state}=JSON.parse(original)
    before=validateLocalRun(state,info.seed)
    if(info.id!==runId(before)||info.seed!==before.seed||info.nonce!==before.nonce||
      info.mode!==before.mode||info.at!==before.savedAt||!mapChanged(before)||
      typeof before.savedGenerator!=='string'||!/^[0-9a-f]{64}$/.test(before.savedGenerator))return refuse()
  }catch{return refuse()}
  const after=candidate.saved,copy=runId(after)
  if(typeof after.slot!=='string'||!after.slot||runId(before)===copy||
    launch.seed!==before.seed||launch.mode!==before.mode||launch.nonce!==before.nonce||
    !launch.saved||runId(launch.saved)!==copy||typeof launch.mapCopy.findBank!=='boolean')return refuse()
  const terrain=copyTerrain(before,launch.mapCopy.findBank)
  // A persisted launch omits undefined heights on foot.
  for(const k of Object.keys(terrain))if(terrain[k]===undefined&&!Object.hasOwn(launch.mapCopy,k))delete terrain[k]
  if(!sameProgress(launch.mapCopy,terrain))return refuse()
  const expected={...before,slot:after.slot}
  delete expected.savedAt
  delete expected.savedGenerator
  delete expected.runStart
  // Only the explicit copy's slot and the removed source metadata are
  // authorised here. A valid export of a different survivor is still wrong.
  if(!sameProgress(expected,launch.saved)||!sameProgress(expected,after))return refuse()
  const encoder=new TextEncoder(),key=id=>JSON.stringify([id,before.seed,'world',1])
  const entry=Object.freeze({copy,from:key(before.savedGenerator),to:key(GENERATOR_ID),
    sourceDigest:await fileDigest(encoder.encode(original)),targetDigest:await fileDigest(encoder.encode(text))})
  return {...candidate,migrations:Object.freeze([entry])}
}

// Both the room owner and importer reopen and hash the exact native bytes.
// A caller-supplied digest or a separately decoded survivor cannot substitute.
export async function readNativeCopy(text,seed){
  if(typeof text!=='string'||text.length>MAX_SAVE_BYTES)return
  const bytes=new TextEncoder().encode(text)
  if(bytes.length>MAX_SAVE_BYTES)return
  const decoded=await readWorldSave(text)
  if(decoded.seed!==seed)return
  const candidate=importOptions(decoded)
  if(!candidate.saved)return
  return {candidate,digest:await fileDigest(bytes)}
}

// A portable file is a copy, never an instruction to overwrite a local slot.
// Keep the gameplay nonce intact because it controls deterministic world events.
// A storage owner can supply the original native file, the independently
// published {active,slot,digest} and an input frame. Migrated checkpoints
// also retain migrations on that marker. Never take authority from the archive.
async function readLedgerBackup(data,source,current){
  requireGameWorld(data)
  const {seed,progress,camera}=data
  const point=[camera.x,camera.y]
  const state=progress?.checkpoint
  const problem=(reason,field,ledger)=>({
    seed,point,problem:'This checkpoint could not be verified. Keep the original. Open it in the matching version or migrate a separate copy.',
    ledger:ledger??{ok:false,next:state,events:[],reason,receipt:{field,recovery:'preserve_original'},
      staged:false,published:null}
  })
  if(!progress||Object.keys(progress).length!==2||!Object.hasOwn(progress,'checkpoint')||
    !Array.isArray(progress.copies)||progress.copies.length!==2)return problem('invalid_archive','progress')
  const value=(row,key)=>row&&typeof row==='object'?Object.getOwnPropertyDescriptor(row,key)?.value:undefined
  const baseFile=value(source,'baseFile'),frame=value(source,'frame'),published=value(source,'published')
  if(typeof baseFile!=='string'||!frame||!published)return problem('missing_provider','source')
  // The SAVE owner checks changes and counts. The native file must already
  // contain that cargo. Never grant it a second time while opening a copy.
  function matches(saved,record){
    const {entity,cargo,count,role,siteId}=record.shared
    if(role==='crew-pack'&&(!saved.partner?.joined||saved.partner.id!==entity||siteId!==entity||
      record.progress.visits!==(saved.fieldNotes?.length??0)))return false
    const box=saved.cache&&Object.hasOwn(saved.cache,entity)&&saved.cache[entity]
    return !!box&&(Object.hasOwn(box,cargo)?box[cargo]:0)===count&&
      saved.partner?.id===record.progress.companion&&runId(saved)===record.progress.lead
  }
  const base=await readNativeCopy(baseFile,seed).catch(()=>null)
  if(!base)return problem('invalid_base','source.baseFile')
  const ledger=bindRestoreLedger(state,frame,{seed,lead:runId(base.candidate.saved),baseDigest:base.digest})
  if(!ledger.ok)return problem(ledger.reason,ledger.receipt.field,ledger)
  if(!matches(base.candidate.saved,frame.context.base))return problem('base_mismatch','context.base')
  const index=ledger.published,slot=state.slots[index]
  if(value(published,'active')!==index||!sameProgress(slot,value(published,'slot')))
    return problem('checkpoint_conflict','published.slot')
  const migrations=value(published,'migrations')
  if((state.migrations.length||migrations!==undefined)&&!sameProgress(state.migrations,migrations))
    return problem('checkpoint_conflict','published.migrations')
  if(slot.shared.role==='crew-pack'&&state.migrations.length&&state.migrations.at(-1).copy!==slot.lead)
    return problem('checkpoint_conflict','published.migrations')
  const file=progress.copies[index]
  const selected=file===baseFile?base:await readNativeCopy(file,seed).catch(()=>null)
  // While staging, the host approved the proposed next file. The published
  // slot is still the previous one and no survivor is returned below.
  if(!selected||value(published,'digest')!==selected.digest||!matches(selected.candidate.saved,slot)||
    !ledger.staged&&ledger.nativeDigest!==undefined&&ledger.nativeDigest!==selected.digest)
    return problem('native_conflict','progress.copies.'+index)
  // In the crew archive a lead.visit appends a companion trail note.
  // The cargo may be identical in adjacent checkpoints. Compare with
  // the reopened base, preserving any unrelated notes already present.
  if(slot.shared.role==='crew-pack'){
    const before=base.candidate.saved,after=selected.candidate.saved
    const previous=before.fieldNotes??[],notes=after.fieldNotes??[]
    // The native transfer stows the tracked units from the lead's bag.
    // No ledger operation modifies the rest of this companion's pack.
    const {entity,cargo,count}=slot.shared
    const moved=count-frame.context.base.shared.count
    const pack={...before.cache[entity]}
    if(moved)pack[cargo]=count
    const conflict=()=>problem('native_conflict','progress.copies.'+index)
    const unsupported=()=>({...conflict(),unsupportedTransfer:true})
    if(!sameProgress(pack,after.cache[entity]))return conflict()
    const inventory=value(published,'inventory')
    if(inventory===undefined){
      // Legacy copies have no independent action record. Never relax the
      // original conservative check for those files or a portable import.
      if((before.bag[cargo]??0)-(after.bag[cargo]??0)!==moved)return unsupported()
    }else{
      // Only the host's retained publication supplies this interval. A bag
      // can change before, between or after stows. The companion count must
      // still follow exactly from the last accepted native checkpoint.
      const prior=state.slots[1-index],rows=value(inventory,'rows')
      if(frame.mode!=='host'||ledger.nativeDigest!==selected.digest||!prior||
        prior.seq>=slot.seq||!Array.isArray(rows))return conflict()
      const old=await readNativeCopy(progress.copies[1-index],seed).catch(()=>null)
      if(!old||old.digest!==value(inventory,'prior')||!matches(old.candidate.saved,prior))return conflict()
      let total=prior.shared.count
      for(const row of rows){
        if(value(row,'entity')!==entity||value(row,'cargo')!==cargo)return conflict()
        const from=value(row,'from'),to=value(row,'to'),held=value(row,'held'),left=value(row,'left')
        if(![from,to,held,left].every(n=>Number.isSafeInteger(n)&&n>=0)||
          from!==total||to<=from||held-left!==to-from)return unsupported()
        total=to
      }
      if(total!==count)return unsupported()
    }
    const added=slot.progress.visits-frame.context.base.progress.visits
    if(notes.length!==previous.length+added||!sameProgress(previous,notes.slice(0,previous.length))||
      notes.slice(previous.length).some(note=>note.kind!=='Trail'))
      return problem('native_conflict','progress.copies.'+index)
  }
  if(ledger.staged)return {seed,point,ledger,problem:'A newer checkpoint is pending. Reopen after it has been published.'}
  // Only the importing profile can request this cross-check. A portable
  // file cannot supply its own journal, enqueue work or publish a marker.
  if(Object.hasOwn(source,'secondary')){
    const retained=value(source,'secondary')
    const journal=value(retained,'journal'),id=value(retained,'id')
    const operation={id,input:frame.input}
    let secondary=recoverSecondaryLedger(journal,operation,frame.context,frame.mode==='host'?ledger:null)
    if(!secondary.ok)return problem(secondary.reason,'source.secondary')
    const verified=secondary.next.ledger
    if(secondary.send||!secondary.receipt||!sameProgress(secondary.receipt,ledger.receipt)||
       verified.active!==index||!sameProgress(verified.slots[index],slot)||
       !sameProgress(verified.migrations,state.migrations))
      return problem('checkpoint_conflict','source.secondary')
    if(secondary.replace){
      // Only storage can compare and replace the entire previous journal.
      // Close and reopen it before handing out a survivor. If the write was
      // durable but its reply was lost, a later open reads the old receipt.
      const replace=value(retained,'replaceJournal'),reopen=value(retained,'readJournal')
      if(typeof replace!=='function'||typeof reopen!=='function')
        return problem('checkpoint_conflict','source.secondary.journal')
      if(!current())return
      try{
        if(await replace(secondary.replace,secondary.next)!==true)
          return problem('checkpoint_conflict','source.secondary.journal')
        const recovered=secondaryRestoreLedger(await reopen(),operation,frame.context)
        if(!recovered.ok||recovered.send||!sameProgress(recovered.receipt,ledger.receipt)||
          !sameProgress(recovered.next,secondary.next))return problem('checkpoint_conflict','source.secondary.journal')
        secondary=recovered
      }catch{return problem('journal_unavailable','source.secondary.journal')}
    }
    return {...selected.candidate,ledger,secondary}
  }
  return {...selected.candidate,ledger}
}

export async function readBackup(file,current,source){
  if(file.size===0)throw Error('This file is empty. It contains no saved progress.')
  if(file.size>MAX_SAVE_BYTES)throw Error('Choose a world save no larger than 8 MiB.')
  let text
  try{text=await file.text()}
  catch{throw Error('Could not read this file. Check that it is available and try again.')}
  if(!current())return
  const data=await readWorldSave(text)
  if(!current())return
  const progress=data.progress
  const archive=progress&&Object.hasOwn(progress,'checkpoint')&&Object.hasOwn(progress,'copies')
  if(archive&&Object.hasOwn(progress,'journal')){
    const copy=await readJournalCopy(data,source,current,readLedgerBackup,sameProgress)
    if(current())return copy
    return
  }
  if(source===undefined&&!archive)return importOptions(data)
  const migrating=!archive&&source&&Object.hasOwn(source,'original')&&
    Object.hasOwn(source,'launch')&&Reflect.ownKeys(source).length===2
  const preview=migrating?await migrationCopy(data,text,
    Object.getOwnPropertyDescriptor(source,'original').value,
    Object.getOwnPropertyDescriptor(source,'launch').value):await readLedgerBackup(data,source,current)
  if(current())return preview
}

export function importOptions(data){
  requireGameWorld(data)
  const {seed,camera,progress}=data
  const result={seed,point:[camera.x,camera.y]}
  if(progress==null)return result
  try{
    const saved=validateSurvivor(progress,seed)
    if(mapChanged(saved))throw Error('This survivor belongs to a different map version. Open the original backup with its matching game.')
    result.saved=saved
  }
  catch(error){result.problem=error.message}
  return result
}

// A retry preserves the same geography, rules and survivor model even
// when the character came from a different file or a postcard.
export function retryRun(g,nonce){
  return {seed:g.seed,mode:g.mode,nonce,outfit:g.outfit,dna:g.dna,point:null,testKit:g.testKit,
    ...g.human&&{human:g.human},
    ...(g.mode==='survival'&&{rules:{...g.rules}}),
    ...(g.mode==='horde'&&{siege:!!g.round.siege}),
    ...(g.mode==='horde'&&g.round.profile&&{hordeProfile:g.round.profile})}
}

// Replay the original draw in a separate slot. The local death screen and
// a finished set have different actions. App.start saves a living winner
// before releasing the slot. A postcard always uses its packaged inventory.
export function restartRun({game:g,panelId,online},choice,trips){
  if(online||!g||g.benchmark||g.serverReplica)return
  let source
  if(panelId==='victory'&&choice==='saveReplay')source=replaySet(g)
  if(panelId==='death'&&g.dead){
    if(choice==='retry')return retryRun(g,crypto.getRandomValues(new Uint32Array(1))[0])
    if(choice==='replayStart')source=replaySource(g,trips)
  }
  if(!source)return
  const previous=attemptMark(g)
  if(source.postcard){
    const saved=tripState(trips,source.postcard,true,g.nonce)
    if(!saved)return
    saved.slot??=freshSlot()
    saved.runStart={town:saved.town.slice(0,120),previous}
    return {seed:g.seed,mode:g.mode,nonce:g.nonce,saved}
  }
  return {...retryRun(g,g.nonce),slot:freshSlot(),point:source.point,visit:source.visit,facing:source.facing,previous}
}

function freshSlot(){
  if(crypto.randomUUID)return crypto.randomUUID()
  // Local play can run in a context without Web Locks or randomUUID.
  const bytes=crypto.getRandomValues(new Uint8Array(16))
  bytes[6]=(bytes[6]&15)|64
  bytes[8]=(bytes[8]&63)|128
  const hex=Array.from(bytes,n=>n.toString(16).padStart(2,'0')).join('')
  return [hex.slice(0,8),hex.slice(8,12),hex.slice(12,16),hex.slice(16,20),hex.slice(20)].join('-')
}

export function copyRun(saved){
  const copy={...saved,slot:freshSlot()}
  delete copy.savedAt
  delete copy.savedGenerator
  return copy
}

// Sector activation settles vehicles and supplies onto the new ground
// before recovery runs. Keep their original heights for this load and its
// retries only. Neither a failed load nor a new save may mutate the source.
export function copyStart(source,findBank=true){
  const changed=mapChanged(source)
  const saved=copyRun(changed?structuredClone(source):source)
  // The original town draw may lead elsewhere on this map. Don't label
  // it a repeat of the previous attempt or carry over a misleading mark.
  if(changed)delete saved.runStart
  return {seed:saved.seed,mode:saved.mode,nonce:saved.nonce,saved,
    mapCopy:changed&&copyTerrain(source,findBank)}
}
function copyTerrain(source,findBank){
  const car=source.driving&&source.vehicles?.[source.driving]
  return {street:source.street,floor:source.floor?.id,vehicleY:car?.y,trailerY:source.caravans?.[car?.tow]?.y,
    findBank:findBank&&bankChoice(source),drops:source.drops}
}

// Only a local slot carries the map revision recorded by Records.put.
// Leave the original slot intact. Older trail coordinates and recipes
// cannot be installed on this map, even if the pack was disabled.
export function validateLocalRun(state,seed){
  const data=state?.trailPack?.data
  if(data&&mapChanged(state)&&data.seed===state.seed&&data.generator===state.savedGenerator&&
    typeof data.generator==='string'&&/^[a-f0-9]{64}$/.test(data.generator)){
    state={...state}
    delete state.trailPack
  }
  return validateLocalCheckpoint(state,seed)
}

// Hold the lock until the last transaction completes, including on death.
// If Web Locks are unavailable, only allow play from an independent copy.
export function claimRun(id,locks=globalThis.navigator?.locks){
  if(!locks)return Promise.resolve(null)
  return new Promise((resolve,reject)=>{
    const done=locks.request('elsewhere3d:'+id,{ifAvailable:true},lock=>{
      if(!lock){resolve(null);return}
      return new Promise(release=>resolve(()=>{release();return done}))
    }).catch(reject)
  }).catch(()=>null)
}

function holdSlot(records,entry,release){
  return release&&records.hold?records.hold(entry,release):release
}

// The gameplay nonce can repeat, even for ordinary new games. Do not
// claim an existing survivor simply because nobody is playing right now.
export async function claimStart(records,source,locks){
  const id=runId(source),release=await claimRun(id,locks)
  if(release){
    try{
      if(!await records.occupied(id))return {slot:source.slot,release:holdSlot(records,{id},release)}
    }catch{/* An unavailable identity is never safe to reuse. */}
    await release()
  }
  const slot=freshSlot(),copy=runId({...source,slot}),claim=await claimRun(copy,locks)
  try{return {slot,release:holdSlot(records,{id:copy},claim)}}
  catch(error){await claim?.();throw error}
}

// Try only checkpoints for this exact slot, newest first. A damaged
// database record must not hide a healthy page-hide checkpoint. Read a
// previous revision only if no copy of the latest revision can be used.
export async function readCheckpoint(records,entry){
  const choices=[]
  let problem
  for(const option of [entry,...entry.others||[]]){
    if(option.id!==entry.id||option.at>entry.at)continue
    if(choices.length&&option.at<choices[0].at)break
    try{
      const original=await records.get(option)
      const saved=validateLocalRun(original,option.seed)
      if(runId(saved)!==entry.id)throw Error('The selected survivor has changed. Reopen Saved games.')
      if(choices.some(c=>sameProgress(c.saved,saved)))continue
      choices.push({saved,at:option.at,source:option.source,changed:mapChanged(saved),
        omittedTrail:!!original.trailPack&&!saved.trailPack})
    }catch(error){problem??=error}
  }
  if(!choices.length)throw problem||Error('No readable checkpoint. Try a previous backup.')
  const recovery=!!problem||!!entry.damaged||choices.length>1||entry.at>=8.64e15
  return {...choices[0],recovery,latest:entry.at,degraded:entry.degraded,...(choices.length>1&&{choices})}
}

function matchesPreview(result,preview){
  const at=preview.at??preview.saved.savedAt
  return (result.choices||[result]).some(c=>(at===undefined||c.at===at)&&sameProgress(c.saved,preview.saved))
}

// Portable backups stand on their own. Another tab can save, delete
// or end a local run while this one compares checkpoints. Require the
// exact progress, including undated legacy saves and same-date conflicts.
export async function confirmCheckpoint(records,preview){
  const id=runId(preview.saved),latest=preview.latest??preview.saved.savedAt
  let result,limited
  try{
    const entry=(await records.list(id)).find(e=>e.id===id)
    limited=entry?.degraded&&!preview.degraded
    if(entry&&!limited&&(latest===undefined||entry.at===latest))
      result=await readCheckpoint(records,entry)
  }catch{/* A failed read cannot authorize a copy from memory. */}
  if(limited)throw Error('One save location is unavailable. Reopen Saved games to review the remaining copy.')
  if(!result||!matchesPreview(result,preview))
    throw Error('This local save changed or is unavailable. Reopen Saved games and choose again.')
  if(result.recovery&&!preview.recovery||result.choices&&!preview.choices)
    throw Error('This save needs review. Reopen Saved games and choose a checkpoint.')
}

// A well-formed save can still repeatedly stop play. Only the failed
// local session can request this review. Recheck the live slot under a
// claim both for the preview and when the player acts on that preview.
export async function earlierCheckpoint(records,selection,locks,preview){
  if(!selection?.stopped)throw Error('No stopped session to recover.')
  const {id,at}=selection,release=await claimRun(id,locks)
  if(!release)throw Error('Close other tabs using this survivor before recovering it.')
  try{
    const entry=(await records.list(id)).find(e=>e.id===id)
    if(!entry||entry.degraded||entry.at!==at)
      throw Error('This save changed or is unavailable. Reopen Saved games.')
    const [prior,...others]=(entry.others||[]).filter(e=>e.at<at)
    if(!prior)throw Error('No earlier checkpoint remains for this survivor.')
    const result=await readCheckpoint(records,{...prior,others})
    if(preview&&!matchesPreview(result,preview))
      throw Error('The earlier checkpoint changed. Reopen Saved games.')
    return {...result,latest:at,recovery:true,stopped:selection}
  }finally{await release()}
}

// A selection can be minutes old when the player confirms. Acquire the
// same lock used for play, then compare the displayed revision again.
export async function deleteRun(records,selection,locks){
  if(!selection?.id)throw Error('Select a saved survivor first.')
  const {id,at}=selection
  const release=await claimRun(id,locks)
  if(!release)throw Error('Cannot lock this survivor. Close other tabs or use a browser with Web Locks.')
  try{
    const entry=(await records.list()).find(e=>e.id===id)
    if(!entry||entry.at!==at)throw Error('Saved games changed. Check the list and choose again.')
    if(entry.degraded||selection.degraded)throw Error('Cannot check all local saves. Restore storage access and try again.')
    const current=await records.get(entry)
    if((current.savedAt??0)!==at)throw Error('The checkpoint changed. Check the list and choose again.')
    await records.erase(id,entry)
  }finally{await release()}
}

export async function openRun(records,id,locks){
  // Acquire first. A tab that was sitting at the title screen may have an
  // outdated catalogue by the time Continue is clicked.
  const release=await claimRun(id,locks)
  try{
    const entry=(await records.list(id)).find(e=>e.id===id)
    if(!entry)throw Error('That save is no longer available. Reopen Saved games.')
    const result=await readCheckpoint(records,entry)
    // If one source was unreadable we cannot prove that this revision is
    // current. A copy keeps a transient read failure from rolling it back.
    if(entry.degraded||result.changed||result.recovery){
      release?.()
      return result
    }
    return {release:holdSlot(records,entry,release),...result}
  }catch(error){release?.();throw error}
}
