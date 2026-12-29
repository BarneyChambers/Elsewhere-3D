import {syncApplyCommand} from './sync.js'

const base = Object.getPrototypeOf({})
const id = value => typeof value === 'string' && value.length > 0

function record(value,keys) {
  if (!value || typeof value !== 'object' || Object.getPrototypeOf(value) !== base ||
      Reflect.ownKeys(value).length !== keys.length) return false
  return keys.every(key => {
    const field = Object.getOwnPropertyDescriptor(value,key)
    return field?.enumerable && Object.hasOwn(field,'value')
  })
}

function session(value) {
  return record(value,['generation','invite','connection']) &&
    Number.isInteger(value.generation) && value.generation >= 0 && value.generation <= 4294967295 &&
    (value.invite === null || id(value.invite)) && id(value.connection)
}

function same(a,b) {
  return a.generation === b.generation && a.invite === b.invite && a.connection === b.connection
}

function command(value) {
  return record(value,['id','actor','world','kind','target','revision','tick','payload']) &&
    ['id','actor','world','kind','target'].every(key => id(value[key])) &&
    record(value.payload,['payer','cargo','count']) && id(value.payload.payer) && id(value.payload.cargo) &&
    Number.isInteger(value.payload.count) && value.payload.count >= 1 && value.payload.count <= 10000 &&
    Number.isInteger(value.revision) && value.revision >= 0 && value.revision <= 4294967295 &&
    (Number.isSafeInteger(value.tick) && value.tick >= 0 ||
      typeof value.tick === 'string' && /^[1-9][0-9]{15,19}$/.test(value.tick) &&
      BigInt(value.tick) > 9007199254740991n && BigInt(value.tick) <= 18446744073709551615n)
}

function invalid(reason,field) {
  return {ok:false,reason,receipt:{field,recovery:'correct_request'},events:[]}
}

// A queued callback or a retained public disposer holds only this cell.
// Clearing it cuts every reference to the request, renderer and owner.
function callbacks(cell) {
  return {
    notify(state,context) {
      return cell.current ? cell.current.receive(state,context) : null
    },
    dispose() {
      return cell.current ? cell.current.close() : false
    }
  }
}

// With a reopened save, command and local context, return the complete
// settlement used by a notification. With no arguments create an owner
// for one pending UI slot. Neither route commits or replays a host event.
export function releaseApplyCommand(...args) {
  if (args.length === 0) return subscriptionOwner()
  if (args.length !== 3) return invalid('invalid_context','context')
  const [state,input,context] = args
  return syncApplyCommand(state,input,context)
}

// subscribe(notify) registers a listener and returns its synchronous
// unsubscribe function. Notifications supply a fresh authoritative save
// and sync context. Apply the reset returned by attach or exit to the
// previous pending UI. Settlement releases the listener before rendering.
function subscriptionOwner() {
  let active = null
  let changing = false

  function close(entry) {
    if (entry.cell.current === null) return false
    entry.cell.current = null
    if (active === entry) active = null
    const unsubscribe = entry.unsubscribe
    entry.unsubscribe = null
    entry.input = null
    entry.pending = null
    entry.render = null
    entry.buffer = null
    if (unsubscribe) unsubscribe()
    return true
  }

  function receive(entry,state,context) {
    if (active !== entry || !entry.cell.current) return null
    if (entry.opening) {
      // A source may synchronously deliver its current checkpoint during
      // registration. Wait for its disposable before invoking user code.
      entry.buffer = {state,context}
      return null
    }
    if (changing) return null
    const local = record(context,['authority','session','pending']) ? {
      authority:context.authority,session:context.session,pending:entry.pending
    } : null
    const view = releaseApplyCommand(state,entry.input,local)
    if (active !== entry || !entry.cell.current) return null
    const render = entry.render
    changing = true
    try {
      close(entry)
    } finally {
      changing = false
    }
    render(view)
    return view
  }

  function attach(input,context,subscribe,render) {
    if (changing) return invalid('busy','subscription')
    if (!command(input)) return invalid('invalid_command','input')
    if (!record(context,['authority','session','pending']) || !session(context.session) ||
        !session(context.pending) || !same(context.session,context.pending))
      return invalid('invalid_context','context.pending')
    const authority = context.authority
    const connection = authority && typeof authority === 'object' &&
      Object.getOwnPropertyDescriptor(authority,'connection')
    if (!connection?.enumerable || !Object.hasOwn(connection,'value') ||
        connection.value !== context.session.connection)
      return invalid('session_conflict','context.authority.connection')
    if (typeof subscribe !== 'function') return invalid('invalid_subscription','subscribe')
    if (typeof render !== 'function') return invalid('invalid_subscription','render')

    const pending = {...context.session}
    const entry = {
      input:{...input,payload:{...input.payload}},pending,render,
      cell:{current:null},unsubscribe:null,opening:true,buffer:null
    }
    const handle = callbacks(entry.cell)
    entry.cell.current = {
      receive:(state,current) => receive(entry,state,current),
      close:() => {
        if (changing) return false
        changing = true
        try {
          return close(entry)
        } finally {
          changing = false
        }
      }
    }
    let reset = null
    changing = true
    const previous = active
    try {
      // Stage registration before retiring the working subscription. A
      // failed registration leaves its predecessor intact. The source must
      // register atomically and return the disposer for that exact listener.
      active = entry
      let unsubscribe
      try {
        unsubscribe = subscribe(handle.notify)
      } catch {
        active = previous
        close(entry)
        return invalid('subscription_failed','subscribe')
      }
      if (typeof unsubscribe !== 'function') {
        active = previous
        close(entry)
        return invalid('invalid_subscription','unsubscribe')
      }
      entry.unsubscribe = unsubscribe
      if (previous) {
        if (!same(previous.pending,pending)) {
          reset = releaseApplyCommand(null,previous.input,{
            authority,session:pending,pending:previous.pending
          })
        }
        try {
          close(previous)
        } catch (error) {
          close(entry)
          throw error
        }
      }
      entry.opening = false
    } finally {
      changing = false
    }
    const buffered = entry.buffer
    entry.buffer = null
    if (buffered) receive(entry,buffered.state,buffered.context)
    return {ok:true,reset,dispose:handle.dispose}
  }

  function exit() {
    if (changing || !active) return null
    const entry = active
    const reset = releaseApplyCommand(null,entry.input,{
      authority:null,session:null,pending:entry.pending
    })
    changing = true
    try {
      close(entry)
    } finally {
      changing = false
    }
    return reset
  }

  return {attach,exit}
}
