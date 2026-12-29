import { postLedger } from '../contract.js'

// Domain order matches the contract's refusal precedence. Only item may be
// absent. The command phase is checked after the complete monetary payload.
const identifiers = ['request', 'wallet', 'source', 'sink', 'item']
const payload = [...identifiers, 'quantity', 'amount']
const fields = [...payload, 'state']
const codes = ['reserve', 'commit', 'cancel', 'reverse']
const id = value => typeof value === 'string' && value.length > 0
const u32 = value => Number.isInteger(value) && value >= 0 && value <= 4294967295
const quote = value => u32(value) && value <= 2147483647

// Keep the host's snapshot and the exact field path on synchronous refusal.
// The contract owns world bindings, hold acquisition, history and settlement.
export function schemaPostLedger(state, input, context) {
  const refuse = (reason, field) => ({
    ok: false, next: state, events: [], reason, receipt: { field }
  })
  if (input === null || typeof input !== 'object' || Array.isArray(input)) {
    return refuse('invalid_input', 'input')
  }
  for (const field of Object.keys(input)) {
    if (!fields.includes(field)) return refuse('unknown_field', 'input.' + field)
  }
  for (const field of payload) {
    if (field !== 'item' && !Object.hasOwn(input, field)) {
      return refuse('missing_field', 'input.' + field)
    }
  }
  for (const field of identifiers) {
    if (Object.hasOwn(input, field) && !id(input[field])) {
      return refuse('invalid_id', 'input.' + field)
    }
  }
  if (input.source === input.sink) return refuse('same_owner', 'input.sink')
  if (!u32(input.quantity) || (input.quantity > 0) !== Object.hasOwn(input, 'item')) {
    return refuse('invalid_quantity', 'input.quantity')
  }
  // A free item is a reward. A transfer with no item must move credits.
  if (!quote(input.amount) || (input.quantity === 0 && input.amount === 0)) {
    return refuse('invalid_amount', 'input.amount')
  }
  if (!Object.hasOwn(input, 'state')) return refuse('missing_field', 'input.state')
  if (!codes.includes(input.state)) return refuse('invalid_code', 'input.state')
  return postLedger(state, input, context)
}
