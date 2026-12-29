import {intentApplyCommand} from './intent.js'

// Only read own data fields. A rejected request can carry an invalid save or
// pending record, and building its display must not invoke an accessor.
function field(value,key) {
  if (value === null || typeof value !== 'object') return null
  const descriptor = Object.getOwnPropertyDescriptor(value,key)
  return descriptor?.enumerable && Object.hasOwn(descriptor,'value') ? descriptor.value : null
}

// Same action and trusted context as intentApplyCommand. The display is a
// read-only view of the returned checkpoint, never of the outgoing command or
// an unverified packet. Keep it separate from the durable host snapshot.
// A refusal can carry a resync receipt. Only a verified checkpoint may replace
// the visible packs. An old replay receipt must not rewind their versions.
export function secondaryApplyCommand(state,action,context) {
  const result = intentApplyCommand(state,action,context)
  const pendingId = field(field(result.pending,'input'),'id')
  const display = {
    worldRevision:field(result.next,'worldRevision'),
    target:field(result.next,'target'),
    otherTargets:field(result.next,'otherTargets'),
    pendingId:typeof pendingId === 'string' ? pendingId : null,
    ui:result.ui,
    reason:result.reason,
    receipt:result.receipt
  }
  return {...result,display}
}
