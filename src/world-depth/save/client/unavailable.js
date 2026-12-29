import {bindRestoreLedger} from './bind.js'

// Replace transient presentation on every attempt. The old view cannot
// authorise a restore or carry a preview into another profile.
function recovery(state,frame,anchor,{reason,receipt}) {
  if (receipt.recovery === 'open_pinned_version') {
    const pin = publishedRead(state,frame,anchor)
    const input = data(frame,'input')
    if (pin && sameSource(input,pin.checkpoint)) {
      const {checkpoint} = pin
      if (reason === 'unknown_schema') {
        const canCompare = data(frame,'mode') === 'local' && data(input,'schema') === 3 &&
          versionedRecords(input)
        return {
          action:'check_published_checkpoint',alternative:'retry_published_copy',checkpoint,
          ...canCompare && {migration:'migrate_explicit_copy'},
          message:canCompare ?
            'Keep the original. Check the published checkpoint or create a separate copy using a matching version 1 export.' :
            'This format cannot be opened. Check the last published checkpoint or retry it in a separate profile. Keep the unsupported file.'
        }
      }
      if (reason === 'sequence_gap') return {
        action:receipt.resume,alternative:'open_pinned_version',checkpoint,
        message:'Reopen checkpoint ' + checkpoint.seq + ' and include the missing changes in order.'
      }
    }
    if (pin && reason === 'foreign_world' && data(input,'schema') === 1 &&
        linked(state,input,anchor.lead,anchor,pin.checkpoint.world)) return {
      action:'migrate_explicit_copy',
      message:'Keep the original. Continue in its verified copy on this map.'
    }
    return {action:'choose_other_backup',message:'Keep this file. Choose a verified backup for this world and survivor.'}
  }
  if (receipt.recovery === 'inspect_retained_copy') {
    return {
      action:receipt.recovery,
      message:'Keep both copies. Inspect the retained checkpoint before choosing which copy to open.'
    }
  }
  switch (reason) {
    case 'storage_full':
      return {action:'retry_original',message:'Free storage space, then retry the same restore.'}
    case 'result_mismatch':
      return {action:'request_host_checkpoint',message:'Request the matching checkpoint and save file from the host.'}
    case 'wrong_lead':
      return {action:'select_matching_profile',message:'Select the survivor who owns this save.'}
    case 'missing_required_role':
      return {action:'resolve_saved_role',message:'Resolve the saved companion in the original world before retrying.'}
    case 'missing_base':
    case 'invalid_context':
      return {action:'reopen_original',message:'Reopen the original backup and verify its world and survivor.'}
    case 'invalid_checkpoint':
    case 'slot_conflict':
      return {action:'inspect_retained_copy',message:'Keep the original and inspect an earlier verified checkpoint.'}
    case 'id_conflict':
    case 'receipt_mismatch':
    case 'receipt_count':
    case 'invalid_receipts':
      return {action:'request_complete_export',message:'Choose a complete export with its original ordered receipts.'}
    default:
      return {action:'choose_other_backup',message:'Keep this file and choose another complete backup.'}
  }
}

function data(row,key) {
  if (!row || typeof row !== 'object') return undefined
  const field = Object.getOwnPropertyDescriptor(row,key)
  return field?.enumerable && Object.hasOwn(field,'value') ? field.value : undefined
}

function closed(row,keys) {
  return row && typeof row === 'object' && !Array.isArray(row) &&
    Reflect.ownKeys(row).length === keys.length && keys.every(key => data(row,key) !== undefined)
}

function decline(state,field) {
  return {ok:false,next:state,events:[],reason:'invalid_recovery',
    receipt:Object.freeze({field,recovery:'preserve_original'}),published:null,staged:false}
}

function inspect(state,request,anchor) {
  if (!closed(request,['mode','original','inspection'])) return decline(state,'frame')
  const refused = bindRestoreLedger(state,request.original,anchor)
  if (refused.ok || refused.reason !== 'unknown_schema') return decline(state,'frame.original')
  const frame = request.inspection
  if (data(frame,'mode') !== 'local') return decline(state,'frame.inspection')
  const result = bindRestoreLedger(state,frame,anchor)
  if (!result.ok) return result
  if (result.staged || result.next !== state || frame.input.changes.length ||
      result.receipt.seq !== state.slots[state.active].seq) return decline(state,'frame.inspection')
  if (!sameSource(request.original.input,frame.input)) return decline(state,'frame.original')
  return result
}

function nativeSlot(value) {
  return typeof value === 'string' && /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i.test(value)
}

function sameRun(source,anchor) {
  if (typeof source !== 'string' || source === anchor.lead) return false
  try {
    const from = JSON.parse(source)
    const to = JSON.parse(anchor.lead)
    return Array.isArray(from) && (from.length === 3 || from.length === 4 && nativeSlot(from[3])) &&
      Array.isArray(to) && to.length === 4 && nativeSlot(to[3]) &&
      JSON.stringify(from) === source && JSON.stringify(to) === anchor.lead &&
      from[0] === anchor.seed && from[0] === to[0] && from[1] === to[1] && from[2] === to[2]
  } catch { return false }
}

