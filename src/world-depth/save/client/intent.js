import { receiveRestoreLedger } from './receive.js'

// The client journal lives outside the SAVE slots. Persist it with the
// checkpoint. Each fresh interaction supplies its own opaque correlation ID.
// Calling again waits. An explicit {retry:id} permits one unchanged resend.
// The host answers with {id,result}, where result is the complete SAVE reply.
const own = Object.hasOwn
const id = value => typeof value === 'string' && value.length > 0
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value)

function data(value,key) {
  const descriptor = Object.getOwnPropertyDescriptor(value,key)
  return descriptor?.enumerable && own(descriptor,'value')
}

function shape(value,keys) {
  return record(value) && Reflect.ownKeys(value).length === keys.length &&
    keys.every(key => data(value,key))
}

function list(value) {
  if (!Array.isArray(value) || Reflect.ownKeys(value).length !== value.length + 1) return false
  for (let i = 0; i < value.length; i++) if (!data(value,i)) return false
  return true
}

function same(value,expected) {
  if (expected === null || typeof expected !== 'object') return Object.is(value,expected)
  if (value === null || typeof value !== 'object' || Array.isArray(value) !== Array.isArray(expected)) return false
  const keys = Object.keys(expected)
  if (Array.isArray(expected)) {
    if (!list(value) || value.length !== expected.length) return false
  } else if (!shape(value,keys)) return false
  return keys.every(key => same(value[key],expected[key]))
}

const requestKeys = ['world','schema','seq','baseDigest','receipts','changes','lead']
const changeKeys = ['schema','seq','id','target','lead','kind','subject','amount']
const receiptKeys = ['world','schema','seq','baseDigest','lead','last','count']
const pendingKeys = ['id','input','expectedRevision','retried']
const completedKeys = ['id','input','expectedRevision','receipt']

// Inspect the bounded record structure before comparing a reopened journal.
// The SAVE owner validates field values, references, ordering and counts.
function envelope(input) {
  if (!shape(input,requestKeys) || !list(input.receipts) || !list(input.changes) ||
      input.receipts.length !== input.changes.length) return false
  for (const key of requestKeys) {
    if (key !== 'receipts' && key !== 'changes' && typeof input[key] === 'object') return false
  }
  for (let i = 0; i < input.changes.length; i++) {
    const change = input.changes[i]
    if (!id(input.receipts[i]) || !shape(change,changeKeys) ||
        changeKeys.some(key => typeof change[key] === 'object')) return false
  }
  return true
}

function sequence(value) {
  return Number.isSafeInteger(value) && value >= 0 ||
    typeof value === 'string' && /^[1-9][0-9]{15,19}$/.test(value) &&
    BigInt(value) > 9007199254740991n && BigInt(value) <= 18446744073709551615n
}

function journal(state) {
  if (!shape(state,['ledger','pending','completed']) || !list(state.completed)) return false
  const ids = []
  for (let i = 0; i < state.completed.length; i++) {
    const row = state.completed[i]
    if (!shape(row,completedKeys) || !id(row.id) || ids.includes(row.id) ||
        !sequence(row.expectedRevision) || !envelope(row.input) ||
        !shape(row.receipt,receiptKeys)) return false
    ids.push(row.id)
  }
  const pending = state.pending
  return pending === null || shape(pending,pendingKeys) && id(pending.id) &&
    !ids.includes(pending.id) && sequence(pending.expectedRevision) &&
    typeof pending.retried === 'boolean' && envelope(pending.input)
}

// A new mutation starts immediately after its bound revision. An inspection
// covers no changes and binds the inspected sequence itself. Use exact u64
// arithmetic even when a range crosses the safe-integer boundary.
function boundRange(input,revision) {
  if (!sequence(input.seq) || !sequence(revision)) return false
  const length = input.changes.length
  if (!length) return input.seq === revision
  const first = input.changes[0].seq
  return sequence(first) && BigInt(first) === BigInt(revision) + 1n &&
    BigInt(input.seq) === BigInt(revision) + BigInt(length)
}

// Copy only validated fields so neither an interaction nor a host reply
// can subsequently change the operation retained for a retry.
function capture(input) {
  const changes = input.changes.map(change => Object.freeze({...change}))
  return Object.freeze({...input,changes:Object.freeze(changes),receipts:Object.freeze(input.receipts.slice())})
}

