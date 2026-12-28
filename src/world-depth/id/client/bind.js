import {receiveResolveRole} from './receive.js'
import {GENERATOR_ID} from '../../../../Elsewhere/src/revision.js'

function refuse(code,field){
  const error=Error(code)
  error.code=code
  error.field=field
  throw error
}

// The worker's own World carries the trusted role source. A posted fixture
// supplies only the feature ID and position. It cannot inject a resolver,
// choose a world or override the versioned answer with a platform suffix.
// read(featureId) returns the immutable owner request and its correlated reply.
export function bindResolveRole(world,entry){
  if(typeof entry?.id!=='string'||!entry.id)refuse('missing_required_role','entry.id')
  if(!Object.hasOwn(world,'roleSource')){
    if(Object.hasOwn(world,'worldPlan')||Object.hasOwn(entry,'worldRole'))
      refuse('missing_provider','world.roleSource')
    // Retained, unversioned maps use the exact historical station mapping.
    const id=entry.railStop?.id||entry.stationId||entry.id.replace(/\/platform$/,'')
    return {id,legacy:true}
  }
  const source=world.roleSource
  if(typeof source?.read!=='function')refuse('missing_provider','world.roleSource')
  if(world.generatorId!==GENERATOR_ID)refuse('version_conflict','world.generatorId')
  const request=source.read(entry.id)
  if(!request)refuse('missing_required_role','entry.id')
  const {featureId,state,input,context}=request
  if(featureId!==entry.id)refuse('binding_conflict','entry.id')
  if(Object.hasOwn(entry,'worldRole')&&entry.worldRole!==input?.role)
    refuse('binding_conflict','entry.worldRole')
  if(context?.pair?.generator!==world.generatorId||context?.plan?.seed!==world.seed||
     Object.hasOwn(world,'worldPlan')&&world.worldPlan?.key!==context.plan?.key)
    refuse('version_conflict','world.planKey')
  const provider=receiveResolveRole(state,input,context)
  if(!provider.ok)refuse(provider.reason,provider.receipt.field)
  // A restored worker can retain a valid reply for an earlier manifest of
  // the very same seed. Require the active owner to confirm the complete
  // answer too. Reordering bindings alone leaves the answer unchanged.
  const active=Object.hasOwn(world,'worldPlan')?world.worldPlan:context.plan
  const current=active===context.plan?provider:
    receiveResolveRole(state,input,{...context,plan:active})
  if(!current.ok)refuse(current.reason,current.receipt.field)
  return {id:current.receipt.siteId,legacy:false,receipt:current.receipt}
}
