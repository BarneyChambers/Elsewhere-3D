import {limitsSetResidency} from './limits.js'

// The read adapter has already detached and validated the six request
// fields, the accepted collision bundle and the visit gauges. Share only
// those projections. No host save, render resource or journal is cached.
function share(value, previous) {
  if (value === null || typeof value !== 'object') return value
  const keys = Object.keys(value)
  let same = previous != null && keys.length === Object.keys(previous).length
  for (const key of keys) {
    value[key] = share(value[key], previous?.[key])
    if (!Object.is(value[key], previous?.[key])) same = false
  }
  return same ? previous : Object.freeze(value)
}

function read(state, input, context, previous) {
  const result = limitsSetResidency(state, input, context)
  if (!result.ok) return result
  const record = result.record
  const prior = previous?.planKey === record.planKey &&
    previous.input.sector[0] === record.input.sector[0] &&
    previous.input.sector[1] === record.input.sector[1] ? previous : null
  result.record = share(record, prior)
  return result
}

// A preview never publishes effects. In particular the renderer continues
// to own any fresh handles in a refusal's discard list.
export function allocationSetResidency(state, input, context) {
  return read(state, input, context, null)
}

// At most one live reader and one immutable projection per viewport.
// Count the retained record's UTF-8 JSON bytes separately from resident GPU
// bytes. A stale reader cannot release or replace a later acquisition.
allocationSetResidency.createScope = function createScope() {
  let owner = null
  let retained = null
  let bytes = 0

  function ledger() {
    return {handles: Number(owner !== null), records: Number(retained !== null), bytes}
  }

  function acquire() {
    if (owner) return null
    function project(state, input, context) {
      if (owner !== release) return null
      const result = read(state, input, context, retained)
      if (result.ok && result.record !== retained) {
        bytes = new TextEncoder().encode(JSON.stringify(result.record)).byteLength
        retained = result.record
      }
      return result
    }
    function release() {
      if (owner !== release) return false
      owner = null
      retained = null
      bytes = 0
      return true
    }
    owner = release
    return Object.freeze({read: project, release})
  }

  return Object.freeze({acquire, ledger})
}
