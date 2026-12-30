import {evaluateSetResidency} from './evaluate.js'

// Candidates are optional scheduling metadata, separate from the six-field
// residency exchange. A larger u32 priority wins. Equal scores use the raw
// UTF-16 units of the opaque ID. No random draw or arrival index is needed.
// Eligibility selects a lead observer only. It cannot remove a live pin.
const fields = ['id', 'priority', 'eligible']
const idOrder = (a, b) => a < b ? -1 : a > b ? 1 : 0
const compare = (a, b) => b.priority - a.priority || idOrder(a.id, b.id)
const own = (value, key) => Object.hasOwn(value, key)

function data(value, key) {
  const entry = Object.getOwnPropertyDescriptor(value, key)
  return entry?.enumerable && own(entry, 'value') ? entry.value : undefined
}

function rankCandidates(candidates, fail) {
  if (!Array.isArray(candidates) || Reflect.ownKeys(candidates).length !== candidates.length + 1) {
    return fail('invalid_candidates', 'candidates')
  }
  const rows = []
  const seen = Object.create(null)
  for (let index = 0; index < candidates.length; index++) {
    const row = data(candidates, index)
    const path = 'candidates[' + index + ']'
    if (!row || typeof row !== 'object' || Array.isArray(row)) return fail('invalid_candidate', path)
    for (const key of Reflect.ownKeys(row)) {
      if (!fields.includes(key)) return fail('unknown_field', typeof key === 'string' ? path + '.' + key : path)
    }
    for (const key of fields) {
      if (!own(row, key)) return fail('missing_field', path + '.' + key)
    }
    const id = data(row, 'id')
    const priority = data(row, 'priority')
    const eligible = data(row, 'eligible')
    if (typeof id !== 'string' || !id.length) return fail('invalid_id', path + '.id')
    if (own(seen, id)) return fail('duplicate_candidate', path + '.id')
    if (!Number.isInteger(priority) || priority < 0 || priority > 4294967295) {
      return fail('invalid_priority', path + '.priority')
    }
    if (typeof eligible !== 'boolean') return fail('invalid_flag', path + '.eligible')
    seen[id] = true
    rows.push({id, priority, eligible})
  }
  rows.sort(compare)
  return {ok: true, rows}
}

// Keep the accepted schema in charge of malformed arrays, duplicate IDs,
// sparse values and extra keys. Only canonicalise ordinary dense ID lists.
function orderedList(list, ranks) {
  if (!Array.isArray(list) || Reflect.ownKeys(list).length !== list.length + 1) return list
  const ids = []
  const seen = Object.create(null)
  for (let i = 0; i < list.length; i++) {
    const id = data(list, i)
    if (typeof id !== 'string' || !id.length || own(seen, id)) return list
    seen[id] = true
    ids.push(id)
  }
  return ids.sort((a, b) => (ranks[a] ?? Infinity) - (ranks[b] ?? Infinity) || idOrder(a, b))
}

function orderedRecord(record, names, ranks) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return record
  const entries = Object.getOwnPropertyDescriptors(record)
  for (const name of names) {
    if (!own(entries, name)) continue
    const entry = entries[name]
    if (entry.enumerable && own(entry, 'value')) entry.value = orderedList(entry.value, ranks)
  }
  return Object.create(Object.getPrototypeOf(record), entries)
}

function decisionFor(rows, input, context) {
  const live = Object.create(null)
  for (const list of [input.consumers, context.interactions ?? [], context.approaches ?? []]) {
    for (const id of list) live[id] = true
  }
  const eligible = rows.filter(row => row.eligible && own(live, row.id))
  if (!eligible.length) return null
  const lead = eligible[0]
  const reason = eligible.length > 1 && eligible[1].priority === lead.priority ? 'utf16_id' : 'priority'
  return {id: lead.id, priority: lead.priority, reason, ordered: eligible.map(row => row.id)}
}

// Only the residency owner can establish whether a ready handle is fresh.
// If a valid fresh proposal is rejected here, the sender still owns it.
function rejectOrder(state, context, proposal, refusal) {
  if (context.phase === 'ready' && proposal.next !== state) {
    refusal.receipt.discard = [proposal.next.stream.active.handle]
  }
  return refusal
}

// Loss, presentation, pin changes and final release report lifecycle facts.
// A pending reply completes an existing reservation. Recovery may also replace
// a lost view synchronously. None requires a new lead observer.
function needsLead(state, input, context) {
  if (context.phase !== 'request' && context.phase !== 'ready') return false
  const stream = state.stream
  if (stream?.active && !stream.active.view) return false
  return !(context.phase === 'ready' && stream?.status === 'pending' && stream.epoch === input.epoch)
}

// The optional fourth argument is a complete decision table for this call.
// Discard an invalid table as a whole when processing mandatory lifecycle
// facts. No partial ranking can alter the pins. The journal distinguishes
// that fallback from a valid empty table and from an omitted argument.
export function orderSetResidency(state, input, context, candidates) {
  const fail = (reason, field) => ({ok: false, next: state, events: [], reason, receipt: {field}})
  if (candidates === undefined) {
    const result = evaluateSetResidency(state, input, context)
    if (!result.ok || context.phase === 'inspect' || result.next !== state) return result
    const entry = state.stream.journal.find(row => row.receipt.id === context.id)
    return entry && own(entry, 'order') ? fail('command_conflict', 'context.id') : result
  }
  const ranked = rankCandidates(candidates, fail)
  const rows = ranked.ok ? ranked.rows : []
  const ranks = Object.create(null)
  let rank = 0
  for (const row of rows) {
    if (row.eligible) ranks[row.id] = rank++
  }
  const request = orderedRecord(input, ['consumers'], ranks)
  const control = orderedRecord(context, ['interactions', 'approaches'], ranks)
  const result = evaluateSetResidency(state, request, control)
  // Always forward the owner's refusal, including its incoming-handle list.
  if (!result.ok) return result
  const signature = ranked.ok ? JSON.stringify(rows.map(row => [row.id, row.priority, row.eligible])) : 'null'
  const inspect = control.phase === 'inspect'
  const replay = !inspect && result.next === state
  if (replay) {
    const entry = state.stream.journal.find(row => row.receipt.id === control.id)
    if (!entry || entry.order !== signature) return fail('command_conflict', 'context.id')
  }
  const decision = decisionFor(rows, request, control)
  // Consult the original committed signature on replay. A later generation
  // may have restored the view or completed the original reservation.
  if (!replay && !decision && needsLead(state, request, control)) {
    const refusal = ranked.ok ? fail('no_eligible_candidate', 'candidates') : ranked
    return rejectOrder(state, control, result, refusal)
  }
  if (inspect && !ranked.ok) return ranked
  if (result.next !== state) {
    const journal = result.next.stream.journal
    const last = journal.length - 1
    journal[last] = {...journal[last], order: signature}
  }
  return {...result, decision}
}
