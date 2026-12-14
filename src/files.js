export async function unpack(key) {
  const bytes=Uint8Array.from(atob(GAME_FILES[key]),c=>c.charCodeAt(0))
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))
  return new Response(stream).text()
}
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
      else promise.resolve(q.data)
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

