import {unpackObstacles} from './sector-packet.js'
import {validWorldReply,validWorldResult} from './worker-contract.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {viewWorldKey} from '../Elsewhere/app/view-link.js'

// A native decode avoids constructing a second, full-size binary string
// for every model on browsers that provide typed-array base64.
export function decodeBytes(text) {
  if(Uint8Array.fromBase64)return Uint8Array.fromBase64(text)
  const raw=atob(text)
  const bytes=new Uint8Array(raw.length)
  for(let i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i)
  return bytes
}
export function compressed(text) {
  const stream=new Blob([decodeBytes(text)]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream)
}
export const unpack=key=>compressed(GAME_FILES[key]).text()
let workerURL
async function prepareWorker(){
  if(!workerURL)workerURL=URL.createObjectURL(new Blob([await unpack('worker')],{type:'application/javascript'}))
  return workerURL
}
const tasks={start:'Preparing the world',rally:'Finding a horde arena',tile:'Loading terrain',near:'Adding street detail',route:'Planning the route',
  board:'Boarding',departures:'Checking departures',save:'Creating a backup',field:'Loading the map'}
function timeout(op){
  return Error((tasks[op]||'Loading the world')+' took too long. Try again or return to the main menu.')
}
function discard(reply){
  const sheet=reply?.data?.sheet
  if(typeof sheet?.close==='function')sheet.close()
}
export class Generator {
  constructor({prepare=prepareWorker,create=url=>new Worker(url),deadline=30000}={}){
    this.waiting=new Map();this.next=0;this.stopped=false
    this.messages=[]
    this.prepare=prepare;this.create=create;this.deadline=deadline
  }
  async init(){
    let timer
    try{
      this.url=await Promise.race([this.prepare(),new Promise((_,reject)=>{
        timer=setTimeout(()=>reject(timeout('start')),this.deadline)
      })])
      if(!this.stopped)this.connect()
    }finally{clearTimeout(timer)}
  }
  connect(){
    const w=this.worker=this.create(this.url)
    w.onmessage=({data:q})=>{
      if(this.worker!==w)return discard(q)
      if(!validWorldReply(q)){
        discard(q)
        this.disconnect(Error('Invalid reply from the world generator.'))
        return
      }
      const promise=this.waiting.get(q.id)
      if(!promise)return discard(q)
      // A helper or a restarted worker can begin with a tile or a survey.
      // Reject incompatible data before decoding or integrating any part.
      if(!q.error&&(q.generator!==GENERATOR_ID||promise.op==='start'&&q.data?.generator!==GENERATOR_ID)){
        discard(q)
        this.disconnect(Error('World generator mismatch. Reopen a matching Elsewhere 3D build.'))
        return
      }
      clearTimeout(promise.timer)
      this.waiting.delete(q.id)
      if(q.error){console.error(q.trace);promise.reject(Error(q.error))}
      else try{
        // A command may be queued just behind the first start. Bind it
        // only once the worker has acknowledged that world.
        const current=promise.op!=='open'&&promise.seed===undefined&&this.seed!==undefined?
          {...promise,seed:this.seed,planKey:viewWorldKey(this.seed)}:promise
        const opened=promise.op==='open'&&q.data?.seed!==undefined
        const expected=current.planKey??(opened?viewWorldKey(q.data.seed,q.data.generator):undefined)
        const stale=promise.op!=='open'&&q.id<this.acceptedStart&&promise.seed!==this.seed
        if(!validWorldResult(current,q.data)||stale||
           q.seed!==undefined&&q.seed!==(opened?q.data.seed:current.seed)||
           q.planKey!==undefined&&q.planKey!==expected||
           q.planKey===undefined&&(promise.requireKey||this.keyed)){
          discard(q)
          const error=Error('The world generator returned unexpected data.')
          if(promise.op==='start'&&!stale)this.disconnect(error)
          throw error
        }
        const arrived=performance.now()
        if(q.data?.solids?.boxes)q.data.solids=unpackObstacles(q.data.solids)
        // Bounded scalar data only. Never retain a message payload or
        // subtract timestamps from workers with a different time origin.
        if(q.cost){
          const end=performance.now()
          if(this.messages.length===32)this.messages.shift()
          this.messages.push({op:promise.op,elapsed:end-promise.sent,build:q.cost[0],pack:q.cost[1],decode:end-arrived})
        }
        if(promise.op==='start'||this.seed===undefined&&promise.seed!==undefined&&
           !['open','tile','survey'].includes(promise.op)){
          this.seed=promise.seed
          this.acceptedStart=q.id
        }
        if(q.planKey!==undefined)this.keyed=true
        promise.resolve(q.data)
      }catch(err){promise.reject(err)}
    }
    w.onerror=w.onmessageerror=e=>{
      if(this.worker===w)this.disconnect(Error(e.message||'The map generator failed. Try again.'))
    }
  }
  ask(op,params={}){
    if(this.stopped)return Promise.reject(Error('World closed'))
    return new Promise((resolve,reject)=>{
      // A failed worker has no reusable state. Send the seed so the next
      // request can rebuild the same world without replaying the failed job.
      const helper=op==='tile'||op==='survey'
      const seed=params.seed===undefined&&op!=='start'&&op!=='open'?this.seed:params.seed
      if(params.generator!==undefined&&params.generator!==GENERATOR_ID)throw Error('World generator mismatch.')
      if(op!=='start'&&op!=='open'&&this.seed!==undefined&&seed!==this.seed&&
         (!helper||this.acceptedStart))throw Error('World identity mismatch.')
      // Keep legacy unkeyed transports readable. Once a worker has
      // acknowledged a tuple, its replies cannot silently drop the key.
      const requireKey=this.keyed||helper&&params.seed!==undefined
      if(op==='start'||seed!==undefined||params.planKey!==undefined){
        const planKey=viewWorldKey(seed,params.generator)
        if(params.planKey!==undefined&&params.planKey!==planKey)throw Error('World identity mismatch.')
        params={...params,seed,planKey}
      }
      const restarting=!this.worker
      if(restarting)this.connect()
      const id=++this.next
      const timer=setTimeout(()=>{
        // On the first timeout there is no accepted world yet. Keep the
        // original bootstrap seed for a helper restarting directly at a tile.
        if(op==='start'&&this.seed===undefined)this.seed=params.seed
        this.disconnect(timeout(op))
      },this.deadline)
      const p=op==='commands'&&Array.isArray(params.p)?params.p.slice(0,2):undefined
      this.waiting.set(id,{resolve,reject,timer,op,requireKey,i:params.i,j:params.j,p,seed:params.seed,planKey:params.planKey,mode:params.mode,sent:performance.now()})
      try{this.worker.postMessage({...params,op,id})}
      catch(err){clearTimeout(timer);this.waiting.delete(id);reject(err)}
    })
  }
  disconnect(error){
    const worker=this.worker
    this.worker=null
    worker?.terminate()
    for(const pending of this.waiting.values()){
      clearTimeout(pending.timer);pending.reject(error)
    }
    this.waiting.clear()
  }
  close(){
    this.stopped=true
    this.disconnect(Error('World closed'))
  }
}

