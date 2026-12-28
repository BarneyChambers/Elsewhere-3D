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
  return chooseRoutine(state, input, context)
}
