import { limitsChooseRoutine } from './limits.js'

// Project the command without constructing an unpublished history, event or
// reservation list. Leave invalid phases intact for the contract to reject.
function inspect(state, input, context) {
  const reading = context && typeof context === 'object' && !Array.isArray(context) && context.phase === 'commit'
    ? { ...context, phase: 'inspect' } : context
  return limitsChooseRoutine(state, input, reading)
}

function sameList(left, right) {
  if (left.length !== right.length) return false
  for (let index = 0; index < left.length; index++) {
    if (left[index] !== right[index]) return false
  }
  return true
}

// The boundary supplies detached data. Freeze only those copies, never a
// caller's input, command payload, resident memory or historical receipt.
function immutableRecord(record, previous) {
  const related = previous && previous.planKey === record.planKey && previous.resident === record.resident
  for (const key of ['memory', 'route']) {
    record[key] = related && sameList(record[key], previous[key])
      ? previous[key] : Object.freeze(record[key])
  }
  const shift = record.shift
  record.shift = related && previous.shift.start === shift.start && previous.shift.end === shift.end
    ? previous.shift : Object.freeze(shift)
  if (related && Object.keys(record).every(key => record[key] === previous[key])) return previous
  return Object.freeze(record)
}

function project(state, input, context, previous) {
  const result = inspect(state, input, context)
  if (!result.ok) return result
  result.record = immutableRecord(result.record, previous)
  return result
}

// A standalone read retains nothing in the adapter. The host remains the
// only publisher of the original chooseRoutine transaction.
export function allocationChooseRoutine(state, input, context) {
  return project(state, input, context, null)
}

// Count the retained record's portable UTF-8 JSON representation. This is a
// byte ledger for the projection, independent of the engine's heap layout.
function recordBytes(record) {
  let total = 0
  for (const character of JSON.stringify(record)) {
    const code = character.codePointAt(0)
    total += code < 128 ? 1 : code < 2048 ? 2 : code < 65536 ? 3 : 4
  }
  return total
}

// An optional caller-owned scope holds at most one projection. Every read
// still resolves the current graph and budget. An older handle cannot read
// or release a later acquisition, even for the same resident and revision.
function createScope() {
  let active = null
  let retained = null
  let bytes = 0

  function ledger() {
    return { handles: active ? 1 : 0, records: retained ? 1 : 0, bytes }
  }

  function acquire() {
    if (active) return null

    function read(state, input, context) {
      if (active !== release) return null
      const result = project(state, input, context, retained)
      if (result.ok && result.record !== retained) {
        const size = recordBytes(result.record)
        retained = result.record
        bytes = size
      }
      return result
    }

    function release() {
      if (active !== release) return false
      retained = null
      bytes = 0
      active = null
      return true
    }

    active = release
    return Object.freeze({ read, release })
  }

  return Object.freeze({ acquire, ledger })
}

allocationChooseRoutine.createScope = createScope
