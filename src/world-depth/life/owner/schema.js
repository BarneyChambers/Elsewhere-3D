import { chooseRoutine } from '../contract.js'

// The contract resolves identifiers, local windows, purpose codes and edge
// references against the saved world. Keep its domain checks and receipts.
const domains = Object.freeze({
  resident: 'Id',
  home: 'Id',
  shift: 'Window',
  purpose: 'Code',
  destination: 'Id',
  route: 'Edge[]',
  fallback: 'Id'
})

// Both a saved journey and an inspection must preserve the exact command.
// Inspect descriptors before a serializer, iterator or getter can replace it.
function dataRecord(row) {
  return [Object.prototype, null].includes(Object.getPrototypeOf(row)) &&
    Reflect.ownKeys(row).every(key => {
      const field = Object.getOwnPropertyDescriptor(row, key)
      return typeof key === 'string' && field.enumerable && Object.hasOwn(field, 'value')
    })
}

function shapeError(row) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return null
  if (!dataRecord(row)) return ['invalid_input', 'input']
  const { shift, route } = row
  if (shift && typeof shift === 'object' && !Array.isArray(shift) && !dataRecord(shift)) {
    return ['invalid_window', 'input.shift']
  }
  if (!Array.isArray(route)) return null
  if (Object.getPrototypeOf(route) !== Array.prototype) return ['invalid_route', 'input.route']
  if (route.length > 256) return null
  for (let i = 0; i < route.length; i++) {
    const edge = Object.getOwnPropertyDescriptor(route, i)
    if (!edge) return ['invalid_edge', 'input.route[' + i + ']']
    if (!edge.enumerable || !Object.hasOwn(edge, 'value')) return ['invalid_route', 'input.route']
  }
  if (Reflect.ownKeys(route).length !== route.length + 1) return ['invalid_route', 'input.route']
  return null
}

export function schemaChooseRoutine(state, input, context) {
  if (input !== null && typeof input === 'object' && !Array.isArray(input)) {
    for (const key of Object.keys(domains)) {
      if (!Object.hasOwn(input, key)) {
        return {
          ok: false,
          next: state,
          events: [],
          reason: 'missing_field',
          receipt: { field: 'input.' + key }
        }
      }
    }
  }
  const command = context?.command
  if (command && typeof command === 'object' && !Array.isArray(command) && !dataRecord(command)) {
    return { ok: false, next: state, events: [], reason: 'invalid_command', receipt: { field: 'context.command' } }
  }
  const invalid = shapeError(input) ||
    (shapeError(command?.payload) && ['payload_mismatch', 'context.command.payload'])
  if (invalid) {
    const [reason, field] = invalid
    return { ok: false, next: state, events: [], reason, receipt: { field } }
  }
  return chooseRoutine(state, input, context)
}
