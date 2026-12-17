import {Worker} from 'node:worker_threads'

// Each simulation has a bounded lifetime. The gateway owns socket epochs,
// backpressure and the one durable writer across all live rooms.
export function startRoom(room,store,{send,reject,idle,hz,snapHz,metrics,heapMb}){
  const worker=new Worker(new URL('./simulation.mjs',import.meta.url),{
    workerData:{settings:room.game,shared:JSON.parse(room.sharedText),hz,snapHz,metrics},
    resourceLimits:{maxOldGenerationSizeMb:heapMb},env:{NODE_ENV:'production'}})
  let stopping,done,timer,failed=false,nextReport=0
  const sockets=()=>[...room.slots.values()].map(slot=>slot.socket).filter(Boolean)
  function current({role,epoch}){
    const ws=room.slots.get(role)?.socket
    return ws?.epoch===epoch?ws:null
  }
  function stop(){
    if(stopping)return stopping
    stopping=new Promise(resolve=>{done=resolve})
    worker.postMessage({op:'stop'})
    timer=setTimeout(terminate,30000).unref()
    return stopping
  }
  function terminate(){
    clearTimeout(timer)
    worker.removeAllListeners('message')
    worker.removeAllListeners('exit')
    worker.terminate().finally(()=>done?.())
  }
  function failure(){
    if(failed)return
    failed=true
    for(const ws of sockets())reject(ws,'World simulation stopped. Reopen the world to restore the last confirmed save.')
    terminate()
    idle(true)
  }
  worker.on('error',err=>{
    console.error('World worker error',err.name,err.code,err.stack?.split('\n')[1]?.trim().slice(-150))
    failure()
  })
  worker.once('exit',failure)
  worker.on('message',m=>{
    if(m.op==='failure')return failure()
    if(m.op==='stopped')return terminate()
    if(m.op==='idle'){
      if(!sockets().some(ws=>ws.loaded)&&!stopping){
        idle()
        terminate()
      }
      return
    }
    if(m.op==='commit'||m.op==='invalid'){
      const began=performance.now()
      let error=m.op==='invalid'
      if(!error)try{
        room.revision=store.commitWorld(room.id,room.revision,m.personal,m.shared)
        room.sharedText=JSON.stringify(m.shared)
      }catch(e){
        error=true
        console.error('Could not commit server world',e.name,e.code,e.stack?.split('\n')[1]?.trim().slice(-150))
      }
      if(metrics&&(error||began>=nextReport)){
        console.log(JSON.stringify({event:'checkpoint',ok:!error,revision:room.revision,
          seats:Object.keys(m.personal||{}).length,writeMs:+(performance.now()-began).toFixed(2)}))
        nextReport=began+5000
      }
      const notified=new Set()
      for(const request of m.requests){
        const ws=current(request)
        if(!ws)continue
        notified.add(ws)
        send(ws,{type:error?'saveError':'saved',seq:request.seq,revision:room.revision,
          ...(error&&{message:'Server save failed. The previous checkpoint is intact.'})})
      }
      for(const client of sockets())if(!notified.has(client)&&client.loaded)
        send(client,{type:'autosave',ok:!error,revision:room.revision})
      return
    }
    const ws=current(m)
    if(!ws)return
    if(m.op==='frame')return send(ws,m.raw)
    if(m.message.type==='ready')ws.simReady=true
    send(ws,m.message)
  })
  return {
    stop,
    post(ws,op,data={}){
      if(!failed&&!stopping)worker.postMessage({op,role:ws.slot.role,epoch:ws.epoch,...data})
    }
  }
}
