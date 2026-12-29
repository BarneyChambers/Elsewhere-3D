import { schemaPostLedger } from './schema.js'

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const same = (left, right, fields) => record(left) && record(right) &&
  fields.every(field => left[field] === right[field])

const versions = ['game', 'atlas', 'pin', 'generator']
const bindings = ['planKey', 'schema', 'role', 'entity', 'slot']
const terms = ['seed', 'payer', 'target', 'reason', 'access', 'price', 'expectedRevision', 'mode']

// A candidate is a complete host quote with its own resolveRole projection.
// The caller supplies the active context separately. A candidate cannot
// replace that context, upgrade access or choose the publication phase.
function matches(candidate, active) {
  if (!record(candidate)) return false
  if (!Object.hasOwn(candidate, 'authority') || candidate.authority !== 'host') return false
  if (Object.hasOwn(candidate, 'phase') && candidate.phase !== 'inspect' && candidate.phase !== 'commit') {
    return false
  }
  if (candidate.phase === 'inspect' && active.phase !== 'inspect') return false
  return same(candidate, active, terms) &&
    same(candidate.pair, active.pair, versions) &&
    same(candidate.identity, active.identity, bindings)
}

// Without a list the active quote itself is the single candidate. With a
// list, every survivor denotes the same authorised operation, so selection
// needs neither ranking nor a second account mutation. The contract checks
// the active quote in inspection mode before any publishable transition.
export function eligiblePostLedger(state, input, context) {
  if (!record(context) || (Object.hasOwn(context, 'phase') &&
      context.phase !== 'inspect' && context.phase !== 'commit')) {
    return schemaPostLedger(state, input, context)
  }
  const supplied = Object.hasOwn(context, 'candidates')
  const eligible = !supplied || (Array.isArray(context.candidates) &&
    context.candidates.some(candidate => matches(candidate, context)))
  const inspection = schemaPostLedger(state, input, { ...context, phase: 'inspect' })
  if (!inspection.ok) return inspection
  if (!eligible) {
    return {
      ok: false, next: state, events: [], reason: 'no_eligible_candidate',
      receipt: { field: 'context.candidates' }
    }
  }
  if (context.phase === 'inspect') return inspection
  return schemaPostLedger(state, input, context)
}
