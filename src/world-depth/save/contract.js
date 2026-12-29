/**
 * Restore a ledger without replaying gameplay effects. The storage adapter
 * verifies the native backup before supplying context.base and its SHA-256
 * baseDigest. ID supplies the matching {schema, planKey, role, entity, siteId}.
 * Context also identifies the current generator, lead and writable change count.
 *
 * input.world is atlas's exact JSON key. schema is a u16 (currently 1). seq
 * is the inclusive last u64 sequence, represented by a safe integer or, above
 * that range, a canonical decimal string. baseDigest is 64 lower-case hex
 * digits. lead is an opaque ID. receipts is an ordered list of nonempty IDs,
 * one per change. changes is an ordered slice of the ledger. Each version-1
 * change binds seq, receipt ID, target, lead, kind, subject and integer amount.
 * cargo.add adds item units to shared cargo. lead.visit records visits with
 * the companion in character progress. Counts are unsigned 32-bit integers.
 *
 * The marker selects slot 0 or 1. An unused inactive slot may be null. A
 * base-only inspection has a null last receipt ID. No other field is nullable.
 * Presentation is transient, never put in either slot. Store the inactive
 * proposal first, reopen it, then publish the marker. Keep the old slot and
 * explicit migration log intact. This operation never migrates in place.
 */
const id = value => typeof value === 'string' && value.length > 0
const hex = value => typeof value === 'string' && /^[0-9a-f]{64}$/.test(value)
const u32 = value => Number.isInteger(value) && value >= 0 && value <= 4294967295
const u16 = value => u32(value) && value <= 65535
const sequence = value => Number.isSafeInteger(value) && value >= 0 ||
  typeof value === 'string' && /^[1-9][0-9]{15,19}$/.test(value) &&
  BigInt(value) > 9007199254740991n && BigInt(value) <= 18446744073709551615n
const field = (value, key) => {
  const descriptor = Object.getOwnPropertyDescriptor(value,key)
  return descriptor?.enumerable && Object.hasOwn(descriptor,'value')
}
const shape = (value, keys) => value !== null && typeof value === 'object' &&
  Object.getPrototypeOf(value) === Object.prototype &&
  Reflect.ownKeys(value).length === keys.length && keys.every(k => field(value,k))

function list(value) {
  // Only native lists from this realm may supply iteration and copy methods.
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Array.prototype ||
      Reflect.ownKeys(value).length !== value.length + 1) return false
  for (let i = 0; i < value.length; i++) if (!field(value,i)) return false
  return true
}

function freeze(value) {
  if (value && typeof value === 'object') {
    for (const member of Object.values(value)) freeze(member)
    Object.freeze(value)
  }
  return value
}

const snapshot = value => freeze(JSON.parse(JSON.stringify(value)))
const changeKeys = ['schema','seq','id','target','lead','kind','subject','amount']
const sameChange = (a,b) => changeKeys.every(k => a[k] === b[k])
const envelope = ['world','schema','seq','baseDigest','receipts','changes','lead']
const sharedKeys = ['role','entity','siteId','cargo','count']
const personalKeys = ['lead','companion','visits']
const migrationKeys = Object.keys({copy:0,from:0,to:0,sourceDigest:0,targetDigest:0})
const recovery = {recovery:'open_pinned_version',alternative:'migrate_explicit_copy'}

function compatible(world,generator) {
  if (!id(world) || !id(generator)) return false
  let parsed
  try { parsed = JSON.parse(world) } catch { return false }
  const seed = parsed?.[1]
  return id(seed) && seed.length <= 80 && seed.trim() === seed && !/[\r\n]/.test(seed) &&
    world === JSON.stringify([generator,seed,'world',1])
}

function validBase(base) {
  if (!shape(base,['schema','world','seq','shared','progress']) || base.schema !== 1 ||
      !sequence(base.seq) || !shape(base.shared,sharedKeys) || !shape(base.progress,personalKeys)) return false
  const {shared,progress} = base
  return [shared.role,shared.entity,shared.siteId,shared.cargo,progress.lead,progress.companion].every(id) &&
    u32(shared.count) && u32(progress.visits)
}

