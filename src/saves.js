// Each run is independent. IndexedDB keeps the complete records out of the
// startup path. The compact catalogue is ordered by most recent activity.
// The previous single-slot save remains a compatible last-run checkpoint.
export const saveKey='elsewhere-3d.survivor.2'
const legacyPrefix='elsewhere-3d.local-run.'
export const runId=s=>JSON.stringify([s.seed,s.mode,s.nonce])
export function summary(state,at=Date.now()){
  const {seed,mode,nonce,town,street,clock,outfit,health}=state
  return {id:runId(state),...(state.postcard&&{postcard:state.postcard}),seed,mode,nonce,town,street,clock,outfit,health,kills:state.stats.kills,at}
}
export class Records{
  constructor(){
    this.db=new Promise(resolve=>{
      try{
        const req=indexedDB.open('Elsewhere 3D',1)
        req.onupgradeneeded=()=>{
          req.result.createObjectStore('catalogue')
          req.result.createObjectStore('runs')
        }
        req.onsuccess=()=>resolve(req.result)
        req.onerror=req.onblocked=()=>resolve(null)
      }catch{resolve(null)}
    })
  }
  async execute(mode,action,offline){
    const db=await this.db
    if(!db)return offline()
    return new Promise((resolve,reject)=>{
      const tx=db.transaction(['catalogue','runs'],mode)
      const result=action(tx.objectStore('catalogue'),tx.objectStore('runs'))
      tx.oncomplete=()=>resolve(result?.result)
      tx.onerror=tx.onabort=()=>reject(tx.error||Error('Could not save game'))
    })
  }
  async list(){
    const entries=await this.execute('readonly',index=>index.getAll(),()=>{
      const a=[]
      for(let k=0;k<localStorage.length;k++){
        const id=localStorage.key(k)
        if(id?.startsWith(legacyPrefix))a.push(JSON.parse(localStorage.getItem(id)).info)
      }
      return a
    })
    return entries.sort((a,b)=>b.at-a.at)
  }
  get(id){
    return this.execute('readonly',(_,states)=>states.get(id),()=>JSON.parse(localStorage.getItem(legacyPrefix+id))?.state)
  }
  put(state,at){
    const info=summary(state,at)
    return this.execute('readwrite',(index,states)=>{
      states.put(state,info.id);index.put(info,info.id)
    },()=>localStorage.setItem(legacyPrefix+info.id,JSON.stringify({info,state})))
  }
  died(id){
    return this.execute('readwrite',(index,states)=>{
      index.delete(id);states.delete(id)
    },()=>localStorage.removeItem(legacyPrefix+id))
  }
}

