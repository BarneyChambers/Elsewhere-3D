/**
 * Host command boundary for the packs of one world. It returns an immutable
 * proposal. The host must persist next as a single world snapshot conditional
 * on the previous worldRevision before delivering any event. Retry a losing
 * proposal against the latest snapshot. Only the inventory owner transfers goods.
 *
 * id is the exact request ID in this world's command namespace. actor is the
 * authenticated traveller ID. world is the exact JSON world key from atlas.
 * kind is 'pack.take' or the read-only 'pack.inspect'. target is a resolved
 * entity ID, revision the expected unsigned 32-bit target version. tick is an
 * unsigned 64-bit simulation tick. Above Number.MAX_SAFE_INTEGER use the exact
 * canonical decimal string. payload is {payer, cargo, count} with nonempty IDs
 * and an integer item count in [1, 10000], matching the pack transfer range.
 * All fields are required. Only the unclaimed target's holder may be null.
 *
 * The trusted context supplies connection, actor, payer, owner, grant epoch,
 * mode, generator, resolved binding, tick and gameMs (unsigned game milliseconds).
 * State is the complete world command store. target and otherTargets together
 * contain every pack in scope. Grants allow exact roles. committed is the sole
 * receipt/event registry across all these targets. worldRevision is its length.
 * Never create per-pack snapshots or trim history on reconnect.
 * Both local solo and trusted-host sessions use the same admission checks.
 */
const id = x => typeof x === 'string' && x.length > 0
const uint = n => Number.isInteger(n) && n >= 0 && n <= 4294967295
const wide = x => Number.isSafeInteger(x) && x >= 0 ||
  typeof x === 'string' && /^[1-9][0-9]{15,19}$/.test(x) &&
  BigInt(x) > 9007199254740991n && BigInt(x) <= 18446744073709551615n
const count = x => uint(x) && x >= 1 && x <= 10000

function data(x,k) {
  const field = Object.getOwnPropertyDescriptor(x,k)
  return field?.enumerable && Object.hasOwn(field,'value')
}

function shape(x,keys) {
  return x !== null && typeof x === 'object' && Object.getPrototypeOf(x) === Object.prototype &&
    Reflect.ownKeys(x).length === keys.length && keys.every(k => data(x,k))
}

function list(x) {
  if (!Array.isArray(x) || Reflect.ownKeys(x).length !== x.length + 1) return false
  for (let i = 0; i < x.length; i++) if (!data(x,i)) return false
  return true
}

function freeze(value) {
  if (value && typeof value === 'object') {
    for (const field of Object.values(value)) freeze(field)
    Object.freeze(value)
  }
  return value
}
const snapshot = value => freeze(JSON.parse(JSON.stringify(value)))

function worldKey(value,generator) {
  if (!id(value) || !id(generator)) return false
  let key
  try { key = JSON.parse(value) } catch { return false }
  const seed = key?.[1]
  return id(seed) && seed.length <= 80 && seed.trim() === seed && !/[\r\n]/.test(seed) &&
    value === JSON.stringify([generator,seed,'world',1])
}

const requestFields = ['id','actor','world','kind','target','revision','tick','payload']
const payloadFields = ['payer','cargo','count']
const contextFields = ['mode','owner','epoch','connection','actor','payer','generator','binding','tick','gameMs']
const grantFields = ['connection','actor','payer','roles','eligible','capacity']
const targetFields = ['id','role','siteId','kind','source','stock','cargo','revision','holder']
const resultFields = ['id','actor','payer','world','kind','target','revision','tick','cargo','count',
  'source','role','owner','epoch','gameMs','version','remaining','worldRevision']
const eventFields = ['id','cause','owner','kind','subjects','tick','gameMs','version','detail']

function actionEvent(r) {
  return {id:JSON.stringify([r.world,'pack.taken',r.id]),cause:r.id,owner:r.owner,kind:'pack.taken',
    subjects:[r.actor,r.target],tick:r.tick,gameMs:r.gameMs,version:r.version,
    detail:{payer:r.payer,source:r.source,cargo:r.cargo,count:r.count}}
}

// All permitted fields are primitive, so a fixed tuple preserves the complete
// body independently of object key order. Only the transport tick is excluded.
function body(r) {
  return JSON.stringify([r.actor,r.world,r.kind,r.target,r.revision,r.payer,r.cargo,r.count])
}

