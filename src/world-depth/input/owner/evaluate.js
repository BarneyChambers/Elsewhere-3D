import {schemaDescribeAction} from './schema.js'

// Copy own data into fresh records without reading accessors or freezing the
// caller's objects. Keep descriptors so malformed fields stay visible to the
// contract. Remember shared references while copying nested saved state.
function snapshot(value, sources = [], copies = []) {
  if (!value || typeof value !== 'object') return value
  const index = sources.indexOf(value)
  if (index !== -1) return copies[index]
  const result = Array.isArray(value) ? [] : {}
  sources.push(value)
  copies.push(result)
  const descriptors = Object.getOwnPropertyDescriptors(value)
  for (const key of Reflect.ownKeys(descriptors)) {
    const descriptor = descriptors[key]
    if (Object.hasOwn(descriptor, 'value')) {
      descriptor.value = snapshot(descriptor.value, sources, copies)
    }
    Object.defineProperty(result, key, descriptor)
  }
  return Object.freeze(result)
}

// Let the existing owner reject malformed source records before copying could
// turn them into valid plain records. Its pure check publishes no commands.
// Evaluate changes on the frozen copy, including deliberate focus restoration.
export function evaluateDescribeAction(state, input, context) {
  const checked = schemaDescribeAction(state, input, context)
  if (!checked.ok && checked.next === state) return checked
  const prior = snapshot(state)
  const proposal = schemaDescribeAction(prior, input, context)
  if (proposal.next === prior) return {...proposal, next: state}
  return proposal
}
