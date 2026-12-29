import {applyCommand} from '../contract.js'

const recordBase = Object.getPrototypeOf({})
const arrayBase = Object.getPrototypeOf([])
const id = value => typeof value === 'string' && value.length > 0
const uint = value => Number.isInteger(value) && value >= 0 && value <= 4294967295

function data(value,key) {
  const descriptor = Object.getOwnPropertyDescriptor(value,key)
  return descriptor?.enumerable && Object.hasOwn(descriptor,'value')
}

function record(value,keys) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    Object.getPrototypeOf(value) === recordBase && Reflect.ownKeys(value).length === keys.length &&
    keys.every(key => data(value,key))
}

// Traverse only the locally established shape. Accessors, unexpected keys,
// sparse lists and different primitive values cannot enter a returned result.
function matches(value,expected) {
  if (expected === null || typeof expected !== 'object') return Object.is(value,expected)
  if (Array.isArray(expected)) {
    if (!Array.isArray(value) || Object.getPrototypeOf(value) !== arrayBase ||
        value.length !== expected.length || Reflect.ownKeys(value).length !== expected.length + 1) return false
    return expected.every((item,index) => data(value,index) && matches(value[index],item))
  }
  const keys = Object.keys(expected)
  return record(value,keys) && keys.every(key => matches(value[key],expected[key]))
}

function session(value) {
  return record(value,['generation','invite','connection']) && uint(value.generation) &&
    (value.invite === null || id(value.invite)) && id(value.connection)
}

const stateKeys = ['schema','world','mode','owner','epoch','grants','target','otherTargets','worldRevision','committed']
const receiptKeys = ['id','actor','payer','world','kind','target','revision','tick','cargo','count',
  'source','role','owner','epoch','gameMs','version','remaining','worldRevision']

// The connection owner may supply a separately authenticated durable snapshot
// after a missed commit. Never derive its authority from packet.next.
// Rebuild each missing transfer through the owner, then compare the entire
// checkpoint. Larger gaps require the normal full reconnect snapshot route.
function advance(state,checkpoint,authority) {
  if (!record(state,stateKeys) || !record(checkpoint,stateKeys) ||
      !uint(state.worldRevision) || !uint(checkpoint.worldRevision) ||
      checkpoint.worldRevision <= state.worldRevision ||
      checkpoint.worldRevision - state.worldRevision > 32 ||
      !Array.isArray(checkpoint.committed) || checkpoint.committed.length !== checkpoint.worldRevision ||
      !Array.isArray(state.grants) || !Array.isArray(state.otherTargets) ||
      !['schema','world','owner','mode','epoch'].every(key => checkpoint[key] === state[key]) ||
      !data(authority,'generator')) return false
  let current = state
  for (let index = state.worldRevision; index < checkpoint.worldRevision; index++) {
    if (!data(checkpoint.committed,index)) return false
    const row = checkpoint.committed[index]
    if (!record(row,['receipt','event']) || !record(row.receipt,receiptKeys)) return false
    const r = row.receipt
    if (r.worldRevision !== index + 1 || r.world !== state.world || r.owner !== state.owner ||
        r.epoch !== state.epoch || r.kind !== 'pack.take') return false
    const grant = current.grants.find(item => item?.actor === r.actor && item.payer === r.payer)
    const target = current.target?.id === r.target ? current.target : current.otherTargets.find(item => item?.id === r.target)
    if (!grant || !target || target.role !== r.role || target.source !== r.source) return false
    const input = {id:r.id,actor:r.actor,world:r.world,kind:r.kind,target:r.target,revision:r.revision,
      tick:r.tick,payload:{payer:r.payer,cargo:r.cargo,count:r.count}}
    const binding = {schema:1,planKey:state.world,role:target.role,entity:target.id,siteId:target.siteId}
    const context = {mode:state.mode,owner:state.owner,epoch:state.epoch,connection:grant.connection,
      actor:grant.actor,payer:grant.payer,generator:authority.generator,binding,tick:r.tick,gameMs:r.gameMs}
    const proposal = applyCommand(current,input,context)
    if (!proposal.ok || proposal.events.length !== 1 || !matches(row,proposal.next.committed[index])) return false
    current = proposal.next
  }
  return matches(checkpoint,current)
}

// A correction can settle a stale target, replay a transfer, or return the
// caller's original receipt when the retry changed its body. Only the owner
// decides whether the actor and payer may receive that prior receipt.
function settlesCheckpoint(expected,before) {
  if (expected.next !== before || expected.events.length !== 0) return false
  if (expected.ok) return expected.receipt.kind === 'pack.take'
  if (expected.reason === 'stale_revision') return true
  return expected.reason === 'id_conflict' && Object.hasOwn(expected.receipt,'prior')
}

// state is the consumer's last committed copy. The locally retained command,
// pending session, active session and authority come from the caller. Optional
// checkpoint is the authenticated host save for a missed commit.
// Solo follows the same rules with a null invite. Increment generation on
// replacement. Apply the returned ui instruction only to this request.
export function receiveApplyCommand(state,packet,context) {
  const reject = (reason,field,recovery = 'resync_host',ui = 'keep') => ({
    ok:false,next:state,events:[],reason,receipt:{field,recovery},ui
  })
  const keys = ['input','authority','session','pending']
  const withCheckpoint = record(context,[...keys,'checkpoint'])
  if ((!withCheckpoint && !record(context,keys)) || !session(context.pending))
    return reject('invalid_context','context','rejoin')
  const {input,authority,session:active,pending} = context
  if (active === null) return reject('not_connected','context.session','rejoin','reset')
  if (!session(active)) return reject('invalid_context','context','rejoin')
  if (!matches(pending,active)) return reject('session_changed','context.pending','rejoin','reset')
  if (!authority || typeof authority !== 'object' || !data(authority,'connection') ||
      authority.connection !== active.connection) return reject('session_conflict','context.authority.connection','rejoin')
  if (!record(packet,['version','id','session','result'])) return reject('invalid_packet','packet')
  if (packet.version !== 1) return reject('unsupported_version','packet.version','reload_matching_world')
  if (!matches(packet.session,active)) return reject('session_conflict','packet.session','rejoin')
  if (!input || typeof input !== 'object' || !data(input,'id') || !id(input.id) || packet.id !== input.id)
    return reject('request_conflict','packet.id')
  if (!state || typeof state !== 'object' || !data(state,'schema') || state.schema !== 1)
    return reject('unsupported_version','state.schema','reload_matching_world')
  const result = packet.result
  if (!record(result,['ok','next','events','reason','receipt'])) return reject('invalid_packet','packet.result')
  if (!result.next || typeof result.next !== 'object' || !data(result.next,'schema') || result.next.schema !== 1)
    return reject('unsupported_version','packet.result.next.schema','reload_matching_world')

  let before = state
  if (withCheckpoint && !matches(context.checkpoint,state)) {
    if (!advance(state,context.checkpoint,authority)) return reject('checkpoint_conflict','context.checkpoint')
    before = context.checkpoint
  }
  const expected = applyCommand(before,input,authority)
  if (before !== state && !settlesCheckpoint(expected,before))
    return reject('checkpoint_conflict','context.checkpoint')
  if (!matches(result,expected)) return reject('result_conflict','packet.result')
  return {...expected,ui:'clear'}
}
