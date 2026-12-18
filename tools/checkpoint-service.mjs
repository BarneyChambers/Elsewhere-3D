import {MessageChannel,Worker} from 'node:worker_threads'

// Share one preparation worker across active rooms. A private input port
// transfers the actor graph directly from the simulation, avoiding another
// structured clone in the gateway. A retired room cannot commit late work.
export function checkpointService(){
  const sessions=new Map()
  let worker,serial=0
  function start(){
    const task=new Worker(new URL('./checkpoint-worker.mjs',import.meta.url),{env:{NODE_ENV:'production'}})
    function failed(){
      if(worker!==task)return
      worker=null
      task.terminate()
      const open=[...sessions.values()]
      sessions.clear()
      for(const session of open)session.fail(Error('Checkpoint preparation stopped.'))
    }
    task.on('error',failed)
    task.on('messageerror',failed)
    task.once('exit',failed)
    task.on('message',m=>sessions.get(m.key)?.receive(m))
    worker=task
  }
  return {
    connect(game,receive,fail){
      if(!worker)start()
      const key=++serial,{port1:port,port2:input}=new MessageChannel()
      worker.postMessage({game,key,input},[input])
      sessions.set(key,{receive,fail})
      return {port,close(){
        sessions.delete(key)
        port.close()
      }}
    },
    close(){
      sessions.clear()
      worker?.terminate()
      worker=null
    }
  }
}

// SQLite ordinarily copies WAL pages back to the database while the
// committing thread waits. Raise the automatic threshold only after a
// successful passive checkpoint. Keep a finite fallback if the worker
// falls behind. No world data goes through this queue.
export function walMaintenance(file,db){
  let worker,disabled=false,active=false,bytes=0,last
  const threshold=1024*1024
  function stop(){
    disabled=true
    worker?.terminate()
    worker=null
  }
  function failed(){
    if(disabled)return
    stop()
    try{db.exec('PRAGMA wal_autocheckpoint=1000')}
    catch{/* Leave the existing finite limit in place. */}
    console.warn('WAL maintenance unavailable. Continuing with SQLite automatic checkpoints.')
  }
  function run(){
    if(disabled||active||bytes<threshold)return
    try{
      if(!worker){
        worker=new Worker(new URL('./checkpoint-wal.mjs',import.meta.url),{workerData:file,env:{NODE_ENV:'production'}})
        worker.on('error',failed)
        worker.on('messageerror',failed)
        worker.once('exit',failed)
        worker.on('message',result=>{
          if(disabled)return
          active=false
          if(result.busy)return run()
          if(result.log<0||result.checkpointed<0)return failed()
          if(!last)try{db.exec('PRAGMA wal_autocheckpoint=8192')}
          catch{return failed()}
          last={...result,id:(last?.id||0)+1}
          run()
        })
      }
      active=true
      bytes=0
      worker.postMessage(null)
    }catch{failed()}
  }
  return {
    written(prepared){
      if(disabled)return
      bytes+=prepared.sharedText.length
      for(const row of Object.values(prepared.rows))bytes+=row?.text.length||0
      run()
    },
    latest:()=>disabled?undefined:last,
    close:stop
  }
}
