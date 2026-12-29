import {schemaApplyCommand} from './schema.js'

// Read only after admission. The contract checks the complete world registry
// and the trusted binding, including on a replay. Never project a rejected
// request or expose a grant through an error receipt.
export function readApplyCommand(state, input, context) {
  const result = schemaApplyCommand(state,input,context)
  if (!result.ok) return result

  // Keep the request and the pre-command host values separate from the
  // original receipt. On reconnect the tick, epoch and connection can differ.
  // Every field here is a validated scalar. No view, pack, grant, binding or
  // payload object survives in the read record.
  const target = state.target.id === input.target
    ? state.target
    : state.otherTargets.find(item => item.id === input.target)
  const grant = state.grants.find(item => item.connection === context.connection)
  const record = Object.freeze({
    id:input.id,
    actor:input.actor,
    world:input.world,
    kind:input.kind,
    target:input.target,
    revision:input.revision,
    tick:input.tick,
    payer:input.payload.payer,
    cargo:input.payload.cargo,
    count:input.payload.count,
    mode:state.mode,
    owner:state.owner,
    epoch:state.epoch,
    connection:grant.connection,
    eligible:grant.eligible,
    capacity:grant.capacity,
    role:target.role,
    siteId:target.siteId,
    source:target.source,
    stock:target.stock,
    holder:target.holder,
    targetRevision:target.revision,
    worldRevision:state.worldRevision,
    hostTick:context.tick,
    gameMs:context.gameMs
  })
  // Preserve the contract's atomic proposal and its no-change state identity.
  // Only next belongs in a checkpoint. The read record is transient.
  return {...result,record}
}
