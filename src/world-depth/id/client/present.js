import {receiveResolveRole} from './receive.js'

// A read-only tooling record. Availability means that the binding can be
// inspected. Progress permission remains with the owner of the progress key.
// The original service receipt stays separate from presentation metadata.
export function presentResolveRole(state, input, context) {
  const result = receiveResolveRole(state, input, context)
  if (!result.ok) {
    const {reason, receipt} = result
    const text = reason === 'version_conflict'
      ? 'World version conflict at ' + receipt.field + '. Reload the matching world.'
      : 'Role unavailable at ' + receipt.field + ' (' + reason + ').'
    return {
      ...result,
      presentation: Object.freeze({status: reason, available: false, text})
    }
  }

  const {receipt} = result
  const {role, canonicalRole, siteId, at, level, slot} = receipt
  const target = role === canonicalRole ? role : role + ' → ' + canonicalRole
  const text = target + ' · ' + siteId + ' · [' + at.join(', ') +
    '] m (y up) · level ' + level + ' · slot ' + slot
  return {
    ...result,
    presentation: Object.freeze({
      status: 'resolved',
      available: true,
      units: 'm',
      axes: 'x east, y up, z south',
      alias: role !== canonicalRole,
      text
    })
  }
}
