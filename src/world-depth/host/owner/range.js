import {overlapApplyCommand} from './overlap.js'

// A partition is a nonempty array of {input,context} pairs from the host.
// Partitions may overlap. All rows nominate packs in the same complete world
// snapshot. Never use a client partition label as ownership or authority.
// A batch is one conditional replacement of the original world revision.
// Discard the entire proposal on a lost race and reopen the committed store.
function data(record,key) {
  const field = Object.getOwnPropertyDescriptor(record,key)
  return field?.enumerable && Object.hasOwn(field,'value')
}

function dense(rows) {
  if (!Array.isArray(rows) || !rows.length || Reflect.ownKeys(rows).length !== rows.length + 1) return false
  for (let i = 0; i < rows.length; i++) {
    if (!data(rows,i)) return false
  }
  return true
}

function pair(row) {
  return row !== null && typeof row === 'object' && !Array.isArray(row) &&
    Reflect.ownKeys(row).length === 2 && data(row,'input') && data(row,'context')
}

function refuse(state,reason,field) {
  return {ok:false,next:state,events:[],reason,
    receipt:Object.freeze({field,recovery:'correct_request'})}
}

function conflict(state) {
  return refuse(state,'id_conflict','input.id')
}

function intent(input) {
  const {actor,world,kind,target,revision,payload} = input
  return JSON.stringify([actor,world,kind,target,revision,payload.payer,payload.cargo,payload.count])
}

function compare(a,b) {
  return a < b ? -1 : a > b ? 1 : 0
}

// Clocks have passed the contract's u64 check. Decimal length then lexical
// order compares both supported representations without rounding a tick.
function clock(a,b) {
  const left = String(a)
  const right = String(b)
  return left.length - right.length || compare(left,right)
}

function order(a,b) {
  return compare(a.input.target,b.input.target) || compare(a.input.id,b.input.id) ||
    clock(a.input.tick,b.input.tick) || clock(a.context.gameMs,b.context.gameMs)
}

function pack(state,id) {
  return state.target.id === id ? state.target : state.otherTargets.find(t => t.id === id)
}

// The first pass authenticates every occurrence, including duplicates. A
// successful preflight is private. It cannot debit the shared capacity or
// make a sibling's proposed receipt visible to an unauthorised connection.
function prepare(state,partitions) {
  const malformed = () => refuse(state,'invalid_partition','partitions')
  if (!dense(partitions)) return malformed()
  const rows = []
  for (const partition of partitions) {
    if (!dense(partition)) return malformed()
    for (const row of partition) {
      if (!pair(row)) return malformed()
      rows.push(row)
    }
  }
  const bodies = []
  let cargoFailure
  for (const {input,context} of rows) {
    const checked = overlapApplyCommand(state,input,context)
    // wrong_cargo follows complete shape, authority, history and clock checks.
    // Keep the row for identity comparison so a conflicting copy cannot hide
    // behind the order in which the partitions happened to arrive.
    if (!checked.ok && checked.reason !== 'wrong_cargo') return checked
    if (!checked.ok) cargoFailure ??= checked
    const body = intent(input)
    const known = bodies.find(item => item.id === input.id)
    if (known && known.body !== body) return conflict(state)
    if (!known) bodies.push({id:input.id,body})
  }
  if (cargoFailure) return cargoFailure
  rows.sort(order)
  return {ok:true,rows:rows.filter((row,i) => !i || rows[i - 1].input.id !== row.input.id)}
}

// A staged refusal rolls back the whole set. A stale contender must resync
// against the original durable pack, never a version we are discarding.
function rollback(state,result,target) {
  if (result.reason !== 'stale_revision') return {...result,next:state,events:[]}
  const current = pack(state,target)
  const resync = Object.freeze({world:state.world,target:current.id,revision:current.revision,
    remaining:current.stock,holder:current.holder})
  return {...result,next:state,events:[],receipt:Object.freeze({...result.receipt,resync})}
}

// Use the global registry on every step, even across disjoint packs. One
// owner's result can contain several historical receipts, but its version
// always describes the final pack. Delta events come only from new commits.
function batch(state,partitions) {
  const prepared = prepare(state,partitions)
  if (!prepared.ok) return prepared
  let next = state
  const owners = []
  const events = []
  for (const {input,context} of prepared.rows) {
    const result = overlapApplyCommand(next,input,context)
    if (!result.ok) return rollback(state,result,input.target)
    next = result.next
    let owner = owners.at(-1)
    if (!owner || owner.target !== input.target) {
      owner = {target:input.target,receipts:[]}
      owners.push(owner)
    }
    owner.receipts.push(result.receipt)
    for (const event of result.events) events.push(event)
  }
  for (const owner of owners) {
    owner.version = pack(next,owner.target).revision
    Object.freeze(owner.receipts)
    Object.freeze(owner)
  }
  const receipt = Object.freeze({worldRevision:next.worldRevision,owners:Object.freeze(owners)})
  return Object.freeze({ok:true,next,events:Object.freeze(events),reason:null,receipt})
}

// Keep the ordinary command and private pending-record interfaces intact.
// Persist the complete next snapshot before publishing any returned event.
export function rangeApplyCommand(state, input, context) {
  return overlapApplyCommand(state,input,context)
}

rangeApplyCommand.batch = batch
rangeApplyCommand.propose = overlapApplyCommand.propose
rangeApplyCommand.resolve = overlapApplyCommand.resolve
Object.freeze(rangeApplyCommand)
