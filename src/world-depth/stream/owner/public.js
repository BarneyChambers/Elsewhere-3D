import {allocationSetResidency} from './allocation.js'
import {eventsSetResidency} from './events.js'
import {migrateSetResidency} from './migrate.js'
import {orderSetResidency} from './order.js'
import {overlapSetResidency} from './overlap.js'

const has = (row, field) => row != null && Object.hasOwn(row, field)

function invalid(state) {
  return {ok:false, next:state, events:[], reason:'invalid_context', receipt:{field:'options'}}
}

// Normal callers receive ordered bundle effects. A change-feed subscriber
// asks for the enclosing residency fact instead. Only the host can publish
// either form, and never both. Migration preserves this same public shape.
function effects(result) {
  if (!result.ok || !result.events.length) return result
  return {...result, events:result.events[0].effects}
}

/**
 * setResidency(state, input, context). Keep the six-field command and the
 * transport context separate from optional local host choices. Output is
 * effects (default), feed, preview, checkpoint, or upgrade (schema 2 feed).
 * An authorised host may checkpoint a command and restart with just its
 * saved state. An ordinary untagged save keeps its original receipt format.
 */
export function publicSetResidency(state, input, context, options = {}) {
  if (!options || typeof options !== 'object' || Array.isArray(options) ||
      Object.keys(options).some(key => key !== 'output' && key !== 'candidates')) return invalid(state)
  const {output = 'effects', candidates} = options
  const tagged = has(state?.stream, 'schema')
  const governed = has(state, 'streamAccess') || has(state, 'streamPending')
  // Never let a ranking, preview or format conversion bypass a grant or
  // pending command. An unknown save needs its pinned reader.
  if (tagged && ![1, 2].includes(state.stream.schema)) {
    return {ok:false, next:state, events:[], reason:'unsupported_revision',
      receipt:{field:'state.stream.schema', route:'pinned-build'}}
  }
  if (governed || output === 'checkpoint') {
    if (candidates !== undefined || !['effects', 'checkpoint'].includes(output)) return invalid(state)
    const operation = output === 'checkpoint' ? overlapSetResidency.propose : overlapSetResidency
    const result = operation(state, input, context)
    if (tagged && result.ok && result.next !== state && result.next.stream) {
      result.next.stream.schema = state.stream.schema
    }
    return result
  }
  if (output === 'preview') {
    if (candidates !== undefined) return invalid(state)
    return allocationSetResidency(state, input, context)
  }
  if (!['effects', 'feed', 'upgrade'].includes(output)) return invalid(state)
  if (tagged || output === 'upgrade') {
    const result = migrateSetResidency(state, input, context, candidates)
    return output === 'effects' ? effects(result) : result
  }
  return output === 'feed'
    ? eventsSetResidency(state, input, context, candidates)
    : orderSetResidency(state, input, context, candidates)
}
