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
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

// Copy only enumerable own data. The contract receives fresh arrays and
// records, so inherited methods and optional values cannot enter inspection.
// Four containers cover both anchors[i].at and resources[i].bytes.
function readData(item, path, depth, parents = []) {
  if (item === null) return { value: null }
  const type = typeof item
  if (type !== 'object') {
    return ['string', 'boolean', 'number'].includes(type) ? { value: item } : { field: path }
  }
  if (!depth || parents.includes(item)) return { field: path }
  const list = Array.isArray(item)
  const names = Reflect.ownKeys(item)
  if (list && names.length !== item.length + 1) return { field: path }
  for (const name in item) {
    if (!Object.hasOwn(item, name)) return { field: path + '.' + name }
  }
  const entries = []
  parents.push(item)
  for (const name of names) {
    if (list && name === 'length') continue
    if (typeof name !== 'string' || (list && !(String(name >>> 0) === name && Number(name) < item.length))) {
      return { field: path }
    }
    const at = list ? path + '[' + name + ']' : path + '.' + name
    const descriptor = Object.getOwnPropertyDescriptor(item, name)
    if (!descriptor?.enumerable || !Object.hasOwn(descriptor, 'value')) return { field: at }
    const child = readData(descriptor.value, at, depth - 1, parents)
    if (child.field) return child
    if (list) entries.push(child.value)
    else entries.push([name, child.value])
  }
  parents.pop()
  return { value: list ? entries : Object.fromEntries(entries) }
}

// The caller owns the package and transaction history. Inspect only the two
// state values used by PACK, without traversing unrelated save data.
function readState(state) {
  if (!record(state)) return { value: state }
  const value = {}
  for (const name of ['planKey', 'revision']) {
    const descriptor = Object.getOwnPropertyDescriptor(state, name)
    if (!descriptor) {
      if (name in state) return { field: 'state.' + name }
      continue
    }
    if (!descriptor.enumerable || !Object.hasOwn(descriptor, 'value')) return { field: 'state.' + name }
    value[name] = descriptor.value
  }
  return { value }
}

/** Inspect one unpublished recipe. PACK.K01 owns inventory and domain rules. */
export function schemaValidateRecipe(state, input, context) {
  const fail = (reason, field) => ({ ok: false, next: state, events: [], reason, receipt: { field } })
  if (!record(input)) return fail('invalid_record', 'input')
  for (const name of Object.keys(fields)) {
    if (!Object.hasOwn(input, name)) return fail('missing_field', 'input.' + name)
  }
  const request = readData(input, 'input', 4)
  if (request.field) return fail('invalid_record', request.field)
  const accepted = readState(state)
  if (accepted.field) return fail('invalid_record', accepted.field)
  const catalogue = record(context) ? readData(context, 'context', 4) : { value: context }
  if (catalogue.field) return fail('invalid_record', catalogue.field)
  const result = validateRecipe(accepted.value, request.value, catalogue.value)
  return { ...result, next: state }
}

Object.defineProperty(schemaValidateRecipe, 'fields', { value: fields, enumerable: true })
