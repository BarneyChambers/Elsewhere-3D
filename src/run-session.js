import {mapChanged,runId} from './saves.js'
import {validateSurvivor} from './survivor-save.js'

// A portable file is a copy, never an instruction to overwrite a local slot.
// Keep the gameplay nonce intact because it controls deterministic world events.
export function importOptions({seed,camera,progress}){
  const result={seed,point:[camera.x,camera.y]}
  if(progress==null)return result
  try{result.saved=validateSurvivor(progress,seed)}
  catch(error){result.problem=error.message}
  return result
}

export function copyRun(saved){
  const copy={...saved,slot:crypto.randomUUID()}
  delete copy.savedAt
  delete copy.savedGenerator
  return copy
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

export async function openRun(records,id,locks){
  // Acquire first. A tab that was sitting at the title screen may have an
  // outdated catalogue by the time Continue is clicked.
  const release=await claimRun(id,locks)
  try{
    const entry=(await records.list()).find(e=>e.id===id)
    if(!entry)throw Error('That save is no longer available. Reopen Saved games.')
    const saved=validateSurvivor(await records.get(entry),entry.seed)
    if(runId(saved)!==id)throw Error('The selected survivor has changed. Reopen Saved games.')
    // If one source was unreadable we cannot prove that this revision is
    // current. A copy keeps a transient read failure from rolling it back.
    if(entry.degraded||mapChanged(saved)){
      release?.()
      return {saved,degraded:entry.degraded,changed:mapChanged(saved)}
    }
    return {release,saved}
  }catch(error){release?.();throw error}
}
