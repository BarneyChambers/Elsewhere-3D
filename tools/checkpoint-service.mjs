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
