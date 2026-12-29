import {syncMoveChapter} from './sync.js'

// A queued callback owns only this cell. Closing it drops the consumer,
// verified view and temporary handles even if the callback outlives its source.
function listener(cell) {
  return function notify() {
    const deliver=cell.deliver
    return deliver?deliver():false
  }
}

function release(entry) {
  entry.cell.deliver=null
  const unsubscribe=entry.unsubscribe
  const cancel=entry.cancel
  entry.unsubscribe=null
  entry.cancel=null
  entry.view=null
  entry.update=null
  try {
    if(unsubscribe)unsubscribe()
  } finally {
    if(cancel)cancel()
  }
}

function refusal(state,field) {
  const previous=state.history.at(-1)?.receipt??null
  return Object.freeze({ok:false,next:state,events:Object.freeze([]),reason:'invalid_subscription',
    receipt:Object.freeze({field,previous:previous===null?null:JSON.parse(JSON.stringify(previous)),
      publicReturn:state.publicReturn}),status:'refused',view:null})
}

// Session identity stays outside the save. The private symbol lets the direct
// adapter use the same attachment path without trusting a supplied method.
const sessionKey=Symbol('moveChapter session')

function createSession() {
  let active=null
  let changing=false

  function exit() {
    if(!active||changing)return false
    const old=active
    active=null
    changing=true
    try {
      release(old)
    } finally {
      changing=false
    }
    return true
  }

  function install(state,result,subscribe,update,cancel) {
    if(changing)return refusal(state,'session')
    if(typeof subscribe!=='function')return refusal(state,'subscribe')
    if(typeof update!=='function')return refusal(state,'update')
    if(cancel!==undefined&&typeof cancel!=='function')return refusal(state,'cancel')

    // Registration must succeed before the previous subscription is retired.
    // Ignore synchronous signals until the verified view is ready to publish.
    const cell={deliver:null}
    const entry={cell,view:result.view,update,cancel,unsubscribe:null}
    changing=true
    try {
      const unsubscribe=subscribe(listener(cell))
      if(typeof unsubscribe!=='function') {
        release(entry)
        return refusal(state,'subscribe')
      }
      entry.unsubscribe=unsubscribe
      const old=active
      active=null
      if(old)release(old)
      active=entry
      cell.deliver=()=>{
        if(active!==entry||changing)return false
        const consume=entry.update
        const view=entry.view
        // Invalidate before calling any external cleanup or display code.
        exit()
        consume(view)
        return true
      }
    } catch(error) {
      if(active===entry)active=null
      release(entry)
      throw error
    } finally {
      changing=false
    }
    return result
  }

  function attach(state,input,context,subscribe,update,cancel) {
    return releaseMoveChapter(state,input,context,subscribe,update,cancel,session)
  }

  const session=Object.freeze({attach,exit,[sessionKey]:install})
  return session
}

/**
 * With no arguments create an opt-in controller for one host session slot.
 * Its attach method and the direct form with that controller as the seventh
 * argument return the same verified ARC result. Existing runs need no fields.
 *
 * subscribe(notify) returns an unsubscribe function. The host signals only
 * after publishing next and events together. update receives the verified
 * current view with all five resume links. cancel releases an optional handle.
 * A refused request leaves the previous subscription intact. Replacement,
 * delivery and exit each retire their attachment exactly once. To abandon an
 * unpublished result, exit and reopen the durable snapshot before retrying.
 */
export function releaseMoveChapter(state,input,context,subscribe,update,cancel,session) {
  if(arguments.length===0)return createSession()
  const result=syncMoveChapter(state,input,context,'reconnect')
  if(!result.ok)return result
  const install=session&&Object.getOwnPropertyDescriptor(session,sessionKey)?.value
  if(typeof install!=='function')return refusal(state,'session')
  return install(state,result,subscribe,update,cancel)
}
