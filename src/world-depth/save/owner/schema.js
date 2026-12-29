import { restoreLedger } from '../contract.js'

// Required envelope in contract order. The contract owns value validation,
// including reference checks, contiguous changes and checkpoint publication.
const domains = Object.freeze({
  world: 'Key: exact JSON [generator,seed,"world",1], 1–80 UTF-16 seed units, no edge whitespace or CR/LF',
  schema: 'u16: 0–65535, supported version 1',
  seq: 'u64: nonnegative safe integer or canonical decimal above 9007199254740991 through 18446744073709551615',
  baseDigest: 'Hex: 64 lowercase hexadecimal digits matching the verified base',
  receipts: 'Id[]: dense ordered nonempty string IDs, one per change',
  changes: 'Change[]: dense ordered version-1 records with seq, id, target, lead, kind, subject and amount',
  lead: 'Id: nonempty string matching the base and current lead'
})

// Change.seq has the envelope sequence domain. Each id binds one change.
// target is the bound entity. cargo.add names the shared cargo and lead.visit
// names the companion. Both require an amount in 1–4294967295, with u32 totals.
const required = Object.keys(domains)

export function schemaRestoreLedger(state, input, context) {
  const result = restoreLedger(state, input, context)
  if (result.reason !== 'invalid_input' || input === null ||
      typeof input !== 'object' || Array.isArray(input)) return result

  // Refine only the generic envelope refusal. Inspect descriptors without
  // reading accessors or treating inherited values as supplied fields.
  for (const key of required) {
    const property = Object.getOwnPropertyDescriptor(input, key)
    if (!property?.enumerable || !Object.hasOwn(property, 'value')) {
      const receipt = Object.freeze({...result.receipt, field: 'input.' + key})
      return {...result, receipt}
    }
  }
  return result
}