function invalidChange(change,base) {
  if (!shape(change,changeKeys)) return 'change'
  if (change.schema !== 1) return 'schema'
  if (!sequence(change.seq)) return 'seq'
  if (!id(change.id)) return 'id'
  if (change.target !== base.shared.entity) return 'target'
  if (change.lead !== base.progress.lead) return 'lead'
  if (!['cargo.add','lead.visit'].includes(change.kind)) return 'kind'
  const expected = change.kind === 'cargo.add' ? base.shared.cargo : base.progress.companion
  if (change.subject !== expected) return 'subject'
  if (!u32(change.amount) || change.amount === 0) return 'amount'
  return null
}

// Reconstruct both owned projections using the checked base. Never trust
// counts, receipt membership or the active sequence on their own.
function validSlot(slot,base,digest) {
  if (!shape(slot,[...envelope,'shared','progress']) ||
      slot.schema !== base.schema || slot.world !== base.world || slot.baseDigest !== digest ||
      slot.lead !== base.progress.lead || !sequence(slot.seq) ||
      !shape(slot.shared,sharedKeys) || !shape(slot.progress,personalKeys) ||
      !list(slot.changes) || !list(slot.receipts) || slot.receipts.length !== slot.changes.length) return false
  let seq = BigInt(base.seq), count = base.shared.count, visits = base.progress.visits
  const observed = new Set()
  for (const [index,change] of slot.changes.entries()) {
    if (invalidChange(change,base) || BigInt(change.seq) !== ++seq ||
        observed.has(change.id) || change.id !== slot.receipts[index]) return false
    observed.add(change.id)
    if (change.kind === 'cargo.add') count += change.amount
    else visits += change.amount
    if (!u32(count) || !u32(visits)) return false
  }
  const shared = {...base.shared,count}
  const progress = {...base.progress,visits}
  return seq === BigInt(slot.seq) && sharedKeys.every(k => shared[k] === slot.shared[k]) &&
    personalKeys.every(k => progress[k] === slot.progress[k])
}

function audit(log,world,baseDigest) {
  if (!list(log)) return false
  const copies = new Set()
  const seed = JSON.parse(world)[1]
  let destination = world, digest = baseDigest
  for (let i = log.length - 1; i >= 0; i--) {
    const row = log[i]
    if (!shape(row,migrationKeys) ||
        !id(row.copy) || copies.has(row.copy) || !id(row.from) || row.to !== destination ||
        row.from === row.to || !hex(row.sourceDigest) || row.targetDigest !== digest) return false
    let source
    try { source = JSON.parse(row.from) } catch { return false }
    if (!id(source?.[0]) || row.from !== JSON.stringify([source[0],seed,'world',1])) return false
    copies.add(row.copy)
    destination = row.from
    digest = row.sourceDigest
  }
  return true
}

