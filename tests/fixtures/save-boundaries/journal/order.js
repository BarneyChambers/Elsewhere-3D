import { evaluateRestoreLedger } from './evaluate.js'

// The SAVE contract has a closed checkpoint shape. Publish the journal and
// its detached integrity copy with the marker, outside the native slots.
const dataField = (value, key) => {
  const descriptor = Object.getOwnPropertyDescriptor(value, key)
  return descriptor?.enumerable && Object.hasOwn(descriptor, 'value')
}

function record(value, keys) {
  return value !== null && typeof value === 'object' &&
    Object.getPrototypeOf(value) === Object.getPrototypeOf({}) &&
    Reflect.ownKeys(value).length === keys.length && keys.every(key => dataField(value, key))
}

function list(value) {
  if (!Array.isArray(value) || Object.getPrototypeOf(value) !== Object.getPrototypeOf([]) ||
      Reflect.ownKeys(value).length !== value.length + 1) return false
  for (let i = 0; i < value.length; i++) if (!dataField(value, i)) return false
  return true
}

function candidate(value) {
  return record(value, ['id', 'priority', 'input']) &&
    typeof value.id === 'string' && value.id.length > 0 && Number.isSafeInteger(value.priority)
}

// Unique IDs make raw UTF-16 comparison a total order without a draw.
function compare(a, b) {
  if (a.priority !== b.priority) return a.priority > b.priority ? -1 : 1
  return a.id === b.id ? 0 : a.id < b.id ? -1 : 1
}

function portable(value, depth = 0) {
  if (value === null || typeof value === 'string' || typeof value === 'boolean' ||
      Number.isFinite(value)) return true
  if (depth > 64 || typeof value !== 'object') return false
  if (Array.isArray(value)) return list(value) && value.every(item => portable(item, depth + 1))
  const keys = Object.keys(value)
  return record(value, keys) && keys.every(key => portable(value[key], depth + 1))
}

function same(a, b) {
  if (a === b) return true
  if (a === null || b === null || typeof a !== 'object' || typeof b !== 'object' ||
      Array.isArray(a) !== Array.isArray(b)) return false
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length &&
    keys.every(key => Object.hasOwn(b, key) && same(a[key], b[key]))
}

function freeze(value) {
  if (value && typeof value === 'object') {
    for (const member of Object.values(value)) freeze(member)
    Object.freeze(value)
  }
  return value
}

const snapshot = value => freeze(JSON.parse(JSON.stringify(value)))
const sequence = value => Number.isSafeInteger(value) && value >= 0 ||
  typeof value === 'string' && /^[1-9][0-9]{15,19}$/.test(value) &&
  BigInt(value) > 9007199254740991n && BigInt(value) <= 18446744073709551615n

function unique(rows) {
  const ids = rows.map(row => row.id).sort()
  return ids.every((id, index) => index === 0 || id !== ids[index - 1])
}

function journal(value) {
  if (!list(value)) return false
  let last = -1n
  for (const entry of value) {
    if (!record(entry, ['version', 'at', 'selected', 'rows']) || entry.version !== 1 ||
        !sequence(entry.at) || BigInt(entry.at) < last || !list(entry.rows) ||
        !entry.rows.every(candidate) || !unique(entry.rows) || !portable(entry.rows)) return false
    const winner = entry.rows.find(row => row.id === entry.selected)
    if (!winner || !sequence(winner.input?.seq) || BigInt(winner.input.seq) <= BigInt(entry.at) ||
        !entry.rows.every((row, i) => !i || compare(entry.rows[i - 1], row) < 0)) return false
    last = BigInt(winner.input.seq)
  }
  return true
}

// Eligibility cannot establish the original contents of a losing row. Keep
// an exact second copy, including rejected payloads and order metadata.
// Validate both trees before comparing them. Never regenerate missing proof
// from the journal being checked. An unsealed journal needs its pinned reader.
function verifiedJournal(state) {
  if (!record(state, ['active', 'slots', 'migrations', 'decisions', 'decisionProof'])) return false
  const proof = state.decisionProof
  return record(proof, ['version', 'entries']) && proof.version === 1 &&
    journal(state.decisions) && state.decisions.length > 0 && journal(proof.entries) &&
    same(state.decisions, proof.entries)
}

// Both fresh decisions and historical checks use the first eligible row.
// An inspection also wins if it precedes a write in the declared order.
function select(checkpoint, rows, context) {
  let refusal
  for (const row of rows) {
    const result = evaluateRestoreLedger(checkpoint, row.input, context)
    if (result.ok) return {result, selected: row.id}
    if (!refusal) refusal = result
  }
  return {result: refusal, selected: null}
}

