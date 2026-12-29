import {parentPort} from 'node:worker_threads'
import {prepareCheckpoint} from './checkpoint-codec.mjs'

// Only the gateway creates channels and binds a game to each one. Each
// simulation sends one capture at a time and waits for the gateway's
// SQLite result before sending its next revision. No disk access here.
parentPort.on('message',({key,game,input})=>{
  input.on('message',({token,requests,personal,shared,stows})=>{
    const began=performance.now()
    let prepared
    try{prepared=prepareCheckpoint(game,personal,shared)}
    catch{/* A malformed capture cannot advance the room's revision. */}
    const prepareMs=+(performance.now()-began).toFixed(2)
    parentPort.postMessage({key,token,requests,prepared,prepareMs,...stows&&{stows}})
  })
  input.on('messageerror',()=>{throw Error('Could not read checkpoint.')})
})
