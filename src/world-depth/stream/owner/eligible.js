import {schemaSetResidency} from './schema.js'

// The host supplies the current streamAccess snapshot on accepted state.
// Commands cannot grant themselves a mode, permission or reference. A save
// without policy can recover committed receipts but cannot start new work.
const own = (value, name) => Object.hasOwn(value, name)
const record = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const id = value => typeof value === 'string' && value.length > 0
const phases = ['inspect', 'request', 'ready', 'retain', 'present', 'lost', 'release']
const versions = ['game', 'atlas', 'pin', 'generator']
const index = value => Number.isInteger(value) && value >= -2147483648 && value <= 2147483647

function list(values, valid) {
  if (!Array.isArray(values)) return false
  for (let i = 0; i < values.length; i++) {
    if (!own(values, i) || !valid(values[i]) || values.indexOf(values[i]) !== i) return false
  }
  return true
}

function validGrant(grant) {
  return record(grant) && id(grant.planKey) && id(grant.payer) && id(grant.mode) &&
    Array.isArray(grant.sector) && grant.sector.length === 2 &&
    index(grant.sector[0]) && index(grant.sector[1]) &&
    list(grant.phases, phase => phases.includes(phase)) && list(grant.references, id) &&
    (!own(grant, 'entity') || id(grant.entity))
}

function copyAccess(access) {
  return {
    ...access,
    pair: {...access.pair},
    grants: access.grants.map(grant => ({
      ...grant,
      sector: grant.sector.slice(),
      phases: grant.phases.slice(),
      references: grant.references.slice()
    }))
  }
}

// Narrow the set monotonically. A command must be covered by one complete
// grant. A foreign grant cannot contribute even one missing observer, and
// multiple partial grants cannot be joined to manufacture permission.
function select(access, state, input, context, fail) {
  if (!record(access)) return fail('invalid_access', 'state.streamAccess')
  if (!record(access.pair) || versions.some(name => !id(access.pair[name]) ||
      access.pair[name] !== context.pair[name])) {
    return fail('version_conflict', 'state.streamAccess.pair')
  }
  if (!id(access.mode)) return fail('invalid_mode', 'state.streamAccess.mode')
  if (!Array.isArray(access.grants)) return fail('invalid_access', 'state.streamAccess.grants')
  let eligible = []
  for (let i = 0; i < access.grants.length; i++) {
    const grant = access.grants[i]
    if (!own(access.grants, i) || !validGrant(grant)) {
      return fail('invalid_access', 'state.streamAccess.grants[' + i + ']')
    }
    if (grant.planKey === state.planKey) eligible.push(grant)
  }
  if (!eligible.length) return fail('permission_denied', 'state.streamAccess.grants')
  eligible = eligible.filter(grant => grant.payer === context.payer)
  if (!eligible.length) return fail('permission_denied', 'context.payer')
  eligible = eligible.filter(grant => grant.mode === access.mode)
  if (!eligible.length) return fail('mode_conflict', 'state.streamAccess.mode')
  eligible = eligible.filter(grant => grant.phases.includes(context.phase))
  if (!eligible.length) return fail('permission_denied', 'context.phase')
  eligible = eligible.filter(grant => grant.sector[0] === input.sector[0] && grant.sector[1] === input.sector[1])
  if (!eligible.length) return fail('target_conflict', 'context.target')

  // When a visit ends the next generation may be unbound. In every other
  // case a retained binding is as significant as an explicitly supplied one.
  const previous = state.stream?.status === 'released' ? null : state.stream?.binding
  const binding = context.binding ?? previous
  eligible = eligible.filter(grant => binding ? grant.entity === binding.entity : !own(grant, 'entity'))
  if (!eligible.length) return fail('permission_denied', context.binding ? 'context.binding.entity' : 'state.streamAccess.grants')
  for (const [path, values] of [
    ['input.consumers', input.consumers],
    ['context.interactions', context.interactions ?? []],
    ['context.approaches', context.approaches ?? []]
  ]) {
    for (let i = 0; i < values.length; i++) {
      eligible = eligible.filter(grant => grant.references.includes(values[i]))
      if (!eligible.length) return fail('illegal_reference', path + '[' + i + ']')
    }
  }
  return null
}

export function eligibleSetResidency(state, input, context) {
  // The upstream transition is pure. It checks the complete command, saved
  // ownership, world key, legal role placement and epoch before publication.
  // No event or counter from a rejected projection escapes this adapter.
  const result = schemaSetResidency(state, input, context)
  if (!result.ok) return result

  // Only the contract's exact journal replay may bypass current policy.
  // Inspect also returns the original state, but is a new access request.
  if (result.next === state && context.phase !== 'inspect') return result
  const fail = (reason, field) => {
    const receipt = {field}
    // A successful fresh ready projection has already proved that this
    // handle has never belonged to the sector. It stays with its sender.
    if (context.phase === 'ready') receipt.discard = [context.handle]
    return {ok: false, next: state, events: [], reason, receipt}
  }
  if (!own(state, 'streamAccess')) return fail('invalid_access', 'state.streamAccess')
  const access = state.streamAccess
  const refusal = select(access, state, input, context, fail)
  if (refusal) return refusal
  if (result.next !== state) result.next.streamAccess = copyAccess(access)
  // The contract owns visit deltas and occupancy. Retain its exact counters,
  // collision handoff, final disposal event and journal without recounting.
  return result
}