function validEvent(e,r) {
  if (!shape(e,eventFields) || !list(e.subjects) || e.subjects.length !== 2 ||
      !shape(e.detail,['payer','source','cargo','count'])) return false
  const expected = actionEvent(r)
  return ['id','cause','owner','kind','tick','gameMs','version'].every(k => e[k] === expected[k]) &&
    e.subjects[0] === r.actor && e.subjects[1] === r.target &&
    Object.keys(expected.detail).every(k => e.detail[k] === expected.detail[k])
}

function validTarget(t) {
  return shape(t,targetFields) && ['id','role','siteId','source','cargo'].every(k => id(t[k])) &&
    t.kind === 'pack' && uint(t.revision) && uint(t.stock) && (t.holder === null || id(t.holder))
}

// The registry is global to this world, while stock and target revisions are
// local to each entity. A receipt from another pack must not reset either chain.
function history(state,targets) {
  if (!list(state.committed) || state.worldRevision !== state.committed.length) return false
  const ids = new Set()
  const cursors = new Map()
  for (const t of targets.values()) {
    cursors.set(t.id,{stock:t.stock,version:t.revision,seen:false})
  }
  for (let i = state.committed.length - 1; i >= 0; i--) {
    const row = state.committed[i]
    if (!shape(row,['receipt','event']) || !shape(row.receipt,resultFields)) return false
    const r = row.receipt
    const target = targets.get(r.target)
    const cursor = cursors.get(r.target)
    if (!target || r.worldRevision !== i + 1 ||
        !id(r.id) || ids.has(r.id) || !id(r.actor) || !id(r.payer) || !id(r.owner) || !uint(r.epoch) ||
        !wide(r.tick) || !wide(r.gameMs) || r.kind !== 'pack.take' || r.world !== state.world ||
        r.actor !== target.holder || r.role !== target.role ||
        r.source !== target.source || r.cargo !== target.cargo || !count(r.count) ||
        !uint(r.revision) || r.version !== cursor.version || r.revision + 1 !== cursor.version ||
        r.remaining !== cursor.stock || !uint(cursor.stock + r.count) || !validEvent(row.event,r)) return false
    cursor.version = r.revision
    cursor.stock += r.count
    cursor.seen = true
    ids.add(r.id)
  }
  for (const t of targets.values()) {
    if (cursors.get(t.id).seen !== (t.holder !== null)) return false
  }
  return true
}

