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