// Called only after the evaluator has accepted the active slot and context.
// Rebuild the checkpoint prefix at each decision, including changes made
// through the single-envelope API between journal entries. Version 1 records
// no historical free-space measurement. Use the minimum capacity proved by
// the published write, independent of the caller's current free space.
function publishedHistory(checkpoint, decisions, context) {
  const active = checkpoint.slots[checkpoint.active]
  const {base} = context
  const start = BigInt(base.seq)
  const end = BigInt(active.seq)
  let count = base.shared.count
  let visits = base.progress.visits
  let cursor = 0
  for (const entry of decisions) {
    const winner = entry.rows.find(row => row.id === entry.selected)
    const at = BigInt(entry.at)
    const through = BigInt(winner.input.seq)
    if (at < start || through > end) return false
    const offset = Number(at - start)
    const limit = Number(through - start)
    while (cursor < offset) {
      const change = active.changes[cursor++]
      if (change.kind === 'cargo.add') count += change.amount
      else visits += change.amount
    }
    const prefix = {
      ...active,
      seq: entry.at,
      changes: active.changes.slice(0, offset),
      receipts: active.receipts.slice(0, offset),
      shared: {...base.shared, count},
      progress: {...base.progress, visits}
    }
    const original = {active: 0, slots: [prefix, null], migrations: checkpoint.migrations}
    const ranking = select(original, entry.rows, {...context, available: limit - offset})
    if (ranking.selected !== entry.selected) return false
    const replay = ranking.result
    if (!replay.ok || replay.next === original || replay.receipt.seq !== winner.input.seq) return false
    const staged = replay.next.slots[replay.next.active]
    if (staged.changes.length !== limit || staged.receipts.length !== limit) return false
    for (let i = offset; i < limit; i++) {
      if (staged.receipts[i] !== active.receipts[i] || !same(staged.changes[i], active.changes[i])) return false
    }
    for (const prior of decisions) {
      if (prior === entry) break
      if (same(prior.rows, entry.rows)) return false
    }
  }
  return true
}

export function orderRestoreLedger(state, input, context) {
  const alternatives = Array.isArray(input)
  const refuse = (reason, field = 'input') => ({
    ok: false,
    next: state,
    events: [],
    reason,
    receipt: Object.freeze({field, recovery: 'preserve_original'}),
    ...(alternatives ? {selected: null} : {})
  })
  const inconsistent = () => refuse('invalid_checkpoint', 'state.decisions')
  let checkpoint = state
  let decisions = []
  let evidence = []
  if (state !== null && typeof state === 'object' &&
      (Object.hasOwn(state, 'decisions') || Object.hasOwn(state, 'decisionProof'))) {
    if (!verifiedJournal(state)) return inconsistent()
    decisions = state.decisions
    evidence = state.decisionProof.entries
    checkpoint = {active: state.active, slots: state.slots, migrations: state.migrations}
  }

  function finish(result, rows, selected) {
    if (result.ok && decisions.length && !publishedHistory(checkpoint, decisions, context)) {
      return inconsistent()
    }
    let next = state
    if (result.ok && result.next !== checkpoint) {
      next = result.next
      if (rows || checkpoint !== state) {
        const at = checkpoint.slots[checkpoint.active].seq
        const retained = decisions.slice()
        const entries = evidence.slice()
        if (rows) {
          retained.push({version: 1, at, selected, rows})
          entries.push({version: 1, at, selected, rows})
        }
        // Snapshot separately so neither tree shares mutable descendants.
        // Carry old proof forward from its own previously verified copy.
        next = Object.freeze({...next, decisions: snapshot(retained),
          decisionProof: snapshot({version: 1, entries})})
      }
    }
    return alternatives ? {...result, next, selected} : {...result, next}
  }

  if (!alternatives) return finish(evaluateRestoreLedger(checkpoint, input, context))
  if (!list(input) || !input.every(candidate)) return refuse('invalid_candidates')
  if (!input.length) return refuse('no_candidates')
  if (!unique(input)) return refuse('duplicate_candidate')
  if (!portable(input)) return refuse('invalid_candidates')
  const rows = input.slice().sort(compare)

  // A matched request has one recorded outcome. Never rank it afresh if
  // its historical winner fails validation or would require another write.
  for (const entry of decisions) {
    if (!same(entry.rows, rows)) continue
    const winner = rows.find(row => row.id === entry.selected)
    const result = evaluateRestoreLedger(checkpoint, winner.input, context)
    if (!result.ok) {
      if (['corrupt_snapshot', 'invalid_context', 'missing_required_role', 'invalid_checkpoint'].includes(result.reason)) {
        return finish(result, null, null)
      }
      return inconsistent()
    }
    if (result.next !== checkpoint) return inconsistent()
    return finish(result, rows, winner.id)
  }

  const {result, selected} = select(checkpoint, rows, context)
  return finish(result, rows, selected)
}