export function applyCommand(state, input, context) {
  const refuse = (reason,field,extra = {}) => ({
    ok:false,next:state,events:[],reason,receipt:snapshot({field,recovery:'correct_request',...extra})
  })
  if (!shape(input,requestFields)) return refuse('invalid_command','input')
  for (const name of ['id','actor','world','target']) {
    if (!id(input[name])) return refuse('invalid_command','input.' + name)
  }
  if (!['pack.take','pack.inspect'].includes(input.kind)) return refuse('unknown_kind','input.kind')
  if (!uint(input.revision)) return refuse('invalid_revision','input.revision')
  if (!wide(input.tick)) return refuse('invalid_tick','input.tick')
  if (!shape(input.payload,payloadFields)) return refuse('invalid_payload','input.payload')
  const {payer,cargo,count:amount} = input.payload
  if (!id(payer)) return refuse('invalid_payload','input.payload.payer')
  if (!id(cargo)) return refuse('invalid_payload','input.payload.cargo')
  if (!count(amount)) return refuse('invalid_payload','input.payload.count')

  if (!shape(state,['schema','world','mode','owner','epoch','grants','target','otherTargets','worldRevision','committed']) ||
      state.schema !== 1 || !['trusted-host','solo'].includes(state.mode) ||
      !id(state.owner) || !uint(state.epoch)) return refuse('invalid_state','state')
  if (!shape(context,contextFields)) return refuse('invalid_context','context')
  if (!worldKey(state.world,context.generator) || input.world !== state.world)
    return refuse('world_conflict','input.world',{recovery:'reload_matching_world'})
  if (context.mode !== state.mode) return refuse('wrong_mode','context.mode')
  if (context.owner !== state.owner) return refuse('wrong_owner','context.owner')
  if (context.epoch !== state.epoch) return refuse('wrong_epoch','context.epoch',{recovery:'rejoin'})
  if (!wide(context.tick)) return refuse('invalid_clock','context.tick')
  if (!wide(context.gameMs)) return refuse('invalid_clock','context.gameMs')
  if (!validTarget(state.target)) return refuse('invalid_target','state.target')
  if (!list(state.otherTargets)) return refuse('invalid_target','state.otherTargets')
  const targets = new Map([[state.target.id,state.target]])
  const sources = new Set([state.target.source])
  for (const item of state.otherTargets) {
    if (!validTarget(item) || targets.has(item.id) || sources.has(item.source))
      return refuse('invalid_target','state.otherTargets')
    targets.set(item.id,item)
    sources.add(item.source)
  }
  const t = targets.get(input.target) ?? state.target
  const path = t === state.target ? 'state.target.' : 'state.otherTargets[' + state.otherTargets.indexOf(t) + '].'
  const binding = context.binding
  if (!shape(binding,['schema','planKey','role','entity','siteId']) || binding.schema !== 1 ||
      binding.planKey !== state.world || binding.role !== t.role ||
      binding.entity !== t.id || binding.siteId !== t.siteId) return refuse('role_conflict','context.binding')
  const grants = state.grants
  if (!list(grants) || state.mode === 'solo' && grants.length !== 1 ||
      !grants.every(g => shape(g,grantFields) && ['connection','actor','payer'].every(k => id(g[k])) &&
        list(g.roles) && g.roles.length > 0 && g.roles.every(id) && new Set(g.roles).size === g.roles.length &&
        typeof g.eligible === 'boolean' && uint(g.capacity)) ||
      new Set(grants.map(g => g.connection)).size !== grants.length ||
      new Set(grants.map(g => g.actor)).size !== grants.length) return refuse('invalid_grant','state.grants')
  const grant = grants.find(g => g.connection === context.connection)
  if (!grant) return refuse('not_connected','context.connection',{recovery:'rejoin'})
  if (context.actor !== grant.actor) return refuse('wrong_actor','context.actor')
  if (input.actor !== grant.actor) return refuse('wrong_actor','input.actor')
  if (context.payer !== grant.payer) return refuse('wrong_payer','context.payer')
  if (payer !== grant.payer) return refuse('wrong_payer','input.payload.payer')
  if (!grant.roles.includes(t.role)) return refuse('role_conflict','state.grants.roles')
  if (!history(state,targets)) return refuse('invalid_history','state.committed')

  const request = {id:input.id,actor:input.actor,payer,world:input.world,kind:input.kind,
    target:input.target,revision:input.revision,tick:input.tick,cargo,count:amount}
  const old = state.committed.find(row => row.receipt.id === input.id)?.receipt
  if (old) {
    if (body(old) !== body(request)) {
      const prior = old.actor === grant.actor && old.payer === payer ? {prior:old} : {}
      return refuse('id_conflict','input.id',prior)
    }
    return {ok:true,next:state,events:[],reason:null,receipt:snapshot(old)}
  }
  if (input.target !== t.id) return refuse('wrong_target','input.target')
  if (input.revision !== t.revision) return refuse('stale_revision','input.revision',{
    recovery:'resync_target',resync:{world:state.world,target:t.id,revision:t.revision,
      remaining:t.stock,holder:t.holder}
  })
  if (input.tick !== context.tick) return refuse('stale_tick','input.tick')
  if (cargo !== t.cargo) return refuse('wrong_cargo','input.payload.cargo')
  if (input.kind === 'pack.inspect') return {ok:true,next:state,events:[],reason:null,
    receipt:snapshot({...request,source:t.source,remaining:t.stock,version:t.revision})}
  if (!grant.eligible) return refuse('not_eligible','state.grants.eligible')
  if (t.holder !== null && t.holder !== input.actor) return refuse('already_claimed',path + 'holder')
  if (amount > t.stock) return refuse('insufficient_stock','input.payload.count')
  if (amount > grant.capacity) return refuse('capacity','state.grants.capacity')
  if (t.revision === 4294967295) return refuse('revision_overflow',path + 'revision')

  if (state.worldRevision === 4294967295) return refuse('revision_overflow','state.worldRevision')
  const worldRevision = state.worldRevision + 1
  const receipt = {...request,worldRevision,source:t.source,role:t.role,owner:state.owner,epoch:state.epoch,
    gameMs:context.gameMs,version:t.revision + 1,remaining:t.stock - amount}
  const event = actionEvent(receipt)
  const updated = {...t,stock:receipt.remaining,revision:receipt.version,holder:input.actor}
  const next = snapshot({...state,worldRevision,target:t === state.target ? updated : state.target,
    otherTargets:state.otherTargets.map(item => item === t ? updated : item),
    grants:grants.map(g => g === grant ? {...g,capacity:g.capacity - amount} : g),
    committed:[...state.committed,{receipt,event}]})
  const committed = next.committed.at(-1)
  return {ok:true,next,events:[committed.event],reason:null,receipt:committed.receipt}
}
