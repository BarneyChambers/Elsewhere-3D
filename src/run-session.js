import {mapChanged,runId,backupNotice,gameFormat,exportRun,requireGameWorld} from './saves.js'
import {MAX_SAVE_BYTES,readWorldSave} from '../Elsewhere/src/saves.js'
import {bankChoice,checkpointName} from './save-status.js'
import {failureCode} from './runtime.js'
import {validateSurvivor} from './survivor-save.js'

// A slow catalogue, file read or export may finish after the player has
// left the menu and even returned to another instance of the same screen.
// A later action owns the panel, including its failure and download paths.
export function panelRequest(app){
  const ticket=app.panelTicket={}
  const {game,panelId}=app
  return ()=>app.panelTicket===ticket&&app.game===game&&app.panelId===panelId&&!app.loading
}

// Live exports normally use the worker. If it stopped responding the
// local serializer uses the same generator and compact-file checks. A
// rejected payload or map mismatch must never be retried as a new world.
export async function backupBody(app,selected,current){
  const {game,world}=app
  const state=selected||game?.snapshot()||app.saved
  if(!state||state.format!==gameFormat)throw Error('No valid survivor')
  if(!selected&&game&&world){
    if(state.seed!==game.seed||world.seed!=null&&world.seed!==state.seed||mapChanged(state))
      throw Error('World generator mismatch')
    try{return await world.ask('save',{progress:state})}
    catch(error){
      if(!current())return
      if(world.worker||world.stopped||app.world!==world||/mismatch|unexpected data|invalid reply/i.test(error?.message))
        throw error
    }
  }
  if(current())return exportRun(state)
}

export function exportProblem(error){
  const text=error?.message||''
  if(/generator|matching game|current map|different world/i.test(text))
    return 'Use the matching game to export this save, or open a copy on the current map.'
  if(/gzip|compression support/i.test(text))
    return 'Large backups need browser compression. Keep your local save and update the browser.'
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
  app.saveProblem=''
  try{state=validateSurvivor(structuredClone(g.snapshot()))}
  catch{problem='This survivor could not be validated. Keep your previous save.'}
  let request
  if(state){
    try{request=app.records.put(state)}catch{}
  }
  const write=Promise.resolve(request).catch(()=>null)
  app.lastWrite=write
  return write.then(result=>{
    if(app.lastWrite!==write||app.game!==g||app.failedRun===g||g.dead)return false
    const saved=result?.saved===true
    app.saveWarning=!saved
    if(saved)app.saved=state
    else{
      app.saveProblem=(problem||'Local storage is full or unavailable.')+priorCheckpoint(app,g)
      g.message('Could not save. Pause and export a backup before leaving.',8)
    }
    if(app.panelId==='pause'){
      const status=saved?'Saved on this device · '+checkpointName(state):
        'Save failed · '+app.saveProblem+' Export a backup before leaving.'
      const copies=saved&&(!result.checkpoint||!result.catalogue)?'Only one local copy. Export a backup.':''
      app.saveStatus([status,copies,backupNotice(state)].filter(Boolean).join(' · '))
    }
    return saved
  })
}

// A portable file is a copy, never an instruction to overwrite a local slot.
// Keep the gameplay nonce intact because it controls deterministic world events.
export async function readBackup(file,current){
  if(file.size===0)throw Error('This file is empty. It contains no saved progress.')
  if(file.size>MAX_SAVE_BYTES)throw Error('Choose a world save no larger than 8 MiB.')
  let text
  try{text=await file.text()}
  catch{throw Error('Could not read this file. Check that it is available and try again.')}
  if(!current())return
  return importOptions(await readWorldSave(text))
}

export function importOptions(data){
  requireGameWorld(data)
  const {seed,camera,progress}=data
  const result={seed,point:[camera.x,camera.y]}
  if(progress==null)return result
  try{result.saved=validateSurvivor(progress,seed)}
  catch(error){result.problem=error.message}
  return result
}

// A retry preserves the same geography, rules and survivor model even
// when the character came from a different file or a postcard.
export function retryRun(g,nonce){
  return {seed:g.seed,mode:g.mode,nonce,outfit:g.outfit,dna:g.dna,point:null,testKit:g.testKit,
    ...(g.mode==='survival'&&{rules:{...g.rules}}),
    ...(g.mode==='horde'&&{siege:!!g.round.siege})}
}

export function copyRun(saved){
  const copy={...saved,slot:crypto.randomUUID()}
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
  const car=source.driving&&source.vehicles?.[source.driving]
  return {seed:saved.seed,mode:saved.mode,nonce:saved.nonce,saved,
    mapCopy:changed&&{street:source.street,floor:source.floor?.id,vehicleY:car?.y,trailerY:source.caravans?.[car?.tow]?.y,
      findBank:findBank&&bankChoice(source),drops:source.drops}}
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
  const saved=validateSurvivor(state,seed)
  // Earlier IndexedDB checkpoints kept an explicitly undefined suspension
  // cache on traffic incidents. Migrate only affected cars in a new copy.
  let vehicles
  for(const [id,v] of Object.entries(saved.vehicles)){
    if(v.ride!==undefined||!Object.hasOwn(v,'ride'))continue
    vehicles??={...saved.vehicles}
    vehicles[id]={...v}
    delete vehicles[id].ride
  }
  return vehicles?{...saved,vehicles}:saved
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
    await records.erase(id)
  }finally{await release()}
}

export async function openRun(records,id,locks){
  // Acquire first. A tab that was sitting at the title screen may have an
  // outdated catalogue by the time Continue is clicked.
  const release=await claimRun(id,locks)
  try{
    const entry=(await records.list()).find(e=>e.id===id)
    if(!entry)throw Error('That save is no longer available. Reopen Saved games.')
    const original=await records.get(entry)
    const saved=validateLocalRun(original,entry.seed)
    if(runId(saved)!==id)throw Error('The selected survivor has changed. Reopen Saved games.')
    // If one source was unreadable we cannot prove that this revision is
    // current. A copy keeps a transient read failure from rolling it back.
    if(entry.degraded||mapChanged(saved)){
      release?.()
      return {saved,degraded:entry.degraded,changed:mapChanged(saved),omittedTrail:!!original.trailPack&&!saved.trailPack}
    }
    return {release,saved}
  }catch(error){release?.();throw error}
}