function result(next,send,receipt = null) {
  return {ok:true,next,events:[],reason:null,receipt,send}
}

function refusal(state,reason,field) {
  return {ok:false,next:state,events:[],reason,receipt:{field,recovery:'preserve_original'},send:false}
}

function rejected(state,checked) {
  return {ok:false,next:state,events:[],reason:checked.reason,receipt:checked.receipt,send:false}
}

// Validate the active checkpoint independently of the historical request.
// A newer marker must never become the original mutation's revision.
function replay(state,row,context) {
  const ledger = state.ledger
  const active = ledger?.slots?.[ledger.active]
  const input = row.input
  const inspection = {...input,seq:active?.seq,changes:[],receipts:[]}
  const current = receiveRestoreLedger(ledger,inspection,context)
  if (!current.ok) return rejected(state,current)
  if (!boundRange(input,row.expectedRevision) || BigInt(input.seq) > BigInt(active.seq) ||
      BigInt(row.expectedRevision) < BigInt(context.base.seq)) return refusal(state,'invalid_journal','completed')
  let checked
  if (input.changes.length) {
    checked = receiveRestoreLedger(ledger,input,context)
    if (!checked.ok) return rejected(state,checked)
    if (checked.next !== ledger) return refusal(state,'invalid_journal','completed')
  } else {
    const count = Number(BigInt(input.seq) - BigInt(context.base.seq))
    checked = {receipt:{...current.receipt,seq:input.seq,count,last:count ? active.receipts[count-1] : null}}
  }
  if (!same(row.receipt,checked.receipt)) return refusal(state,'invalid_journal','completed')
  return result(state,false,checked.receipt)
}

export function intentRestoreLedger(state, input, context, response) {
  if (!journal(state)) return refusal(state,'invalid_journal','state')
  if (!shape(input,['id','input']) || !id(input.id)) return refusal(state,'invalid_intent','id')
  const pending = state.pending
  const done = state.completed.find(row => row.id === input.id)
  if (done) {
    if (!same(input.input,done.input)) return refusal(state,'id_conflict','id')
    return replay(state,done,context)
  }
  if (pending && pending.id !== input.id) return refusal(state,'request_pending','id')
  if (pending && !same(input.input,pending.input)) return refusal(state,'id_conflict','id')
  const operation = pending ? pending.input : input.input
  const checked = receiveRestoreLedger(state.ledger,operation,context)
  if (!checked.ok) return rejected(state,checked)
  const active = state.ledger.slots[state.ledger.active]
  if (!pending) {
    if (response !== undefined) return refusal(state,'unexpected_response','response')
    // Already published prefixes can be read directly through SAVE. Only a
    // contiguous new range or a current inspection creates a host intention.
    if (!boundRange(operation,active.seq)) return refusal(state,'revision_conflict','expectedRevision')
    const request = Object.freeze({id:input.id,input:capture(operation),expectedRevision:active.seq,retried:false})
    return result({...state,pending:request},true)
  }
  if (pending.expectedRevision !== active.seq || !boundRange(operation,pending.expectedRevision))
    return refusal(state,'revision_conflict','expectedRevision')
  if (response === undefined) return result(state,false)
  if (shape(response,['retry'])) {
    if (response.retry !== pending.id) return refusal(state,'correlation_mismatch','retry')
    if (pending.retried) return result(state,false)
    return result({...state,pending:Object.freeze({...pending,retried:true})},true)
  }
  if (!record(response) || !data(response,'id') || response.id !== pending.id)
    return refusal(state,'correlation_mismatch','response.id')
  // An acknowledgement must supply a concrete host reply. A local preview
  // cannot complete a pending request, even if its correlation ID matches.
  if (!data(response,'result') || !record(response.result))
    return refusal(state,'result_mismatch','result')
  if (!shape(response,['id','result'])) return refusal(state,'correlation_mismatch','response.id')
  const acknowledged = receiveRestoreLedger(state.ledger,operation,context,response.result)
  if (!acknowledged.ok) return rejected(state,acknowledged)
  const completed = Object.freeze({id:pending.id,input:capture(operation),
    expectedRevision:pending.expectedRevision,receipt:acknowledged.receipt})
  return result({ledger:acknowledged.next,pending:null,completed:[...state.completed,completed]},
    false,acknowledged.receipt)
}
