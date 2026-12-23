import {MAX_SAVE_BYTES,MAX_CAMPAIGN_BYTES,saveWorld} from '../Elsewhere/src/saves.js'
import {VERSION} from '../Elsewhere/src/world.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {hash} from '../Elsewhere/src/math.js'
import {saveReference} from './save-status.js'

// The sector stream, host and physics currently model the normal waterline.
export function requireGameWorld(data){
  if(data.lakeStage && data.lakeStage!=='current')
    throw Error('Open this lake stage in Elsewhere. The 3D game requires the current water level.')
}

export const gameFormat='elsewhere3d/2'
export const mapChanged=state=>state?.savedGenerator!==undefined&&state.savedGenerator!==GENERATOR_ID

// Exporting an existing run must not require a graphics context, spawning a
// world worker or regenerating the neighbourhood. Never relabel a stale map.
export function exportRun(state){
  if(mapChanged(state))throw Error('Export from the matching game version, or open a copy on the current map first.')
  const source={seed:state.seed,generatorId:GENERATOR_ID,version:VERSION}
  return saveWorld(source,{camera:{x:state.p[0],y:state.p[1],z:17},progress:state,compact:true})
}

export function backupNotice(state){
  if(!state)return ''
  // Count UTF-8 only when pausing. Regular autosaves need no extra encoding.
  const size=new TextEncoder().encode(JSON.stringify(state)).length
  if(size<MAX_SAVE_BYTES*.75)return ''
  const mb=(size/1048576).toFixed(1)
  return mb+' MiB of progress. '+(size>=MAX_CAMPAIGN_BYTES?
    'The expanded backup limit is 32 MiB. Keep this local run and your previous backup.':
    'Export a backup now and keep the game with it. Large saves are compressed and must fit an 8 MiB file.')
}

// Each run has a catalogue entry, a full IndexedDB record and a synchronous
// checkpoint where local storage is available.
// The previous single-slot save remains a compatible last-run checkpoint.
export const saveKey='elsewhere-3d.survivor.2'
const legacyPrefix='elsewhere-3d.local-run.'
export const runId=s=>JSON.stringify(s.slot?[s.seed,s.mode,s.nonce,s.slot]:[s.seed,s.mode,s.nonce])
// The same gameplay nonce can belong to several imported copies. Avoid
// exposing user-provided seeds or settlement names in the download path.
export function backupFilename(state,now=Date.now()){
  const saved=state.savedAt
  // Legacy records may carry a safe integer outside the browser's Date range.
  const at=Number.isSafeInteger(saved)&&saved>0&&saved<=8.64e15?saved:now
  const date=new Date(at).toISOString().replace(/[:.]/g,'')
  const tag=hash(runId(state)).toString(16).padStart(8,'0')
  // Match the visible run number or first group of the copy ID.
  // Keep the suffix for equal numbers in different worlds.
  const label=saveReference(state,true).toLowerCase().replace(' ','-')||'save'
  return 'Elsewhere-3D-backup-'+date+'-'+label+'-'+tag+'.json'
}

export function summary(state,at=state.savedAt||Date.now()){
  const {seed,mode,nonce,town,street,clock,outfit,health}=state
  return {id:runId(state),...(state.postcard&&{postcard:state.postcard}),seed,mode,nonce,town,street,clock,outfit,health,kills:state.stats.kills,at}
}

// An open request can stay pending when another tab has blocked an upgrade.
// Only a completed transaction counts as a confirmed catalogue write.
export class RunStore{
  constructor(){
    this.db=new Promise(resolve=>{
      let finished=false
      const settle=db=>{
        if(finished){db?.close();return}
        finished=true;clearTimeout(timer);resolve(db)
      }
      const timer=setTimeout(()=>settle(null),4000)
      try{
        const req=indexedDB.open('Elsewhere 3D',1)
        req.onupgradeneeded=()=>{
          req.result.createObjectStore('catalogue')
          req.result.createObjectStore('runs')
        }
        req.onsuccess=()=>settle(req.result)
        req.onerror=req.onblocked=()=>settle(null)
      }catch{settle(null)}
    })
  }
  async execute(mode,action){
    const db=await this.db
    if(!db)throw Error('Saved games unavailable')
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(['catalogue','runs'],mode)
      const timer=setTimeout(()=>{
        try{tx.abort()}catch{}
        reject(Error('Storage took too long to respond.'))
      },8000)
      let result
      tx.oncomplete=()=>{clearTimeout(timer);resolve(result?.result)}
      tx.onabort=()=>{clearTimeout(timer);reject(tx.error||Error('Could not save game'))}
      try{result=action(tx.objectStore('catalogue'),tx.objectStore('runs'))}
      catch(error){clearTimeout(timer);tx.abort();reject(error)}
    })
  }
  list(){return this.execute('readonly',index=>index.getAll())}
  get(id){return this.execute('readonly',(_,states)=>states.get(id))}
  put(info,state){
    return this.execute('readwrite',(index,states)=>{
      states.put(state,info.id);index.put(info,info.id)
    })
  }
  died(id){
    return this.execute('readwrite',(index,states)=>{index.delete(id);states.delete(id)})
  }
}

