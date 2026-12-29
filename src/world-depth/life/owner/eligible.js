import { GENERATOR_ID } from '../../../../Elsewhere/src/revision.js'
import { schemaChooseRoutine } from './schema.js'

const record = value => value !== null && typeof value === 'object' && !Array.isArray(value)
const field = (row, name) => record(row) ? Object.getOwnPropertyDescriptor(row, name)?.value : undefined
const bindingFields = ['schema', 'planKey', 'entity', 'role']

// The tagged host projection is separate from the seven-field LIFE input.
// CLOCK names the mode and policy independently. Only new Exploration has
// opted into ordinary generated shifts. Retained saves keep their own rules
// and the original untagged LIFE contract remains available to their owner.
export function eligibleChooseRoutine(state, input, context) {
  const refuse = (reason, field) => ({ ok: false, next: state, events: [], reason, receipt: { field } })
  if (!record(state)) return refuse('invalid_state', 'state')
  if (field(context, 'authority') !== 'host') return refuse('guest', 'context.authority')
  for (const key of ['actor', 'payer', 'owner']) {
    if (field(context, key) !== field(state, key)) return refuse('wrong_owner', 'context.' + key)
  }
  const mode = field(state, 'mode')
  const clock = field(context, 'clock')
  if (mode !== 'explore' || field(context, 'mode') !== mode || field(clock, 'mode') !== mode) {
    return refuse('wrong_mode', 'context.mode')
  }
  if (field(clock, 'policy') !== 'exploration') return refuse('wrong_mode', 'context.clock.policy')

  const planKey = field(state, 'planKey')
  if (field(state, 'schema') !== 1) return refuse('unknown_version', 'state.schema')
  if (typeof planKey !== 'string' || !planKey.startsWith('["' + GENERATOR_ID + '",')) {
    return refuse('wrong_world', 'state.planKey')
  }
  if (field(clock, 'planKey') !== planKey) return refuse('wrong_world', 'context.clock.planKey')
  const command = field(context, 'command')
  if (field(command, 'world') !== planKey) return refuse('command_mismatch', 'context.command.world')
  const generation = field(state, 'generation')
  const tracked = Object.hasOwn(state, 'generation') || Object.hasOwn(context, 'generation')
  if (tracked) {
    if (!Number.isSafeInteger(generation) || generation < 0 || field(context, 'generation') !== generation) {
      return refuse('stale_generation', 'context.generation')
    }
  }

  // Every eligible binding resolves to the same local resident. Other rows
  // never compete for a slot. Only the owner validates the full journey and
  // commits a receipt, so a retry cannot spend a second reservation.
  if (!record(input) || !Object.hasOwn(input, 'resident') || !Array.isArray(state.residents)) {
    return schemaChooseRoutine(state, input, context)
  }
  const resident = field(input, 'resident')
  if (resident === undefined) return schemaChooseRoutine(state, input, context)
  const person = state.residents.find(row => field(row, 'resident') === resident)
  if (!person) return refuse('unknown_resident', 'input.resident')
  // A missing generation belongs only to an untracked world. Check each
  // candidate before find can select it, including when generation is zero.
  const eligible = row => record(row) && field(row, 'schema') === 1 &&
    field(row, 'planKey') === planKey && field(row, 'entity') === person.resident &&
    field(row, 'role') === person.role &&
    Object.hasOwn(row, 'generation') === tracked &&
    (!tracked || field(row, 'generation') === generation) &&
    Object.keys(row).every(name => name === 'generation' || bindingFields.includes(name))
  const rows = field(context, 'binding')
  const binding = Array.isArray(rows) ? rows.find(eligible) : eligible(rows) ? rows : null
  if (!binding) return refuse('no_eligible_binding', 'context.binding')
  return schemaChooseRoutine(state, input, { ...context, binding })
}