// A native generator migration has already been reopened by the storage
// owner. Its existing migration journal is distinct from envelope copies.
function migrate(state,request,anchor) {
  if (Object.hasOwn(request,'sourceText')) return envelopeCopy(state,request,anchor)
  if (!closed(request,['mode','original','copy','frame'])) return decline(state,'frame')
  const source = request.original
  if (!closed(source,['world','lead','baseDigest'])) return decline(state,'frame.original')
  if (data(request.frame,'mode') !== 'local') return decline(state,'frame.frame')
  const checked = bindRestoreLedger(state,request.frame,anchor)
  if (!checked.ok) return checked
  if (!linked(checked.next,source,request.copy,anchor,checked.receipt.world)) return decline(state,'frame.copy')
  return checked
}

const envelopeFields = ['world','schema','seq','baseDigest','receipts','changes','lead']
const changeFields = ['schema','seq','id','target','lead','kind','subject','amount']
const scalar = value => typeof value === 'string' ||
  Number.isSafeInteger(value) && !Object.is(value,-0)

function dense(value) {
  if (!Array.isArray(value) || Reflect.ownKeys(value).length !== value.length + 1) return false
  for (let i = 0; i < value.length; i++) if (data(value,i) === undefined) return false
  return true
}

// The only salvageable payload here is a nonempty closed list of already
// versioned changes. Unknown members, nested extensions and missing receipts
// must stay with their original reader. Do not invoke accessors or toJSON.
function versionedRecords(input) {
  if (!closed(input,envelopeFields) || !scalar(input.seq) || typeof input.world !== 'string' ||
      typeof input.lead !== 'string' || typeof input.baseDigest !== 'string' ||
      !dense(input.changes) || !dense(input.receipts) || !input.changes.length ||
      input.changes.length !== input.receipts.length) return false
  for (let i = 0; i < input.changes.length; i++) {
    const change = input.changes[i]
    if (!closed(change,changeFields) || change.schema !== 1 ||
        !changeFields.every(key => scalar(change[key])) ||
        typeof input.receipts[i] !== 'string' || change.id !== input.receipts[i]) return false
  }
  return true
}

function equalPayload(source,other) {
  if (!versionedRecords(other) || !sameSource(source,other) || source.seq !== other.seq ||
      source.changes.length !== other.changes.length) return false
  for (let i = 0; i < source.changes.length; i++) {
    if (source.receipts[i] !== other.receipts[i] ||
        !changeFields.every(key => source.changes[i][key] === other.changes[i][key])) return false
  }
  return true
}

// An explicit, reversible envelope conversion, never an implicit schema
// downgrade. Keep the exact source text outside the gameplay ledger. A
// separately supplied supported export must corroborate every operation,
// including its order, identity, units and receipt. Bind both projections
// against the same native anchor before returning a detached proposal.
function envelopeCopy(state,request,anchor) {
  if (!closed(request,['mode','original','copy','sourceText','reference'])) return decline(state,'frame')
  const {original,copy,sourceText,reference} = request
  const refused = bindRestoreLedger(state,original,anchor)
  if (refused.reason !== 'unknown_schema' || refused.receipt.field !== 'input.schema' ||
      data(original,'mode') !== 'local') return decline(state,'frame.original')
  const input = original.input
  if (!nativeSlot(copy) || copy === anchor.lead || copy === input.lead) return decline(state,'frame.copy')
  if (typeof sourceText !== 'string' || input.schema !== 3 || !versionedRecords(input))
    return decline(state,'frame.sourceText')
  let source
  try { source = JSON.parse(sourceText) } catch { return decline(state,'frame.sourceText') }
  if (JSON.stringify(source) !== sourceText || data(source,'schema') !== 3 ||
      !equalPayload(input,source)) return decline(state,'frame.sourceText')
  const pin = publishedRead(state,original,anchor)
  if (!pin || !sameSource(source,pin.checkpoint)) return decline(state,'frame.sourceText')
  if (data(reference,'schema') !== 1 || !equalPayload(source,reference))
    return decline(state,'frame.reference')
  const {context} = original
  const supported = bindRestoreLedger(state,{mode:'local',input:reference,context},anchor)
  if (!supported.ok) return supported
  // Rebuild from the preserved source, without importing any presentation,
  // host response, checkpoint marker or schema-specific extension.
  const changes = source.changes.map(change => ({
    schema:change.schema,seq:change.seq,id:change.id,target:change.target,
    lead:change.lead,kind:change.kind,subject:change.subject,amount:change.amount
  }))
  const converted = {
    schema:supported.receipt.schema,world:source.world,seq:source.seq,
    lead:source.lead,baseDigest:source.baseDigest,receipts:source.receipts.slice(),changes
  }
  const checked = bindRestoreLedger(state,{mode:'local',input:converted,context},anchor)
  if (!checked.ok) return checked
  if (checked.staged !== supported.staged || checked.receipt.last !== supported.receipt.last ||
      checked.receipt.count !== supported.receipt.count || checked.receipt.seq !== supported.receipt.seq)
    return decline(state,'frame.reference')
  // The log belongs to the separate export. The ledger's migration array
  // records generator transitions and cannot represent a same-world copy.
  // Discarding this proposal and reopening sourceText reverses the conversion.
  const migration = Object.freeze({copy,from:source.schema,to:converted.schema,
    sourceText,receipt:checked.receipt})
  return {...checked,migration}
}

