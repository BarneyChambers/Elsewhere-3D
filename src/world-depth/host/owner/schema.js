import {applyCommand} from '../contract.js'

// Required own enumerable data fields, in diagnostic order. The contract is
// the sole validator of values, exact record shape and trusted host state.
const payloadFields = {
  payer: 'nonempty payer ID',
  cargo: 'nonempty item ID',
  count: 'integer 1 through 10000'
}
const commandFields = {
  id: 'nonempty world-scoped request ID',
  actor: 'nonempty authenticated traveller ID',
  world: 'exact JSON [generator,seed,"world",1], seed 1 through 80 UTF-16 units without edge whitespace or CR/LF',
  kind: 'pack.take or pack.inspect',
  target: 'nonempty resolved pack ID',
  revision: 'integer 0 through 4294967295',
  tick: 'safe unsigned integer or canonical decimal string from 9007199254740992 through 18446744073709551615',
  payload: payloadFields
}

function missingField(record,fields) {
  if (record === null || typeof record !== 'object' || Array.isArray(record)) return null
  for (const name of Object.keys(fields)) {
    if (!Object.hasOwn(record,name)) return name
  }
  return null
}

// Refine only a missing-key shape refusal. Never read a rejected accessor,
// filter extra fields, rebuild a saved receipt or publish a proposed event.
export function schemaApplyCommand(state, input, context) {
  const result = applyCommand(state,input,context)
  if (result.ok) return result
  const {field} = result.receipt
  let missing
  if (result.reason === 'invalid_command' && field === 'input') {
    missing = missingField(input,commandFields)
  } else if (result.reason === 'invalid_payload' && field === 'input.payload') {
    // The contract has already established that payload is a data property.
    missing = missingField(input.payload,commandFields.payload)
  }
  if (!missing) return result
  const receipt = Object.freeze({...result.receipt,field:field + '.' + missing})
  return {...result,receipt}
}
