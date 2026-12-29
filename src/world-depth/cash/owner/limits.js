import { refusePostLedger } from './refuse.js'

const maxQuantity = 4294967295
const maxAmount = 2147483647
const required = ['request', 'wallet', 'source', 'sink', 'quantity', 'amount']
const identifiers = ['request', 'wallet', 'source', 'sink', 'item']
const allowed = [...required, 'item', 'state']

// Only handle numeric boundaries after the preceding payload checks. Leave
// malformed records to the accepted owner so its refusal ordering survives.
function numericPayload(input) {
  if (input === null || typeof input !== 'object' || Array.isArray(input)) return false
  if (Object.keys(input).some(key => !allowed.includes(key))) return false
  if (!required.every(key => Object.hasOwn(input, key))) return false
  for (const key of identifiers) {
    if (Object.hasOwn(input, key) && (typeof input[key] !== 'string' || !input[key].length)) {
      return false
    }
  }
  return input.source !== input.sink
}

function inRange(value, maximum) {
  return Number.isSafeInteger(value) && value >= 0 && value <= maximum
}

// Check the original numbers before any arithmetic or narrowing. A stock
// reward may cost zero. A payment without stock must move at least one credit.
export function limitsPostLedger(state, input, context) {
  if (numericPayload(input)) {
    const { quantity, amount } = input
    const invalid = field => ({
      ok: false,
      next: state,
      events: [],
      reason: 'invalid_' + field,
      receipt: { field: 'input.' + field },
      recovery: 'correct_input'
    })
    if (!inRange(quantity, maxQuantity) || (quantity > 0) !== Object.hasOwn(input, 'item')) {
      return invalid('quantity')
    }
    if (!inRange(amount, maxAmount) || (quantity === 0 && amount === 0)) {
      return invalid('amount')
    }
  }
  // The owner checks the quote, world, history, credit headroom, reserved
  // stock, storage and remaining revisions together. Never publish a partial
  // account update or reinterpret an acknowledged request as a new hold.
  return refusePostLedger(state, input, context)
}