function linked(state,source,copy,anchor,world) {
  const link = state.migrations.at(-1)
  return link && link.copy === copy && copy === anchor.lead &&
    link.from === source.world && link.sourceDigest === source.baseDigest &&
    link.to === world && link.targetDigest === anchor.baseDigest && sameRun(source.lead,anchor)
}

function sameSource(input,checkpoint) {
  return data(input,'world') === checkpoint.world && data(input,'lead') === checkpoint.lead &&
    data(input,'baseDigest') === checkpoint.baseDigest
}

function publishedRead(state,frame,anchor) {
  const active = data(state,'active')
  if (active !== 0 && active !== 1) return
  const slot = data(data(state,'slots'),active)
  const input = Object.freeze({
    world:data(slot,'world'),schema:data(slot,'schema'),seq:data(slot,'seq'),
    lead:data(slot,'lead'),baseDigest:data(slot,'baseDigest'),
    receipts:Object.freeze([]),changes:Object.freeze([])
  })
  const readFrame = Object.freeze({mode:'local',input,context:data(frame,'context')})
  const result = bindRestoreLedger(state,readFrame,anchor)
  if (!result.ok || result.staged || result.next !== state) return
  const checkpoint = Object.freeze({
    active,...result.receipt,entity:slot.shared.entity,cargo:slot.shared.count,visits:slot.progress.visits
  })
  return {checkpoint,readFrame,result}
}

function retry(state,request,anchor) {
  const resume = request.mode === 'resume_from_checkpoint'
  const fields = ['mode','original','checkpoint']
  if (resume) fields.push('frame')
  if (!closed(request,fields)) return decline(state,'frame.reader')
  const refused = bindRestoreLedger(state,request.original,anchor)
  const reason = request.mode === 'retry_published_copy' ? 'unknown_schema' : 'sequence_gap'
  if (refused.reason !== reason) return decline(state,'frame.original')
  const pin = publishedRead(state,request.original,anchor)
  if (!pin || !sameSource(request.original.input,pin.checkpoint)) return decline(state,'frame.original')
  const keys = Object.keys(pin.checkpoint)
  if (!closed(request.checkpoint,keys) || keys.some(k => request.checkpoint[k] !== pin.checkpoint[k]))
    return decline(state,'frame.checkpoint')
  if (resume) {
    if (data(request.frame,'mode') !== request.original.mode) return decline(state,'frame.frame')
    const result = bindRestoreLedger(state,request.frame,anchor)
    return result.ok && !result.staged ? decline(state,'frame.frame') : result
  }
  return {...pin.result,readFrame:pin.readFrame}
}

export function unavailableRestoreLedger(state, frame, anchor) {
  const mode = data(frame,'mode')
  const retained = mode === 'check_published_checkpoint'
  const result = retained ? inspect(state,frame,anchor) :
    ['retry_published_copy','open_pinned_version','resume_from_checkpoint'].includes(mode) ?
      retry(state,frame,anchor) :
    mode === 'migrate_explicit_copy' ? migrate(state,frame,anchor) : bindRestoreLedger(state,frame,anchor)
  const cleared = {preview:null,locked:false}
  if (!result.ok) {
    const view = Object.freeze({
      ...cleared,status:'refused',alternative:null,...recovery(state,frame,anchor,result)
    })
    return {...result,view}
  }
  if (result.migration) {
    // The ledger receipt can survive a reload or a later change. It says
    // nothing about whether storage has created the requested copy. Keep
    // verification pending even when the caller repeats its original ID.
    const view = Object.freeze({
      ...cleared,status:result.staged ? 'copy_staged' : 'copy_pending',
      action:result.staged ? 'verify_staged_copy' : 'verify_published_file',alternative:null,
      message:result.staged ? 'Verify the separate copy and its recovery log before publishing. Keep the original file.' :
        'These changes are already present. Keep the original. Check whether the requested copy exists and verify it before opening.'
    })
    return {...result,view}
  }
  if (result.readFrame) {
    const copying = mode === 'retry_published_copy'
    const view = Object.freeze({
      ...cleared,status:copying ? 'copy_pending' : 'checkpoint_checked',
      action:'verify_published_file',alternative:null,
      message:copying ? 'Verify the published file, then open a separate copy. The unsupported file stays untouched.' :
        'Verify the published file before resuming this checkpoint.'
    })
    return {...result,view}
  }
  const view = Object.freeze({
    ...cleared,
    status:retained ? 'checkpoint_checked' : result.staged ? 'staged' : 'verified',
    action:result.staged ? 'verify_staged_copy' : 'verify_published_file',
    alternative:null,
    message:retained ? 'Check the published file before opening it. The unsupported request is still unopened.' :
      result.staged ? 'Check the staged copy before publishing it.' :
      'Check the published save file before opening it.'
  })
  return {...result,view}
}