const endedPrefix='elsewhere-3d.ended.'
function read(storage,key,failed){
  try{return JSON.parse(storage.getItem(key))}catch{failed?.();return null}
}
function write(storage,key,value){
  try{storage.setItem(key,JSON.stringify(value));return true}catch{return false}
}
function remove(storage,key){
  try{storage.removeItem(key);return true}catch{return false}
}
function localStore(){
  try{return localStorage}catch{return null}
}

// Every store uses the same revision, including the synchronous page-hide
// checkpoint. Older single-slot saves lack a date. Prefer a dated catalogue
// entry for the same survivor, but retain an unmatched legacy slot.
export class Records{
  constructor(store=new RunStore(),storage=localStore()){
    this.store=store;this.storage=storage
    this.last=0;this.ended=new Set()
  }
  async list(){
    let entries=[]
    let degraded=!this.storage
    try{entries=await this.store.list()}catch{degraded=true}
    const latest=new Map()
    const localValue=key=>read(this.storage,key,()=>{degraded=true})
    const add=(info,source)=>{
      if(!info?.id||!Number.isSafeInteger(info.at)||info.at<0||info.at>8.64e15||
        this.ended.has(info.id)||localValue(endedPrefix+info.id))return
      this.last=Math.max(this.last,info.at||0)
      if(!latest.has(info.id)||latest.get(info.id).at<info.at)latest.set(info.id,{...info,source})
    }
    for(const info of entries)add(info,'catalogue')
    const storage=this.storage
    try{
      for(let k=0;k<storage.length;k++){
        const key=storage.key(k)
        if(!key?.startsWith(legacyPrefix))continue
        const local=localValue(key)
        if(local?.state&&key===legacyPrefix+runId(local.state)&&local.info?.id===runId(local.state))add(local.info,key)
      }
    }catch{degraded=true}
    const checkpoint=localValue(saveKey)
    if(checkpoint?.stats)add(summary(checkpoint,checkpoint.savedAt||0),saveKey)
    if(degraded)for(const item of latest.values())item.degraded=true
    return [...latest.values()].sort((a,b)=>b.at-a.at)
  }
  async get(entry){
    const {id,source}=entry
    const state=source==='catalogue'?await this.store.get(id):
      source===saveKey?read(this.storage,saveKey):read(this.storage,legacyPrefix+id)?.state
    if(!state||runId(state)!==id||this.ended.has(id)||read(this.storage,endedPrefix+id))
      throw Error('This survivor is no longer available. Reopen Saved games.')
    return state
  }
  async put(state){
    const id=runId(state)
    if(this.ended.has(id))return {saved:false}
    state.savedGenerator=GENERATOR_ID
    state.savedAt=this.last=Math.max(Date.now(),this.last+1)
    const info=summary(state)
    // Page hide cannot await a transaction. Use independent synchronous
    // slots so a tab playing another survivor cannot evict our only copy.
    const checkpoint=write(this.storage,legacyPrefix+id,{info,state})
    let catalogue=false
    try{
      await this.store.put(info,state)
      catalogue=true
    }catch{}
    return {saved:checkpoint||catalogue,checkpoint,catalogue}
  }
  // Manual deletion can wait for a transaction. If IndexedDB refuses it,
  // keep every checkpoint and allow the player to retry or export.
  async erase(id){
    const storage=this.storage,previous=read(storage,saveKey)
    await this.store.died(id)
    const cleared=!previous||runId(previous)!==id||remove(storage,saveKey)
    const removed=remove(storage,legacyPrefix+id)
    if(!cleared||!removed)throw Error('A local checkpoint remains. Retry deletion or export the remaining copy.')
    this.ended.add(id)
  }
  async died(id){
    this.ended.add(id)
    // Record the death synchronously before awaiting any queued database
    // writes. A crash between the two must not restore the dead survivor.
    const storage=this.storage
    const marked=write(storage,endedPrefix+id,true)
    const previous=read(storage,saveKey)
    const cleared=!previous||runId(previous)!==id||remove(storage,saveKey)
    const removed=remove(storage,legacyPrefix+id)
    if(!marked)write(storage,endedPrefix+id,true)
    await this.store.died(id)
    if(cleared&&removed)remove(storage,endedPrefix+id)
  }
}

