import {migrateApplyCommand} from './migrate.js'

// The owner result remains private to the host. Only diagnostic is suitable
// for a decision log. Never copy a grant, event, receipt, resync, rejected
// payload or player identity into that record. Request and pack IDs are the
// public correlation keys. The host retains the corresponding command store.
function freezeRecord(value) {
  if (value !== null && typeof value === 'object') {
    for (const child of Object.values(value)) freezeRecord(child)
    Object.freeze(value)
  }
  return value
}

function pack(state,id) {
  return state.target.id === id ? state.target : state.otherTargets.find(item => item.id === id)
}

// Only inspect validated snapshots. An imported read can change the schema
// without taking inventory. A replay can describe a much older target version.
function changes(state,result) {
  const delta = {}
  if (!result.ok || result.next === state) return delta
  const {next,receipt} = result
  if (state.schema !== next.schema) delta.schema = [state.schema,next.schema]
  const revision = Object.hasOwn(state,'worldRevision') ? state.worldRevision : null
  if (revision !== next.worldRevision) delta.worldRevision = [revision,next.worldRevision]
  if (result.events.length === 0) return delta

  const before = pack(state,receipt.target)
  const after = pack(next,receipt.target)
  const index = state.grants.findIndex(grant => grant.actor === receipt.actor)
  delta.revision = [before.revision,after.revision]
  delta.stock = [before.stock,after.stock]
  delta.capacityChange = next.grants[index].capacity - state.grants[index].capacity
  if (before.holder !== after.holder) delta.claimed = [before.holder !== null,after.holder !== null]
  delta.journal = [state.committed.length,next.committed.length]
  delta.events = result.events.length
  return delta
}

function outcome(result) {
  if (!result.ok) return 'refuse'
  if (result.events.length) return 'commit'
  return result.receipt.kind === 'pack.inspect' ? 'inspect' : 'replay'
}

// These are mutually exclusive host dispositions, not fabricated contenders.
// A single request has no competing command IDs. Explain why the host could
// not take either of the other two paths for that request.
function alternatives(chosen,result) {
  if (chosen === 'refuse') {
    return [
      {candidate:'commit',reason:result.reason,field:result.receipt.field},
      {candidate:'replay',reason:'no_authorised_match'}
    ]
  }
  if (chosen === 'replay') {
    return [
      {candidate:'commit',reason:'already_committed'},
      {candidate:'refuse',reason:'matching_saved_body'}
    ]
  }
  if (chosen === 'inspect') {
    return [
      {candidate:'commit',reason:'read_only'},
      {candidate:'replay',reason:'no_saved_receipt'}
    ]
  }
  return [
    {candidate:'replay',reason:'new_request'},
    {candidate:'refuse',reason:'admitted'}
  ]
}

function compare(a,b) {
  return a < b ? -1 : a > b ? 1 : 0
}

function rank(a,b) {
  return compare(b.priority,a.priority) || compare(a.id,b.id) ||
    compare(a.reason,b.reason) || compare(a.field,b.field)
}

// A successful batch has already passed the owner's dense-array and trusted
// priority checks. Re-evaluate each alternative against the original snapshot
// solely to explain the result. Never advance the store between candidates.
// Retain at most two explanations. Do not read an invalid command's fields.
function contenders(state,input,context,result) {
  const winner = result.receipt
  const rejected = []
  let winningPriority = -1
  let winnerSeen = false
  function retain(row) {
    rejected.push(row)
    rejected.sort(rank)
    if (rejected.length > 2) rejected.pop()
  }
  for (let i = 0; i < input.length; i++) {
    const {priority,context:authority} = context[i]
    // A nested array is an invalid single command in orderApplyCommand.
    // Do not reinterpret it as another contest here.
    if (Array.isArray(input[i]) || Array.isArray(authority)) continue
    const candidate = migrateApplyCommand(state,input[i],authority)
    if (!candidate.ok) {
      retain({priority,id:'',reason:candidate.reason,field:candidate.receipt.field})
      continue
    }
    const {receipt} = candidate
    if (receipt.id === winner.id && JSON.stringify(receipt) === JSON.stringify(winner)) {
      if (!winnerSeen) {
        winningPriority = priority
        winnerSeen = true
        continue
      }
      const lower = Math.min(winningPriority,priority)
      winningPriority = Math.max(winningPriority,priority)
      retain({priority:lower,id:receipt.id,reason:'duplicate_attempt',field:''})
      continue
    }
    const reason = receipt.id === winner.id ? 'attempt_order' : 'request_id_order'
    retain({priority,id:receipt.id,reason,field:''})
  }
  return rejected.map(row => {
    if (row.field) return {candidate:'refuse',reason:row.reason,field:row.field}
    const reason = row.priority < winningPriority ? 'lower_priority' : row.reason
    return {candidate:row.id,reason}
  })
}

// Preserve the complete migration, ordering, validation and journal boundary.
// Persist next conditionally on the prior revision before publishing events.
// Diagnostics are outside the checkpoint and never become a receipt key.
export function diagnosticsApplyCommand(state, input, context) {
  const result = migrateApplyCommand(state,input,context)
  const chosen = outcome(result)
  const rejected = result.ok && Array.isArray(input) ? contenders(state,input,context,result) : []
  for (const alternative of alternatives(chosen,result)) {
    if (rejected.length === 2) break
    rejected.push(alternative)
  }
  const diagnostic = {chosen,rejected,delta:changes(state,result)}
  if (result.ok) {
    diagnostic.request = result.receipt.id
    diagnostic.target = result.receipt.target
    diagnostic.version = result.receipt.version
  } else {
    diagnostic.reason = result.reason
    diagnostic.field = result.receipt.field
  }
  return Object.freeze({...result,diagnostic:freezeRecord(diagnostic)})
}
