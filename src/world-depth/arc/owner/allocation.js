import {limitsMoveChapter} from './limits.js'

// A scope belongs to one reader. Only its most recent detached inspection
// can be retained. No campaign, command envelope or refusal enters the cache.
const capacity=Object.freeze({handles:1,views:1,bytes:8192})

// Count compact JSON UTF-8 bytes without constructing a wire copy. A lone
// surrogate takes six ASCII bytes in well-formed JSON. Stop at the budget,
// including inside an unusually long ID. Inputs here are contract snapshots.
function stringBytes(text,left) {
  let size=2
  for(let i=0;i<text.length&&size<=left;i++) {
    const c=text.charCodeAt(i)
    if(c===34||c===92||c===8||c===9||c===10||c===12||c===13)size+=2
    else if(c<32)size+=6
    else if(c<128)size++
    else if(c<2048)size+=2
    else if(c>=55296&&c<=57343) {
      const low=text.charCodeAt(i+1)
      if(c<56320&&low>=56320&&low<=57343) {
        size+=4
        i++
      } else size+=6
    } else size+=3
  }
  return size
}

// The inspection schema has fixed nesting depth. Lists contain scalars.
// Count arrays as records and charge for every occurrence on the wire.
function measure(value,work) {
  if(value===null)work.bytes+=4
  else if(typeof value==='string')work.bytes+=stringBytes(value,capacity.bytes-work.bytes)
  else if(typeof value!=='object')work.bytes+=String(value).length
  else {
    work.records++
    work.bytes+=2
    if(Array.isArray(value)) {
      for(let i=0;i<value.length;i++) {
        if(i)work.bytes++
        if(!measure(value[i],work))return false
      }
    } else {
      let comma=false
      for(const key in value) {
        if(!Object.hasOwn(value,key))continue
        if(comma)work.bytes++
        comma=true
        work.bytes+=stringBytes(key,capacity.bytes-work.bytes)+1
        if(!measure(value[key],work))return false
      }
    }
  }
  return work.bytes<=capacity.bytes
}

// Compare only the detached, frozen data returned by the boundary. Never
// compare unvalidated request objects or use an ID as a validation shortcut.
function equal(a,b) {
  if(a===b)return true
  if(!a||!b||typeof a!=='object'||typeof b!=='object')return false
  if(Array.isArray(a)) {
    if(!Array.isArray(b)||a.length!==b.length)return false
    for(let i=0;i<a.length;i++)if(!equal(a[i],b[i]))return false
    return true
  }
  if(Array.isArray(b))return false
  for(const key in a) {
    if(Object.hasOwn(a,key)&&(!Object.hasOwn(b,key)||!equal(a[key],b[key])))return false
  }
  for(const key in b)if(Object.hasOwn(b,key)&&!Object.hasOwn(a,key))return false
  return true
}

function reuse(previous,current) {
  return equal(previous,current)?previous:current
}

function share(last,view) {
  if(!last)return view
  const input=reuse(last.input,view.input)
  const old=last.receipt,now=view.receipt
  if(input===last.input&&equal(old,now))return last
  const clock=reuse(old.clock,now.clock)
  const destination=reuse(old.destination,now.destination)
  const resume=reuse(old.resume,now.resume)
  const receipt=clock===now.clock&&destination===now.destination&&resume===now.resume
    ?now:Object.freeze({...now,clock,destination,resume})
  return Object.freeze({...view,input,receipt,events:last.events})
}

// Keep the working counters separate from the durable view. A released
// handle can neither read through a subsequent acquisition nor release it.
function scope() {
  let active=null,last=null,bytes=0,records=0
  const work={busy:false,bytes:0,records:0}
  function clear() {
    last=null
    bytes=0
    records=0
  }
  function ledger() {
    return Object.freeze({handles:active===null?0:1,records,bytes,working:work.busy?1:0})
  }
  function acquire() {
    if(active!==null||work.busy)return null
    const token={}
    active=token
    function read(state,input,context) {
      if(active!==token||work.busy)return null
      work.busy=true
      try {
        const result=allocationMoveChapter(state,input,context)
        if(!result.ok||active!==token)return result
        if(!measure(result,work)) {
          clear()
          return result
        }
        last=share(last,result)
        bytes=work.bytes
        records=work.records
        return last
      } finally {
        work.bytes=0
        work.records=0
        work.busy=false
      }
    }
    function release() {
      if(active!==token)return false
      active=null
      clear()
      return true
    }
    return Object.freeze({read,release})
  }
  return Object.freeze({acquire,ledger})
}

/**
 * Preserve A08 inspection semantics for one-shot callers. For repeated reads
 * acquire a handle from allocationMoveChapter.scope() and release in finally.
 * The detached input and receipt survive release. Only moveChapter publishes.
 * The ledger measures retained inspection data, excluding caller-owned saves,
 * upstream validation scratch and runtime object overhead.
 */
export function allocationMoveChapter(state,input,context) {
  return limitsMoveChapter(state,input,context)
}

Object.defineProperties(allocationMoveChapter,{
  graph:{value:limitsMoveChapter.graph,enumerable:true},
  limits:{value:limitsMoveChapter.limits,enumerable:true},
  capacity:{value:capacity,enumerable:true},
  scope:{value:scope,enumerable:true}
})
