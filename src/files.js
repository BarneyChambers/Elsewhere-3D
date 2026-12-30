import {unpackObstacles} from './sector-packet.js'
import {validWorldReply,validWorldRequest,validWorldResult} from './worker-contract.js'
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
// A worker may suggest how to recover from a refused station selection.
// Accept only the closed failure tuples emitted by the two station workers.
// Never keep a reference to a worker object or use a posted action as code.
const stationActions=new Map([
  ['version_conflict','reload_matching_world'],
  ['invalid_pair','reload_matching_world'],
  ['invalid_seed','reload_matching_world'],
  ['missing_provider','reconnect_provider'],
  ['invalid_lookup','reconnect_provider'],
  ['missing_required_role','reload_manifest'],
  ['duplicate_binding','reload_manifest'],
  ['alias_cycle','reload_manifest'],
  ['invalid_manifest','reload_manifest'],
  ['binding_conflict','refresh_selection'],
  ['stale_reply','request_fresh_reply'],
  ['invalid_reply','request_fresh_reply']
])
const expiredTrip='This trip is no longer available. Reopen departures at the station.'
const field=(object,name)=>Object.getOwnPropertyDescriptor(object,name)?.value
export function worldRequestError(reply,op){
  const error=Error(reply.error)
  if(op!=='board'&&op!=='departures'&&op!=='details')return error
  try{
    const view=field(reply,'view')
    if(!view||typeof view!=='object'||Array.isArray(view)||
      ![Object.prototype,null].includes(Object.getPrototypeOf(view))||
      Reflect.ownKeys(view).length!==4||field(view,'preview')!==null||
      field(view,'locked')!==false||field(view,'success')!==false)return error
    if(![Object.prototype,null].includes(Object.getPrototypeOf(reply))||
      !Reflect.ownKeys(reply).every(k=>['id','error','trace','view'].includes(k))||
      field(reply,'id')!==reply.id||field(reply,'error')!==error.message||
      Object.hasOwn(reply,'trace')&&typeof field(reply,'trace')!=='string')return error
    // arrival preserves the original boarding message for a moved entrance.
    const code=op==='board'&&error.message===expiredTrip?'binding_conflict':error.message
    const action=stationActions.get(code)
    if(action&&field(view,'action')===action)
      return Object.assign(error,{code,view:Object.freeze({preview:null,locked:false,success:false,action})})
  }catch{
    // A malformed optional view must never strand the matched request.
  }
  return error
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
      if(q.error){
        promise.reject(worldRequestError(q,q.id<this.acceptedStart?undefined:promise.op))
        if(typeof field(q,'trace')==='string')console.error(q.trace)
      }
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
      // Match a delayed U1 result to the road and snap points that left
      // this window, even if a caller moves the pin while the worker runs.
      let lane
      if(op==='route'&&params.upperRoads!==undefined){
        if(!validWorldRequest({...params,op,id}))throw Error('Invalid world request.')
        const {a,b,upperRoads}=params
        lane={a:[a[0],a[1]],b:[b[0],b[1]],upperRoads:{...upperRoads}}
      }
      const timer=setTimeout(()=>{
        // On the first timeout there is no accepted world yet. Keep the
        // original bootstrap seed for a helper restarting directly at a tile.
        if(op==='start'&&this.seed===undefined)this.seed=params.seed
        this.disconnect(timeout(op))
      },this.deadline)
      const p=op==='commands'&&Array.isArray(params.p)?params.p.slice(0,2):undefined
      const district=op==='districts'?{stops:params.stops,foot:params.foot}:{}
      this.waiting.set(id,{resolve,reject,timer,op,requireKey,...district,...lane,i:params.i,j:params.j,p,
        seed:params.seed,planKey:params.planKey,mode:params.mode,sent:performance.now()})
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

