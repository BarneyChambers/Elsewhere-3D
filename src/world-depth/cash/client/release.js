import {syncPostLedger} from './sync.js'

const refusal=(state,field)=>({ok:false,next:state,events:[],reason:'invalid_subscription',receipt:{field}})

// A source may keep a queued callback indefinitely. Give that callback a
// separate cell so retiring it drops even the reference to the session.
function notification(cell) {
  return ()=>cell.deliver?.()??false
}

function retire(entry) {
  const {unsubscribe,cancel}=entry
  entry.cell.deliver=null
  entry.unsubscribe=entry.cancel=entry.view=entry.update=null
  try {
    unsubscribe?.()
  } finally {
    cancel?.()
  }
}

function session() {
  let active=null
  let changing=false

  function exit() {
    if(changing||!active)return false
    const old=active
    active=null
    changing=true
    try {
      retire(old)
    } finally {
      changing=false
    }
    return true
  }

  function deliver(entry) {
    if(changing||active!==entry)return false
    const {update,view}=entry
    // Both cleanup and the display can synchronously call the listener.
    // The display may even open a new receipt in this slot.
    exit()
    update(view)
    return true
  }

  function attach(state,input,context,packet,subscribe,update,cancel) {
    if(changing)return refusal(state,'session')
    if(typeof subscribe!=='function')return refusal(state,'subscribe')
    if(typeof update!=='function')return refusal(state,'update')
    if(cancel!==undefined&&typeof cancel!=='function')return refusal(state,'cancel')
    const result=syncPostLedger(state,input,context,packet)
    if(!result.ok)return result

    // Never keep the packet, snapshot or a mutable display record owned by
    // the caller. The four small records contain only scalar properties.
    const v=result.view
    const view=Object.freeze({...v,identity:Object.freeze({...v.identity}),
      payer:Object.freeze({...v.payer}),counterparty:Object.freeze({...v.counterparty})})
    const entry={cell:{deliver:null},view,update,cancel,unsubscribe:null}
    changing=true
    try {
      const off=subscribe(notification(entry.cell))
      if(typeof off!=='function'){
        retire(entry)
        return refusal(state,'subscribe')
      }
      entry.unsubscribe=off
      const old=active
      active=null
      if(old)retire(old)
      active=entry
      entry.cell.deliver=()=>deliver(entry)
    } catch(error) {
      retire(entry)
      throw error
    } finally {
      changing=false
    }
    return result
  }

  return Object.freeze({attach,exit})
}

/**
 * Check a receipt against the durable ledger. Omit packet only to reopen a
 * recorded phase. With no arguments create a slot local to one counter UI.
 *
 * slot.attach(state,input,context,packet,subscribe,update,cancel) returns the
 * same checked result. subscribe(notify) returns an unsubscribe function.
 * Signal after publishing next. Delivery consumes the slot once. Replacement
 * and slot.exit() also detach the listener and release the optional handle.
 * A refused command keeps the previous slot. Call exit on leaving the UI.
 * The host alone posts money and inventory and emits ledger events.
 */
export function releasePostLedger(state,input,context,packet) {
  if(arguments.length===0)return session()
  return syncPostLedger(state,input,context,packet)
}
