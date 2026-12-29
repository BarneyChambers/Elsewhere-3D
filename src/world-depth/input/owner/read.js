import {schemaDescribeAction} from './schema.js'
import {scopedActionRequest} from './eligible.js'

// Read the host's action through the accepted schema. The contract owns
// eligibility, remapping, timing, focus restoration and edge history.
// Only the action record crosses into the prompt as an immutable value.
export function readDescribeAction(state, input, context) {
  const result = schemaDescribeAction(state, input, scopedActionRequest(input, context))
  if (!result.ok) return result

  const {key, actor, hint, bindings, cost, cue, cancel} = input
  const record = {
    key,
    actor,
    hint,
    bindings: Object.freeze(bindings.slice()),
    cost,
    cue,
    cancel
  }
  if (Object.hasOwn(input, 'blocked')) record.blocked = input.blocked
  return {...result, record: Object.freeze(record)}
}
