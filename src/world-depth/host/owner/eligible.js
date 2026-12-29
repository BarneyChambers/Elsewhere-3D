import {schemaApplyCommand} from './schema.js'

// Compact pack IDs are scoped by the trusted binding. Generated entity IDs
// additionally carry their own plan key. A copied binding must not relabel
// an entity from another world. Read only data properties before validation.
function ownValue(record, name) {
  if (record === null || typeof record !== 'object') return undefined
  const field = Object.getOwnPropertyDescriptor(record,name)
  return field?.enumerable && Object.hasOwn(field,'value') ? field.value : undefined
}

function foreignEntity(target, world) {
  if (typeof target !== 'string' || !target.startsWith('[')) return false
  let parts
  try {
    parts = JSON.parse(target)
  } catch {
    return false
  }
  return Array.isArray(parts) && parts[1] === 'entity' && parts[0] !== world
}

// Each command nominates one candidate. Never rank other packs or rebuild
// the world store from a filtered list. The complete registry must survive
// both rejection and replay. Only successful proposals enter selection.
export function eligibleApplyCommand(state, input, context) {
  const world = ownValue(state,'world')
  const target = ownValue(input,'target')
  const binding = ownValue(context,'binding')
  if (typeof world === 'string' && ownValue(input,'world') === world &&
      ownValue(binding,'planKey') === world && ownValue(binding,'entity') === target &&
      foreignEntity(target,world)) {
    return {
      ok:false,next:state,events:[],reason:'role_conflict',
      receipt:Object.freeze({field:'context.binding',recovery:'correct_request'})
    }
  }
  // The contract checks the active generator, mode, authority, role and
  // revision before proposing any debit. It also owns replay precedence,
  // including an old receipt after capacity or stock has been exhausted.
  return schemaApplyCommand(state,input,context)
}
