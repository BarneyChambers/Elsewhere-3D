import {receiveResolveRole} from './receive.js'
import {GENERATOR_ID} from '../../../../Elsewhere/src/revision.js'

const record = value => value !== null && typeof value === 'object' &&
  [Object.prototype, null].includes(Object.getPrototypeOf(value))
const own = (value,key) => Object.hasOwn(value,key)
const id = value => typeof value === 'string' && value.length > 0
const natural = value => Number.isSafeInteger(value) && value >= 0
const u16 = value => natural(value) && value <= 65535
const i16 = value => Number.isInteger(value) && value >= -32768 && value <= 32767
const point = value => Array.isArray(value) && value.length === 3 &&
  [0,1,2].every(i => own(value,i) && Number.isFinite(value[i]))
const fields = ['planKey','schema','role','entity','level','source','slot']

// Inspect all rows before offering an operation to the transport. The atlas
// remains authoritative for the actual lookup and the acknowledged receipt.
function inspect(plan,input,refuse) {
  const rows = plan.bindings
  if (!Array.isArray(rows) && !record(rows)) return refuse('invalid_manifest','context.plan.bindings')
  const entries = Array.isArray(rows) ? Array.from(rows,(row,i) => [i,row]) : Object.entries(rows)
  const name = row => id(row?.role) ? row.role : ''
  entries.sort(([,a],[,b]) => name(a) < name(b) ? -1 : name(a) > name(b) ? 1 : 0)
  const index = Object.create(null)
  const resolved = Object.create(null)
  const entities = new Set()
  for (const [key,row] of entries) {
    const field = 'context.plan.bindings[' + JSON.stringify(key) + ']'
    if (!record(row) || !id(row.role) || (typeof key === 'string' && key !== row.role))
      return refuse('invalid_role',field + '.role')
    if (own(index,row.role)) return refuse('duplicate_binding',field + '.role')
    if (!u16(row.slot)) return refuse('invalid_slot',field + '.slot')
    if (own(row,'source') && !id(row.source)) return refuse('invalid_id',field + '.source')
    if (own(row,'aliasOf')) {
      if (!id(row.aliasOf)) return refuse('missing_required_role',field + '.aliasOf')
    } else {
      if (!id(row.id)) return refuse('invalid_id',field + '.id')
      if (entities.has(row.id)) return refuse('duplicate_binding',field + '.id')
      if (!id(row.siteId)) return refuse('invalid_id',field + '.siteId')
      if (!i16(row.level)) return refuse('invalid_level',field + '.level')
      if (!point(row.at)) return refuse('invalid_position',field + '.at')
      entities.add(row.id)
      resolved[row.role] = row
    }
    index[row.role] = row
  }
  for (const role of Object.keys(index).sort()) {
    let target = role
    const chain = new Set()
    while (!own(resolved,target)) {
      if (chain.has(target)) return refuse('alias_cycle','context.plan.bindings.' + target + '.aliasOf')
      if (!own(index,target)) return refuse('missing_required_role','context.plan.bindings.' + role + '.aliasOf')
      chain.add(target)
      target = index[target].aliasOf
    }
    const canonical = resolved[target]
    for (const alias of chain) {
      const row = index[alias]
      const field = 'context.plan.bindings.' + alias
      for (const key of ['id','siteId','level','source']) {
        if (own(row,key) && row[key] !== canonical[key]) return refuse('duplicate_binding',field + '.' + key)
      }
      if (own(row,'at') && (!point(row.at) || row.at.some((n,i) => n !== canonical.at[i])))
        return refuse('duplicate_binding',field + '.at')
      resolved[alias] = canonical
    }
  }
  const binding = resolved[input.role]
  if (!binding) return refuse('missing_required_role','input.role')
  if (binding.id !== input.entity) return refuse('binding_conflict','input.entity')
  if (binding.level !== input.level) return refuse('binding_conflict','input.level')
  const requested = index[input.role]
  if (requested.slot !== input.slot) return refuse('binding_conflict','input.slot')
  // The alias owns the logical slot. Its physical source belongs to the terminal.
  if (own(input,'source') && (!own(binding,'source') || input.source !== binding.source))
    return refuse('binding_conflict','input.source')
  return {ok:true,binding}
}

function sameInput(a,b) {
  return record(a) && Object.keys(a).length === Object.keys(b).length &&
    fields.every(key => own(a,key) === own(b,key) && a[key] === b[key])
}

