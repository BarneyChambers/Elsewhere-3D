import {unpackObstacles} from './sector-packet.js'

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
export class Generator {
  constructor(){this.waiting=new Map();this.next=0;this.stopped=false}
  async init(){
    if(!workerURL)workerURL=URL.createObjectURL(new Blob([await unpack('worker')],{type:'application/javascript'}))
    if(this.stopped)return
    const w=this.worker=new Worker(workerURL)
    w.onmessage=({data:q})=>{
      const promise=this.waiting.get(q.id)
      if(!promise)return
      this.waiting.delete(q.id)
      if(q.error){console.error(q.trace);promise.reject(Error(q.error))}
      else try{
        if(q.data?.solids?.boxes)q.data.solids=unpackObstacles(q.data.solids)
        promise.resolve(q.data)
      }catch(err){promise.reject(err)}
    }
    w.onerror=e=>{
      for(const pending of this.waiting.values())pending.reject(Error(e.message||'The map generator failed to start.'))
      this.waiting.clear()
    }
  }
  ask(op,params={}){
    if(this.stopped)return Promise.reject(Error('World closed'))
    return new Promise((resolve,reject)=>{
      const id=++this.next
      this.waiting.set(id,{resolve,reject})
      this.worker.postMessage({...params,op,id})
    })
  }
  close(){
    this.stopped=true;this.worker?.terminate()
    for(const pending of this.waiting.values())pending.reject(Error('World closed'))
    this.waiting.clear()
  }
}

