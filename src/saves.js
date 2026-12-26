import {SAVE_SCHEMA,MAX_SAVE_BYTES,MAX_CAMPAIGN_BYTES,saveWorld} from '../Elsewhere/src/saves.js'
import {VERSION} from '../Elsewhere/src/world.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {hash} from '../Elsewhere/src/math.js'
import {saveReference} from './save-status.js'
import {roundLabel} from './horde-rules.js'

// The sector stream, host and physics currently model the normal waterline.
export function requireGameWorld(data){
  if(data.lakeStage && data.lakeStage!=='current')
    throw Error('Open this lake stage in Elsewhere. The 3D game requires the current water level.')
}

export const gameFormat='elsewhere3d/2'
export const mapChanged=state=>state?.savedGenerator!==undefined&&state.savedGenerator!==GENERATOR_ID

const cameraFor=state=>({x:state.p[0],y:state.p[1],z:17})

// Exporting an existing run must not require a graphics context, spawning a
// world worker or regenerating the neighbourhood. Never relabel a stale map.
export function exportRun(state){
  if(mapChanged(state))throw Error('Export from the matching game version, or open a copy on the current map first.')
  const source={seed:state.seed,generatorId:GENERATOR_ID,version:VERSION}
  return saveWorld(source,{camera:cameraFor(state),progress:state,compact:true})
}

// Include the native envelope, camera and a fixed-width placeholder for
// the digest. The expanded limit applies to the whole UTF-8 file.
export function backupBytes(state){
  const world={schema:SAVE_SCHEMA,version:VERSION,generator:GENERATOR_ID,seed:state.seed,
    camera:cameraFor(state),layers:{},progress:state}
  return new TextEncoder().encode(JSON.stringify({checksum:'0'.repeat(64),world})).length
}

export function backupNotice(state){
  if(!state)return ''
  // Regular autosaves need no extra encoding.
  const size=backupBytes(state)
  if(size<MAX_SAVE_BYTES*.75)return ''
  const mb=(size/1048576).toFixed(1)+' MiB before compression. '
  if(size>MAX_CAMPAIGN_BYTES)return mb+'Over the 32 MiB backup limit. Keep this local run and your previous backup.'
  if(size>MAX_SAVE_BYTES&&(!globalThis.CompressionStream||!globalThis.DecompressionStream))
    return mb+'A backup now needs browser compression. Keep the local run and update the browser.'
  if(size>=MAX_CAMPAIGN_BYTES*.9)
    return mb+'Near the 32 MiB limit. Export a backup now. The compressed file must fit 8 MiB.'
  return mb+'Export a backup now and keep the game with it. Large saves are compressed and must fit an 8 MiB file.'
}

// Each run has a catalogue entry, a full IndexedDB record and a synchronous
// checkpoint where local storage is available.
// The previous single-slot save remains a compatible last-run checkpoint.
export const saveKey='elsewhere-3d.survivor.2'
const legacyPrefix='elsewhere-3d.local-run.'
export const runId=s=>JSON.stringify(s.slot?[s.seed,s.mode,s.nonce,s.slot]:[s.seed,s.mode,s.nonce])
// The same gameplay nonce can belong to several imported copies. Avoid
// exposing user-provided seeds or settlement names in the download path.
export function backupFilename(state,now=Date.now(),choices){
  const saved=state.savedAt
  // Legacy records may carry a safe integer outside the browser's Date range.
  const at=Number.isSafeInteger(saved)&&saved>0&&saved<=8.64e15?saved:now
  const date=new Date(at).toISOString().replace(/[:.]/g,'')
  const tag=hash(runId(state)).toString(16).padStart(8,'0')
  // Match the visible run number or first group of the copy ID.
  // Keep the suffix for equal numbers in different worlds.
  const label=saveReference(state,true).toLowerCase().replace(' ','-')||'save'
  // Conflicting checkpoints share both timestamp and slot. Use the same
  // number shown in the review, never the source key (it contains a seed).
  const index=choices?.findIndex(c=>c.saved===state)
  const suffix=index>=0?'-checkpoint-'+(index+1)+'-of-'+choices.length:''
  return 'Elsewhere-3D-backup-'+date+'-'+label+'-'+tag+suffix+'.json'
}

export function summary(state,at=state.savedAt||Date.now()){
  const {seed,mode,nonce,town,street,clock,outfit,health}=state
  const roundStatus=roundLabel(state)
  return {id:runId(state),...(state.postcard&&{postcard:state.postcard}),...(roundStatus&&{roundStatus}),
    seed,mode,nonce,town,street,clock,outfit,health,kills:state.stats.kills,at}
}

