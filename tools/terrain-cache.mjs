import {tileKey} from '../src/geo.js'
import {shareWallSheet} from '../src/horde.js'

// A worker packet belongs to one room, seed and mode. Keep the surveyed
// geometry immutable. Each Space still owns its cell lists, wall stamps,
// upper floors, moving props, spawns and records used by the save system.
function freezeGeometry(value){
  if(!value||typeof value!=='object'||ArrayBuffer.isView(value)||Object.isFrozen(value))return
  Object.freeze(value)
  for(const key of Object.keys(value))freezeGeometry(value[key])
}

function prepare(d){
  const local={special:[]}
  for(const key of ['doors','vehicles','cycles','caravans','wrecks','planes','containers','fixtures',
    'spawns','cluster','lights','scenery','shore','heights'])if(d[key]!=null)local[key]=d[key]
  // A displaced bin points to its container. A lamp may reference a light.
  // Clone those records together to preserve the original aliases.
  for(const s of d.solids)if(s.loose||s.tree||s.lamp)local.special.push(s)
  freezeGeometry(d)
  return ()=>{
    const {special,...fields}=structuredClone(local)
    let i=0
    const solids=d.solids.map(s=>s.loose||s.tree||s.lamp?special[i++]:{...s})
    shareWallSheet(d.solids,solids)
    return {...d,...fields,solids,rooms:d.rooms.map(room=>({...room}))}
  }
}

// Avoid sending and unpacking the same large packet for every arrival.
// Yield between copies when a crowd crosses a tile seam together.
export class TerrainCache{
  recent=new Map()
  queued=[]
  constructor(request){this.request=request}
  ask(op,args){
    if(this.error)return Promise.reject(this.error)
    if(op==='start'&&!args.point){
      this.start??=this.request(op,args).catch(error=>{this.start=null;throw error})
      return this.start.then(data=>structuredClone(data))
    }
    if(op!=='tile')return this.request(op,args)
    const key=tileKey(args.i,args.j)
    let tile=this.recent.get(key)
    if(tile)this.recent.delete(key)
    else{
      tile=this.request(op,args).then(prepare).catch(error=>{
        if(this.recent.get(key)===tile)this.recent.delete(key)
        throw error
      })
      if(this.recent.size>=18)this.recent.delete(this.recent.keys().next().value)
    }
    this.recent.set(key,tile)
    return tile.then(copy=>new Promise((resolve,reject)=>{
      if(this.error)return reject(this.error)
      this.queued.push({copy,resolve,reject})
      if(this.queued.length===1)setImmediate(()=>this.drain())
    }))
  }
  drain(){
    const end=performance.now()+2
    while(this.queued.length){
      const {copy,resolve,reject}=this.queued.shift()
      try{resolve(copy())}catch(error){reject(error)}
      if(performance.now()>=end)break
    }
    if(this.queued.length)setImmediate(()=>this.drain())
  }
  close(error){
    this.error=error
    this.recent.clear()
    for(const job of this.queued)job.reject(error)
    this.queued.length=0
  }
}
