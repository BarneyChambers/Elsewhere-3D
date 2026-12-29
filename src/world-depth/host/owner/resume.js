import {commitApplyCommand} from './commit.js'

// A checkpoint is private host data. Persist it before publishing a proposed
// change. The authoritative world still advances only by conditional replacement
// of the complete next snapshot. Never install a pending record as live state.
function checkpoint(state, input, context) {
  const result = commitApplyCommand(state,input,context)
  if (!result.ok) return result
  // Only validated records cross the JSON boundary. Keep the original clocks,
  // binding and grants, never a proposed delta or a derived receipt lookup.
  return JSON.parse(JSON.stringify({schema:1,worldRevision:state.worldRevision,state,input,context}))
}

function recordShape(record) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return false
  const keys = ['schema','worldRevision','state','input','context']
  return Reflect.ownKeys(record).length === keys.length && keys.every(key => {
    const field = Object.getOwnPropertyDescriptor(record,key)
    return field?.enumerable && Object.hasOwn(field,'value')
  })
}

function refuse(state, reason, field, recovery = 'correct_request') {
  return {ok:false,next:state,events:[],reason,receipt:Object.freeze({field,recovery})}
}

// Both histories have passed the contract. Each event is fully determined by
// its receipt, whose fields are all primitive. Compare by name so JSON member
// ordering cannot turn a valid reconnect into a divergent history.
function extendsHistory(saved, current) {
  if (current.worldRevision < saved.worldRevision) return false
  return saved.committed.every(({receipt},index) => {
    const live = current.committed[index].receipt
    return Object.keys(receipt).every(key => receipt[key] === live[key])
  })
}

function restore(record, state, context) {
  const broken = () => refuse(state,'invalid_history','state.committed')
  if (!recordShape(record) || record.schema !== 1) return broken()
  const saved = record.state
  // Rebuild the original calculation from the last committed version. Discard
  // its output even when valid. Only a fresh decision may leave this function.
  const original = commitApplyCommand(saved,record.input,record.context)
  if (!original.ok || record.worldRevision !== saved.worldRevision) return broken()

  // Current authority comes from the caller, never from the pending record.
  // A new grant must explicitly resubmit instead of inheriting pending work.
  const current = commitApplyCommand(state,record.input,context)
  if (!current.ok) return current
  if (saved.mode !== state.mode) return refuse(state,'wrong_mode','context.mode')
  if (saved.owner !== state.owner) return refuse(state,'wrong_owner','context.owner')
  if (saved.epoch !== state.epoch) return refuse(state,'wrong_epoch','context.epoch','rejoin')
  if (record.context.connection !== context.connection) {
    return refuse(state,'not_connected','context.connection','rejoin')
  }
  const binding = record.context.binding
  if (binding.role !== context.binding.role || binding.siteId !== context.binding.siteId) {
    return refuse(state,'role_conflict','context.binding')
  }
  if (!extendsHistory(saved,state)) return broken()
  return current
}

// Ordinary requests and explicit retries retain the contract's three arguments
// and exact result shape. The two operations on this adapter delimit private
// serialization and recovery without adding fields to the world save schema.
export function resumeApplyCommand(state, input, context) {
  return commitApplyCommand(state,input,context)
}

resumeApplyCommand.checkpoint = checkpoint
resumeApplyCommand.restore = restore
Object.freeze(resumeApplyCommand)