const validRevision=at=>Number.isSafeInteger(at)&&at>=0
const validDate=at=>validRevision(at)&&at<=8.64e15
const byDate=(a,b)=>(validDate(b.at)?b.at:-1)-(validDate(a.at)?a.at:-1)
// Existing run IDs are strings. A distinct compound key keeps one prior
// checkpoint without a database upgrade or another row in Saved games.
const previousKey=id=>['previous',id]
const rotation=5*60*1000
const catalogueAt=entry=>[entry,...entry.others||[]].find(v=>v.source==='catalogue')?.at??null
const changedHead=(old,expected)=>expected!==undefined&&(old?old.at:null)!==expected
function matches(value,id){
  try{return !!value&&runId(value)===id}catch{return false}
}

function summaryMatches(info){
  try{
    // Older catalogue rows put the copy slot exclusively in the key.
    const [seed,mode,nonce]=JSON.parse(info.id)
    return seed===info.seed&&mode===info.mode&&(info.nonce===undefined||nonce===info.nonce)
  }catch{return false}
}

// Read keys in the same transaction as the summaries. A lost index
// must not make a valid run look vacant, or let an incorrect id point
// at another survivor. Do not clone healthy campaign-sized payloads.
function catalogue(index,states,only){
  const entries=only?index.getAll(only):index.getAll()
  const keys=only?index.getAllKeys(only):index.getAllKeys()
  const slots=only?states.getAllKeys(only):states.getAllKeys()
  const result={result:[]}
  slots.onsuccess=()=>{
    const byId=new Map(),current=new Set(slots.result)
    for(const [i,id] of keys.result.entries()){
      if(typeof id!=='string')continue
      const row=entries.result[i]
      // A deletion marker names its storage key, never an adjacent row.
      if(row?.ended===true)byId.set(id,{id,ended:true})
      else if(row?.id!==id)byId.set(id,{id})
      else byId.set(id,current.has(id)?row:{id,previousAt:row.previousAt})
    }
    for(const key of slots.result){
      const id=Array.isArray(key)&&key[0]==='previous'?key[1]:key
      if(typeof id==='string'&&!byId.has(id))byId.set(id,{id})
    }
    result.result=[...byId.values()]
    // A scoped lookup used the exact current key. Search for a detached
    // prior revision only when neither current record survived.
    if(only&&!byId.has(only)){
      const prior=states.getAllKeys(previousKey(only))
      prior.onsuccess=()=>{if(prior.result.length)result.result.push({id:only})}
    }
  }
  return result
}

