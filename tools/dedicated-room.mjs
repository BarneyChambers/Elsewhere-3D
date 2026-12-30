import {Worker} from 'node:worker_threads'

// Each simulation has a bounded lifetime. The gateway owns socket epochs,
// backpressure and the one durable writer across all live rooms.
export function startRoom(room,store,{send,reject,idle,hz,snapHz,metrics,heapMb}){
  // Only the private simulation port can name an acknowledged seat epoch.
  // A replacement socket cannot authorise its predecessor's profile save.
  function currentHost(request){
    const ws=current(request)
    return request.role==='host'&&ws?.room===room&&ws.slot===room.slots.get('host')&&
      ws.slot.role==='host'&&ws.loaded&&ws.simReady&&ws.readyState===1
  }
  const checkpoints=store.openCheckpoints(room.id,room.revision,committed,failure,currentHost)
  let worker,stopping,done,timer,failed=false,nextReport=0
  try{
    const shared=JSON.parse(room.sharedText)
    // A version-one lobby cannot accept another shared field. Carry its
    // legacy counters to the private worker until its first upgrade.
    const openingTrades=shared?.version!==2&&room.revision?store.openingTrades?.(room.id):undefined
    worker=new Worker(new URL('./simulation.mjs',import.meta.url),{
      workerData:{settings:room.game,shared,openingTrades,hz,snapHz,metrics,saves:checkpoints.port,
        crewStows:checkpoints.crewStows,household:store.readHousehold?.(room.id,room.revision)},
      transferList:[checkpoints.port],resourceLimits:{maxOldGenerationSizeMb:heapMb},env:{NODE_ENV:'production'}})
  }catch(error){checkpoints.close();throw error}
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
    checkpoints.close()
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
  function crewNotice(crewStatus){
    const message=crewStatus==='unavailable'?
      'World saved. No crew profile could be verified. Restore access and save again to start a copy.':
      crewStatus==='unsupported'?
      'World saved. The crew copy cannot include this change. Restore the pack and Trail entries, then save again.':
      'World saved. Crew transfer incomplete. Restore profile access and save again. Do not move the item again.'
    return {crewStatus,worldSaved:true,message}
  }
  function committed({token,ok,revision,requests,sharedText,seats,prepareMs,writeMs,wal,crewStatus}){
    if(ok){
      room.revision=revision
      room.sharedText=sharedText
    }
    // A room cannot send the next capture or finish shutdown until this
    // revision has either reached SQLite or failed without changing it.
    if(token)worker.postMessage({op:'committed',token,ok,prepareMs,writeMs,
      household:ok?store.readHousehold?.(room.id,revision):null})
    const now=performance.now()
    if(metrics&&(!ok||now>=nextReport)){
      console.log(JSON.stringify({event:'checkpoint',ok,revision:room.revision,seats,prepareMs,writeMs,wal}))
      nextReport=now+5000
    }
    const notified=new Set()
    for(const request of requests){
      const ws=current(request)
      if(!ws)continue
      notified.add(ws)
      const partial=ok&&crewStatus&&request.role==='host'
      send(ws,{type:ok&&!partial?'saved':'saveError',seq:request.seq,revision:room.revision,
        ...(partial&&crewNotice(crewStatus)),
        ...(!ok&&{message:'Server save failed. The previous checkpoint is intact.'})})
    }
    for(const client of sockets())if(!notified.has(client)&&client.loaded)
      send(client,{type:'autosave',ok,revision:room.revision})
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
    if(m.op==='invalid')return committed({ok:false,requests:m.requests})
    const ws=current(m)
    if(!ws)return
    if(m.op==='frame')return send(ws,m.raw)
    if(m.message.type==='ready'){
      ws.simReady=true
      if(m.role==='host')checkpoints.rejoin?.({role:m.role,epoch:m.epoch},status=>{
        send(ws,{type:'autosave',ok:true,revision:room.revision,...crewNotice(status)})
      })
    }
    send(ws,m.message)
  })
  return {
    stop,
    post(ws,op,data={}){
      if(!failed&&!stopping)worker.postMessage({op,role:ws.slot.role,epoch:ws.epoch,...data})
    }
  }
}
