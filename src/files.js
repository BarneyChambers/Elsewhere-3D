import {unpackObstacles} from './sector-packet.js'
import {validWorldReply,validWorldResult} from './worker-contract.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'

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
        if(!validWorldResult(promise,q.data)){
          discard(q)
          throw Error('The world generator returned unexpected data.')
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
      const restarting=!this.worker
      if(restarting)this.connect()
      if(op==='start')this.seed=params.seed
      const id=++this.next
      const timer=setTimeout(()=>this.disconnect(timeout(op)),this.deadline)
      const p=op==='commands'&&Array.isArray(params.p)?params.p.slice(0,2):undefined
      this.waiting.set(id,{resolve,reject,timer,op,i:params.i,j:params.j,p,seed:params.seed,mode:params.mode,sent:performance.now()})
      try{this.worker.postMessage({...(restarting&&{seed:this.seed}),...params,op,id})}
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

