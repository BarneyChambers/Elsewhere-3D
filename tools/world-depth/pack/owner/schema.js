import { validateRecipe } from '../contract.js'

// PACK.K01. IDs and text keys are exact, non-blank strings. Indices are
// significant only for xyz coordinates and the high-to-low detail sequence.
const required = (domain, properties = {}) => Object.freeze({ domain, required: true, ...properties })
const fields = Object.freeze({
  recipe: required('Id'),
  source: required('Id'),
  licence: required('Id'),
  anchors: required('Pose[]', { min: 1, uniqueBy: 'name', position: 'local metres or same-world role', yaw: 'radians' }),
  metres: required('Vec3', { components: 3, positive: true, unit: 'm' }),
  triangles: required('u32[]', { min: 1, positive: true, order: 'decreasing' }),
  fallback: required('Id', { distinctFrom: 'source', label: 'TextKey' }),
  texts: required('TextKey[]', { min: 1, unique: true })
})

function record(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value) &&
    [Object.prototype, null].includes(Object.getPrototypeOf(value))
}

// The deepest legal container is anchors[i].at. Check data descriptors
// before the owner reads a value. A cycle cannot be a JSON request.
function malformed(item, path, depth) {
  if (item === null || typeof item !== 'object') return null
  const list = Array.isArray(item)
  if (!depth || (list ? Object.getPrototypeOf(item) !== Array.prototype : !record(item))) return path
  const names = Reflect.ownKeys(item)
  if (list && names.length !== item.length + 1) return path
  for (const name of names) {
    if (list && name === 'length') continue
    if (typeof name !== 'string' || (list && !(String(name >>> 0) === name && Number(name) < item.length)))
      return path
    const at = list ? path + '[' + name + ']' : path + '.' + name
    const descriptor = Object.getOwnPropertyDescriptor(item, name)
    if (!descriptor?.enumerable || !Object.hasOwn(descriptor, 'value')) return at
    const issue = malformed(descriptor.value, at, depth - 1)
    if (issue) return issue
  }
  return null
}

/** Inspect one unpublished recipe. Only PACK.K01 decodes assets and computes the inventory. */
export function schemaValidateRecipe(state, input, context) {
  const fail = (reason, field) => ({ ok: false, next: state, events: [], reason, receipt: { field } })
  if (!record(input)) return fail('invalid_record', 'input')
  for (const name of Object.keys(fields)) {
    if (!Object.hasOwn(input, name)) return fail('missing_field', 'input.' + name)
  }
  const field = malformed(input, 'input', 4)
  if (field) return fail('invalid_record', field)
  return validateRecipe(state, input, context)
}

Object.defineProperty(schemaValidateRecipe, 'fields', { value: fields, enumerable: true })