export function restoreLedger(state, input, context) {
  const refuse = (reason,at,options = {}) => ({ok:false,next:state,events:[],reason,
    receipt:snapshot({field:at,recovery:'preserve_original',...options})})
  if (!shape(input,envelope)) return refuse('invalid_input','input')
  if (!u16(input.schema)) return refuse('invalid_schema','input.schema')
  if (input.schema !== 1) return refuse('unknown_schema','input.schema',recovery)
  if (!sequence(input.seq)) return refuse('invalid_sequence','input.seq')
  if (!hex(input.baseDigest)) return refuse('invalid_digest','input.baseDigest')
  if (!list(input.receipts) || !input.receipts.every(id)) return refuse('invalid_receipts','input.receipts')
  if (!list(input.changes) || input.changes.length !== input.receipts.length)
    return refuse('receipt_count','input.changes')
  if (!shape(context,['generator','lead','binding','base','baseDigest','available']) ||
      !u32(context.available) || !validBase(context.base)) return refuse('invalid_context','context')
  const {base,baseDigest,binding} = context
  if (!compatible(base.world,context.generator) || input.world !== base.world)
    return refuse('foreign_world','input.world',recovery)
  if (input.lead !== base.progress.lead || context.lead !== input.lead) return refuse('wrong_lead','input.lead')
  if (input.baseDigest !== baseDigest) return refuse('base_mismatch','input.baseDigest',recovery)
  if (!shape(binding,['schema','planKey','role','entity','siteId']) || binding.schema !== 1 ||
      binding.planKey !== base.world || binding.role !== base.shared.role ||
      binding.entity !== base.shared.entity || binding.siteId !== base.shared.siteId)
    return refuse('missing_required_role','context.binding')
  if (!shape(state,['active','slots','migrations'])) return refuse('invalid_checkpoint','state')
  if (![0,1].includes(state.active)) return refuse('invalid_checkpoint','state.active')
  if (!list(state.slots) || state.slots.length !== 2) return refuse('invalid_checkpoint','state.slots')
  if (!audit(state.migrations,base.world,baseDigest)) return refuse('invalid_checkpoint','state.migrations')
  const active = state.slots[state.active]
  const other = 1 - state.active
  const previous = state.slots[other]
  if (!validSlot(active,base,baseDigest)) {
    const alternate = validSlot(previous,base,baseDigest)
    return refuse('corrupt_snapshot','state.slots.' + state.active,
      alternate ? {recovery:'inspect_retained_copy',slot:other} : recovery)
  }
  // Both forms of gap refer to the published checkpoint, even when some
  // changes in this request have already been calculated privately.
  const gap = at => refuse('sequence_gap',at,{
    ...recovery,resume:'resume_from_checkpoint',accepted:active.seq
  })
  const changes = active.changes.slice()
  const receipts = active.receipts.slice()
  const ids = new Set(receipts)
  let seq = BigInt(active.seq)
  let count = active.shared.count, visits = active.progress.visits
  let last = null
  for (const [index,change] of input.changes.entries()) {
    const prefix = 'input.changes.' + index
    const invalid = invalidChange(change,base)
    if (invalid === 'schema') return refuse('unknown_schema',prefix + '.schema',recovery)
    if (invalid) return refuse('invalid_change',invalid === 'change' ? prefix : prefix + '.' + invalid)
    if (input.receipts[index] !== change.id) return refuse('receipt_mismatch','input.receipts.' + index)
    const next = BigInt(change.seq)
    if ((last !== null && next !== last + 1n) || next > seq + 1n)
      return gap(prefix + '.seq')
    last = next
    if (next <= seq) {
      const position = next - BigInt(base.seq) - 1n
      if (position < 0n || !sameChange(changes[Number(position)],change))
        return refuse('id_conflict',prefix + '.id')
      continue
    }
    if (ids.has(change.id)) return refuse('id_conflict',prefix + '.id')
    if (change.kind === 'cargo.add') count += change.amount
    else visits += change.amount
    if (!u32(count) || !u32(visits)) return refuse('count_overflow',prefix + '.amount')
    ids.add(change.id)
    receipts.push(change.id)
    changes.push(change)
    seq = next
  }
  const requested = BigInt(input.seq)
  if (requested !== (last ?? BigInt(active.seq))) return gap('input.seq')
  const length = Number(requested - BigInt(base.seq))
  const receipt = snapshot({world:base.world,schema:1,seq:input.seq,baseDigest,lead:input.lead,
    last:length ? receipts[length-1] : null,count:length})
  if (changes.length === active.changes.length) return {ok:true,next:state,events:[],reason:null,receipt}

  const staged = snapshot({...active,seq:input.seq,changes,receipts,shared:{...active.shared,count},
    progress:{...active.progress,visits}})
  if (!validSlot(staged,base,baseDigest)) return refuse('invalid_stage','input.changes')
  // Ignore an interrupted inactive write when inspecting the published slot.
  // Before replacing it, prove it is a prefix or the exact retry of this stage.
  if (previous !== null && (!validSlot(previous,base,baseDigest) ||
      previous.changes.length > changes.length ||
      previous.changes.some((change,i) => !sameChange(change,changes[i]))))
    return refuse('slot_conflict','state.slots.' + other,{recovery:'inspect_retained_copy'})
  if (changes.length - active.changes.length > context.available)
    return refuse('storage_full','context.available',{recovery:'retry_original'})
  const slots = state.slots.slice()
  slots[other] = staged
  const next = snapshot({slots,active:other,migrations:state.migrations})
  return {ok:true,next,events:[],reason:null,receipt}
}
