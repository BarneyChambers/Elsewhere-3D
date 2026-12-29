import {evaluateApplyCommand} from './evaluate.js'

// A single request keeps the existing command and authority shapes. For a
// contest the host supplies parallel arrays of commands and trusted decision
// records {priority, context}. Larger unsigned priorities go first. Priority
// never enters the client command, canonical body or saved receipt.
function refusal(state,reason,field) {
  return Object.freeze({
    ok:false,next:state,events:Object.freeze([]),reason,
    receipt:Object.freeze({field,recovery:'correct_request'})
  })
}

function ownData(record,key) {
  const field = Object.getOwnPropertyDescriptor(record,key)
  return field?.enumerable && Object.hasOwn(field,'value') ? field : null
}

function dense(rows) {
  if (!Array.isArray(rows) || Reflect.ownKeys(rows).length !== rows.length + 1) return false
  for (let i = 0; i < rows.length; i++) {
    if (!ownData(rows,i)) return false
  }
  return true
}

function decision(row) {
  return row !== null && typeof row === 'object' &&
    Object.getPrototypeOf(row) === Object.getPrototypeOf({}) &&
    Reflect.ownKeys(row).length === 2 && ownData(row,'priority') && ownData(row,'context')
}

function compare(a,b) {
  return a < b ? -1 : a > b ? 1 : 0
}

function rank(a,b) {
  return compare(b.priority,a.priority) || compare(a.id,b.id)
}

// Repeated transport attempts with the same ID and body can arrive together.
// Use the earliest admitted host tick for that ID at equal priority. The
// persisted receipt already fixes the tick for retries after a checkpoint.
function compareAttempt(a,b) {
  return rank(a,b) || compare(BigInt(a.receipt.tick),BigInt(b.receipt.tick)) ||
    compare(JSON.stringify(a.receipt),JSON.stringify(b.receipt))
}

function sameCommand(a,b) {
  return ['actor','world','kind','target','revision','payer','cargo','count']
    .every(key => a[key] === b[key])
}

function compareRefusal(a,b) {
  return rank(a,b) || compare(a.result.reason,b.result.reason) ||
    compare(JSON.stringify(a.result.receipt),JSON.stringify(b.result.receipt))
}

// Evaluate against one unchanged world revision. Only the winning proposal
// escapes. Persist its complete next snapshot conditionally before publishing
// its events. If that comparison fails, resolve again on the latest snapshot.
export function orderApplyCommand(state, input, context) {
  if (!Array.isArray(input) && !Array.isArray(context)) {
    return evaluateApplyCommand(state,input,context)
  }
  if (!dense(input) || input.length === 0) return refusal(state,'invalid_candidates','input')
  if (!dense(context) || context.length !== input.length) {
    return refusal(state,'invalid_candidates','context')
  }
  if (!context.every(decision)) return refusal(state,'invalid_candidates','context')
  if (!context.every(row => Number.isInteger(row.priority) && row.priority >= 0 && row.priority <= 4294967295)) {
    return refusal(state,'invalid_priority','context.priority')
  }

  const eligible = []
  let rejected = null
  for (let i = 0; i < input.length; i++) {
    const command = input[i]
    const {priority,context:authority} = context[i]
    const result = evaluateApplyCommand(state,command,authority)
    if (!result.ok) {
      const field = command !== null && typeof command === 'object' && ownData(command,'id')
      const id = typeof field?.value === 'string' ? field.value : ''
      const row = {priority,id,result}
      if (!rejected || compareRefusal(row,rejected) < 0) rejected = row
      continue
    }
    const {receipt} = result
    eligible.push({priority,id:receipt.id,receipt,result})
  }
  if (eligible.length === 0) return rejected.result

  // No random draw is needed. Compare exact JS strings by UTF-16 code unit.
  // Two eligible bodies cannot establish competing meanings for one new ID.
  const byId = eligible.slice().sort((a,b) => compare(a.id,b.id))
  for (let i = 1; i < byId.length; i++) {
    const previous = byId[i - 1]
    const current = byId[i]
    if (previous.id === current.id && !sameCommand(previous.receipt,current.receipt)) {
      return refusal(state,'id_conflict','input.id')
    }
  }
  eligible.sort(compareAttempt)
  return eligible[0].result
}
