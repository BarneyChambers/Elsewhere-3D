import {unavailableSetResidency} from './unavailable.js'

const freeze = Object.freeze
const hidden = freeze({ok:false, events:freeze([]), reason:'unavailable', local:null, shared:null, owner:null})

function field(object, key) {
  if (!object || typeof object !== 'object') return undefined
  const value = Object.getOwnPropertyDescriptor(object, key)
  return value?.enumerable && Object.hasOwn(value, 'value') ? value.value : undefined
}

// The host keeps the audience with the outstanding request. Reader tokens
// are distinct objects that never travel on the wire. Reopening a sector
// or issuing a replacement request revokes the old audience.
function audience(state, input, context, access, reader) {
  if (!reader || typeof reader !== 'object') return null
  const matches = ['local', 'shared', 'owner'].filter(name => field(access, name) === reader)
  if (matches.length !== 1 || field(access, 'state') !== state || field(access, 'input') !== input) return null
  for (const key of ['requestId', 'generation']) {
    const expected = field(access, key)
    if (!Number.isSafeInteger(expected) || expected < 0 || expected !== field(context, key)) return null
  }
  return matches[0]
}

// A renderer applies the verified result privately. This read-only view
// cannot publish effects, expose handles, or return an unfiltered save.
// A denied reader sees the same response even for a nonexistent sector.
export function visibilitySetResidency(state, input, context, access, reader) {
  const role = audience(state, input, context, access, reader)
  if (!role) return hidden
  const result = unavailableSetResidency(state, input, context)
  if (!result.ok && role !== 'local') return hidden
  const stream = result.ok ? result.next.stream : null
  const status = result.ok ? stream?.status ?? 'absent' : 'unavailable'
  const shared = result.ok ? freeze({status}) : null
  const local = role === 'local' ? freeze({...result.view, control:result.bindings?.control ?? false}) : null
  let owner = null
  if (role === 'owner' && stream) {
    const {number, skippedInteractive, mainThreadStalls, retainedObjects, cacheBytes} = stream.visit
    owner = freeze({number, skippedInteractive, mainThreadStalls, retainedObjects, cacheBytes})
  }
  return freeze({...hidden, ok:result.ok, reason:result.ok ? null : 'unavailable', local, shared, owner})
}