// The caller retains the returned receipt separately from the world save.
// A pending receipt is the outstanding operation. A repeated trigger returns
// that same receipt. After acknowledgement only an explicit retry reuses it.
export function intentResolveRole(state,input,context) {
  const refuse = (reason,field,actual = input?.schema) => ({
    ok:false, next:state, events:[], reason,
    receipt:Object.freeze(reason === 'version_conflict'
      ? {field,recovery:'reload_matching_world',supportedSchema:1,actualSchema:natural(actual) ? actual : null}
      : {field})
  })
  const success = receipt => ({ok:true,next:state,events:[],reason:null,receipt})
  if (!record(input)) return refuse('invalid_input','input')
  for (const key of Object.keys(input)) {
    if (!fields.includes(key)) return refuse('unknown_field','input.' + key)
  }
  for (const key of fields) {
    if (key !== 'source' && !own(input,key)) return refuse('missing_field','input.' + key)
  }
  for (const key of ['planKey','role','entity','source']) {
    if (own(input,key) && !id(input[key])) return refuse('invalid_id','input.' + key)
  }
  if (!u16(input.schema)) return refuse('invalid_schema','input.schema')
  if (input.schema !== 1) return refuse('version_conflict','input.schema')
  if (!i16(input.level)) return refuse('invalid_level','input.level')
  if (!u16(input.slot)) return refuse('invalid_slot','input.slot')
  if (!record(context) || !record(context.pair)) return refuse('invalid_pair','context.pair')
  const {pair,plan,requestId,generation,previous,action = 'trigger'} = context
  if (!id(pair.generator) || !id(pair.game) || !id(pair.atlas) || pair.atlas !== pair.pin)
    return refuse('version_conflict','context.pair')
  if (!record(plan) || !id(plan.seed) || plan.seed.length > 80 || plan.seed.trim() !== plan.seed ||
      /[\r\n]/.test(plan.seed)) return refuse('invalid_seed','context.plan.seed')
  if (plan.version !== 1) return refuse('version_conflict','context.plan.version',plan.version ?? null)
  const key = JSON.stringify([pair.generator,plan.seed,'world',1])
  if (plan.key !== key) return refuse('version_conflict','context.plan.key')
  if (input.planKey !== key) return refuse('version_conflict','input.planKey')
  if (!record(state) || state.planKey !== key) return refuse('version_conflict','state.planKey')
  // Validate the live world before issuing, acknowledging or reusing an ID.
  // An offline replay can omit the world and supply its original pair.
  if (own(context,'world')) {
    const {world} = context
    if (world?.generatorId !== GENERATOR_ID || pair.generator !== GENERATOR_ID)
      return refuse('version_conflict','context.world.generatorId')
    if (world.seed !== plan.seed) return refuse('version_conflict','context.world.seed')
    if (own(world,'worldPlan') && world.worldPlan?.key !== plan.key)
      return refuse('version_conflict','context.world.worldPlan.key')
  }
  if (!natural(state.revision)) return refuse('invalid_revision','state.revision')
  if (!natural(requestId)) return refuse('invalid_request','context.requestId')
  if (!natural(generation)) return refuse('invalid_request','context.generation')
  if (!['trigger','retry'].includes(action)) return refuse('invalid_action','context.action')
  const selected = inspect(plan,input,refuse)
  if (!selected.ok) return selected
  // A regenerated manifest can move a site without changing the world key.
  // Resolve both manifests by role so harmless row reordering is accepted.
  if (own(context,'world') && own(context.world,'worldPlan') && context.world.worldPlan !== plan) {
    const active = context.world.worldPlan
    if (active.version !== plan.version || active.seed !== plan.seed)
      return refuse('version_conflict','context.world.worldPlan')
    const current = inspect(active,input,refuse)
    if (!current.ok) return current
    const original = selected.binding
    const next = current.binding
    if (original.role !== next.role || original.siteId !== next.siteId ||
        own(original,'source') !== own(next,'source') ||
        (own(original,'source') && original.source !== next.source) ||
        original.at.some((position,i) => position !== next.at[i]))
      return refuse('binding_conflict','context.world.worldPlan.bindings')
  }
  let nextId = requestId
  if (previous !== undefined) {
    if (!record(previous) || !natural(previous.id) || !record(previous.input) ||
        !['pending','acknowledged'].includes(previous.phase)) return refuse('invalid_request','context.previous')
    if (previous.generation !== generation) return refuse('stale_reply','context.previous.generation')
    if (previous.input.planKey !== key) return refuse('version_conflict','context.previous.input.planKey')
    if (previous.revision !== state.revision) return refuse('revision_conflict','context.previous.revision')
    if (previous.phase === 'pending' || action === 'retry' || own(context,'reply')) {
      if (!sameInput(previous.input,input)) return refuse('request_conflict','context.previous.input')
      if (previous.phase === 'acknowledged') {
        if (!record(previous.result)) return refuse('invalid_reply','context.previous.result')
        const checked = receiveResolveRole(state,input,{
          ...context,requestId:previous.id,
          reply:{id:previous.id,generation,data:success(previous.result)}
        })
        if (!checked.ok) return checked
        if (own(context,'reply')) {
          const duplicate = receiveResolveRole(state,input,{...context,requestId:previous.id})
          if (!duplicate.ok) return duplicate
        }
        return success(previous)
      }
      if (!own(context,'reply')) return success(previous)
      const answer = receiveResolveRole(state,input,{...context,requestId:previous.id})
      if (!answer.ok) return answer
      return success(Object.freeze({phase:'acknowledged',id:previous.id,generation,
        revision:state.revision,input:Object.freeze({...input}),result:answer.receipt}))
    }
    if (previous.id === Number.MAX_SAFE_INTEGER) return refuse('request_exhausted','context.previous.id')
    nextId = Math.max(requestId,previous.id + 1)
  } else {
    if (own(context,'reply')) return refuse('stale_reply','context.reply')
    if (action === 'retry') return refuse('missing_request','context.previous')
  }
  return success(Object.freeze({phase:'pending',id:nextId,generation,revision:state.revision,
    input:Object.freeze({...input})}))
}
