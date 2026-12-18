import {parentPort,workerData} from 'node:worker_threads'
import {statSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'

// Only flush already committed pages. A reader can hold a snapshot, so
// PASSIVE may leave work for a later save. Never wait for a reader or
// writer. The store owns the long-lived connection and all data changes.
parentPort.on('message',()=>{
  const start=performance.now()
  const file=workerData
  if(!statSync(file).isFile())throw Error('Missing world store')
  let db,result
  try{
    db=new DatabaseSync(file)
    db.exec('PRAGMA synchronous=FULL; PRAGMA busy_timeout=0')
    result=db.prepare('PRAGMA wal_checkpoint(PASSIVE)').get()
  }catch(error){
    // Another connection can briefly hold the schema or checkpoint lock.
    if(error.errcode!==5&&error.errcode!==6)throw error
    result={busy:1}
  }finally{db?.close()}
  parentPort.postMessage({...result,ms:+(performance.now()-start).toFixed(2)})
})