// An open request can stay pending when another tab has blocked an upgrade.
// Only a completed transaction counts as a confirmed catalogue write.
export class RunStore{
  constructor(){this.db=this.connect()}
  connect(){
    const attempt=new Promise(resolve=>{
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
        req.onsuccess=()=>{
          const db=req.result
          // Only this connection may retire its handle. A late success
          // after an earlier timeout cannot close a newer tab's session.
          const retire=()=>{if(this.db===attempt)this.db=null}
          db.onclose=retire
          db.onversionchange=()=>{retire();db.close()}
          settle(db)
        }
        req.onerror=req.onblocked=()=>settle(null)
      }catch{settle(null)}
    })
    return attempt
  }
  async execute(mode,action){
    const attempt=this.db??=this.connect()
    const db=await attempt
    if(!db){
      if(this.db===attempt)this.db=null
      throw Error('Saved games unavailable')
    }
    return new Promise((resolve,reject)=>{
      let tx
      try{tx=db.transaction(['catalogue','runs'],mode)}
      catch(error){
        if(error?.name==='InvalidStateError'&&this.db===attempt)this.db=null
        throw error
      }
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
  list(only){return this.execute('readonly',(index,states)=>catalogue(index,states,only))}
  get(id){return this.execute('readonly',(_,states)=>states.get(id))}
  previous(id){return this.execute('readonly',(_,states)=>states.get(previousKey(id)))}
  put(info,state,keepPrevious=true,expected){
    return this.execute('readwrite',(index,states)=>{
      const {id,at}=info,request=index.get(id),result={result:false}
      const commit=previousAt=>{
        states.put(state,id)
        index.put(previousAt?{...info,previousAt}:info,id)
        result.result=true
      }
      request.onsuccess=()=>{
        const old=request.result
        // A suspended tab can return with a later wall clock but an
        // older campaign. Compare inside the transaction doing the write.
        if(old?.ended||validDate(old?.at)&&old.at>=at||changedHead(old,expected))return
        // A quota retry can reclaim this slot's extra record. Deleting
        // it and writing both current records share one transaction.
        if(!keepPrevious||!old||old.id!==id||!validDate(old.at)||!old.at){
          states.delete(previousKey(id))
          return commit()
        }
        if(validDate(old.previousAt)&&old.previousAt>0&&old.previousAt<old.at&&at-old.previousAt<rotation)
          return commit(old.previousAt)
        const prior=states.get(id)
        prior.onsuccess=()=>{
          const value=prior.result
          if(value?.savedAt!==old.at||!matches(value,id))return commit(old.previousAt)
          states.put(value,previousKey(id))
          commit(old.at)
        }
      }
      return result
    })
  }
  died(id,pending=false,expected){
    return this.execute('readwrite',(index,states)=>{
      const result={result:false}
      const erase=()=>{
        // If local removal was denied, remember the death on the side
        // that did work. The marker contains no inventory or location.
        if(pending)index.put({id,ended:true},id)
        else index.delete(id)
        states.delete(id)
        states.delete(previousKey(id))
        result.result=true
      }
      if(expected===undefined)erase()
      else{
        const request=index.get(id)
        request.onsuccess=()=>{if(!changedHead(request.result,expected))erase()}
      }
      return result
    })
  }
}

const endedPrefix='elsewhere-3d.ended.'
function read(storage,key,failed,damaged=failed){
  let value
  try{value=storage.getItem(key)}catch{failed?.();return null}
  try{return JSON.parse(value)}catch{damaged?.();return null}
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

// Track just the slot a session has claimed. Retaining the exact local
// strings during play avoids reparsing a long campaign on every page hide
// and distinguishes conflicting edits made in the same millisecond.
class ActiveSlot{
  constructor(storage,entry){
    const key=this.key=legacyPrefix+entry.id
    this.storage=storage
    this.at=catalogueAt(entry)
    const local=[entry,...entry.others||[]].find(v=>v.source===key)
    let raw
    try{raw=storage?.getItem(key)}catch{}
    if(local?!raw||JSON.parse(raw).info?.at!==local.at:raw!=null)
      throw Error('The checkpoint changed. Check the list and choose again.')
    this.raw=this.confirmed=raw??null
  }
  changed(){
    try{if(this.storage&&this.storage.getItem(this.key)!==this.raw)this.conflict=true}catch{}
    return this.conflict
  }
  stage(info,state){
    if(this.changed())return
    try{
      const raw=JSON.stringify({info,state})
      this.storage.setItem(this.key,raw)
      this.raw=raw
      return raw
    }catch{/* The database can still accept the checkpoint. */}
  }
  reject(){
    this.conflict=true
    // The database rejected our revision. Undo only the synchronous
    // attempt we still own, never another tab's more recent checkpoint.
    try{
      if(this.raw===this.confirmed||this.storage.getItem(this.key)!==this.raw)return
      if(this.confirmed==null)this.storage.removeItem(this.key)
      else this.storage.setItem(this.key,this.confirmed)
    }catch{/* Keep both revisions for the next review if access was lost. */}
  }
}

// Every store uses the same revision, including the synchronous page-hide
// checkpoint. Older single-slot saves lack a date. Prefer a dated catalogue
// entry for the same survivor, but retain an unmatched legacy slot.
export class Records{
  constructor(store=new RunStore(),storage=localStore()){
    this.store=store;this.storage=storage
    this.last=0;this.ended=new Set();this.pending=new Map();this.revisions=new Map()
    this.claims=new Map()
  }
  hold(entry,release){
    const {id}=entry,claim=new ActiveSlot(this.storage,entry)
    this.claims.set(id,claim)
    return ()=>{
      if(this.claims.get(id)===claim)this.claims.delete(id)
      return release()
    }
  }
  // Called after claiming a new identity. An unreadable source or an old
  // death marker means the slot cannot safely be treated as vacant.
  async occupied(id){
    try{
      const local=this.storage
      if(this.ended.has(id)||local.getItem(endedPrefix+id)!=null||local.getItem(legacyPrefix+id)!=null)return true
      if(matches(JSON.parse(local.getItem(saveKey)),id))return true
      return (await this.store.list(id)).some(row=>row?.id===id)
    }catch{return true}
  }
  // A preview check concerns one survivor. Avoid parsing every other
  // campaign or changing the warnings attached to the full save list.
  async list(only){
    let entries=[]
    let degraded=!this.storage
    try{entries=await this.store.list(only)}catch{degraded=true}
    if(only)entries=entries.filter(row=>row?.id===only)
    const rows=new Map(),damaged=new Set(),now=Date.now()
    const localValue=(key,id)=>read(this.storage,key,()=>{degraded=true},id?()=>damaged.add(id):undefined)
    for(const row of entries)if(row?.ended===true&&typeof row.id==='string')this.ended.add(row.id)
    const add=(info,source)=>{
      const id=info?.id
      if(typeof id!=='string'||!id||this.ended.has(id)||localValue(endedPrefix+id))return
      const kills=info.kills??info.stats?.kills
      if(!validRevision(info.at)||typeof info.seed!=='string'||typeof info.mode!=='string'||!summaryMatches(info)||
        typeof info.town!=='string'||!Number.isFinite(info.health)||!Number.isFinite(kills)){
        damaged.add(id);return false
      }
      // Keep older out-of-range timestamps available only for review.
      // They cannot displace a dated save or advance the revision clock.
      if(!validDate(info.at))damaged.add(id)
      else{
        this.last=Math.max(this.last,Math.min(now,info.at))
        this.revisions.set(id,Math.max(this.revisions.get(id)||0,info.at))
      }
      if(!rows.has(id))rows.set(id,[])
      const options=rows.get(id)
      const {seed,mode,nonce,town,street,clock,outfit,health,postcard,roundStatus,at}=info
      options.push({id,seed,mode,nonce,town,street,clock,health,kills,at,source,
        ...(mode==='horde'&&typeof roundStatus==='string'&&roundStatus.length<=160&&{roundStatus}),
        ...(typeof outfit==='string'&&{outfit}),...(typeof postcard==='string'&&{postcard})})
      if(source==='catalogue'&&validDate(info.previousAt)&&info.previousAt>0&&info.previousAt<info.at)
        options.push({id,seed:info.seed,source:'previous',at:info.previousAt})
    }
    // A damaged or older summary need not mean damaged progress. Rebuild
    // the display row in memory only, and still require the copy prompt.
    const rebuild=(id,state,source,previousAt)=>{
      if(!matches(state,id)||!state.stats)return
      try{add({...summary(state,state.savedAt??0),previousAt},source)}
      catch{damaged.add(id)}
    }
    for(const info of entries)if(add(info,'catalogue')===false){
      const {id,previousAt}=info
      let state
      try{
        state=await this.store.get(id)
        rebuild(id,state,'catalogue',previousAt)
      }catch{}
      // If the index itself was lost, the rotating checkpoint may be
      // the only remaining payload. Never override an advertised date.
      if(previousAt===undefined||!rows.has(id))try{
        const prior=await this.store.previous?.(id),at=prior?.savedAt
        if(validDate(at)&&at>0&&(previousAt===undefined||at===previousAt)&&
          (!validDate(state?.savedAt)||at<state.savedAt))rebuild(id,prior,'previous')
      }catch{}
    }
    const storage=this.storage
    const addLocal=key=>{
      const id=key.slice(legacyPrefix.length),local=localValue(key,id)
      if(!local)return
      const {info,state}=local
      if(info?.id===id&&matches(state,id)&&info.seed===state.seed&&info.mode===state.mode&&
        (state.savedAt===undefined||info.at===state.savedAt)&&add(info,key)!==false)return
      damaged.add(id)
      rebuild(id,state,key)
    }
    try{
      if(only)addLocal(legacyPrefix+only)
      else for(let k=0;k<storage.length;k++){
        const key=storage.key(k)
        if(key?.startsWith(legacyPrefix))addLocal(key)
      }
    }catch{degraded=true}
    const checkpoint=localValue(saveKey)
    if(checkpoint?.stats&&(!only||matches(checkpoint,only)))rebuild(runId(checkpoint),checkpoint,saveKey)
    const latest=[]
    for(const [id,options] of rows){
      const [entry,...others]=options.sort(byDate)
      if(others.length)entry.others=others
      if(degraded)entry.degraded=true
      if(damaged.has(id))entry.damaged=true
      latest.push(entry)
    }
    if(!only){
      this.unreadable=[...damaged].filter(id=>!rows.has(id)&&!this.ended.has(id)).length
      this.degraded=degraded
    }
    return latest.sort(byDate)
  }
  async get(entry){
    const {id,source}=entry
    const state=source==='catalogue'?await this.store.get(id):
      source==='previous'?await this.store.previous(id):
      source===saveKey?read(this.storage,saveKey):read(this.storage,legacyPrefix+id)?.state
    if(!matches(state,id)||this.ended.has(id)||read(this.storage,endedPrefix+id))
      throw Error('This survivor is no longer available. Reopen Saved games.')
    if((state.savedAt!==undefined||source==='previous')&&state.savedAt!==entry.at)
      throw Error('The checkpoint changed. Check the list and choose again.')
    return state
  }
  async put(state){
    const id=runId(state),claim=this.claims.get(id)
    if(claim?.conflict)return {saved:false,conflict:true}
    if(this.ended.has(id)||read(this.storage,endedPrefix+id))return {saved:false}
    const next=Math.max(Date.now(),this.last+1)
    const at=Math.max(next,(this.revisions.get(id)||0)+1)
    if(!validDate(at))return {saved:false}
    state.savedGenerator=GENERATOR_ID
    state.savedAt=at
    this.last=next
    this.revisions.set(id,at)
    const info=summary(state)
    // Page hide cannot await a transaction. Use independent synchronous
    // slots so a tab playing another survivor cannot evict our only copy.
    const raw=claim?.stage(info,state)
    const checkpoint=claim?!!raw:write(this.storage,legacyPrefix+id,{info,state})
    const previous=this.pending.get(id)
    const commit=async()=>{
      if(previous)await previous
      if(claim?.conflict||this.ended.has(id)||read(this.storage,endedPrefix+id))return false
      let accepted
      try{accepted=await this.store.put(info,state,true,claim?.at)!==false}
      catch(error){
        if(error?.name==='QuotaExceededError'&&!this.ended.has(id)){
          try{accepted=await this.store.put(info,state,false,claim?.at)!==false}catch{}
        }
      }
      if(claim){
        // A denied revision differs from an unavailable store. Only the
        // latter can fall back to a browser-only save.
        if(accepted===false)claim.reject()
        else{
          if(accepted)claim.at=at
          if(checkpoint)claim.confirmed=raw
        }
      }
      return !!accepted
    }
    const pending=commit()
    this.pending.set(id,pending)
    const catalogue=await pending
    if(this.pending.get(id)===pending)this.pending.delete(id)
    if(claim?.conflict)return {saved:false,conflict:true}
    if(this.ended.has(id))return {saved:false}
    return {saved:checkpoint||catalogue,checkpoint,catalogue}
  }
  // Manual deletion can wait for a transaction. If IndexedDB refuses it,
  // keep every checkpoint and allow the player to retry or export.
  async erase(id,entry){
    const pending=this.pending.get(id)
    if(pending)await pending
    const storage=this.storage,key=legacyPrefix+id
    const before=storage.getItem(key)
    const expected=entry&&!entry.damaged?catalogueAt(entry):undefined
    if(await this.store.died(id,false,expected)===false||storage.getItem(key)!==before)
      throw Error('The checkpoint changed. Reopen Saved games.')
    // The legacy single slot belongs to whichever survivor is in it now.
    // Another tab may have changed it while the transaction was pending.
    const previous=read(storage,saveKey,()=>{
      throw Error('Cannot check all local saves. Restore storage access and try again.')
    })
    const cleared=!matches(previous,id)||remove(storage,saveKey)
    const removed=remove(storage,legacyPrefix+id)
    if(!cleared||!removed)throw Error('A local checkpoint remains. Retry deletion or export the remaining copy.')
    this.ended.add(id)
  }
  async died(id){
    const claim=this.claims.get(id)
    if(claim?.changed())throw Error('The checkpoint changed. Reopen Saved games.')
    this.ended.add(id)
    // Record the death synchronously before awaiting any queued database
    // writes. A crash between the two must not restore the dead survivor.
    const storage=this.storage,key=endedPrefix+id
    const marker=claim?crypto.getRandomValues(new Uint32Array(1))[0].toString(36):true
    const marked=write(storage,key,marker)
    let known=true
    const previous=read(storage,saveKey,()=>{known=false})
    const cleared=known&&(!matches(previous,id)||remove(storage,saveKey))
    const removed=remove(storage,legacyPrefix+id)
    if(!marked)write(storage,key,marker)
    const pending=this.pending.get(id)
    if(pending)await pending
    if(claim?.conflict||await this.store.died(id,!cleared||!removed,claim?.at)===false){
      // An older suspended tab ended. Its death belongs to that session
      // only. Undo its own marker and leave the surviving revision intact.
      this.ended.delete(id)
      if(claim)claim.conflict=true
      if(read(storage,key)===marker){
        try{
          if(claim?.confirmed&&storage.getItem(claim.key)==null)storage.setItem(claim.key,claim.confirmed)
          if(matches(previous,id)&&storage.getItem(saveKey)==null)write(storage,saveKey,previous)
        }catch{/* The newer database revision is still available. */}
        remove(storage,key)
      }
      throw Error('The checkpoint changed. Reopen Saved games.')
    }
    if(cleared&&removed&&read(storage,key)===marker)remove(storage,key)
  }
}

