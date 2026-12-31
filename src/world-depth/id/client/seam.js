import {GENERATOR_ID} from '../../../../Elsewhere/src/revision.js'
import {resolveRole as lookup} from '../../../../Elsewhere/src/world-depth/resolve.js'
import {resolveRole} from '../../../../Elsewhere/src/world-depth/id/contract.js'
import {publicResolveRole} from '../../../../Elsewhere/src/world-depth/id/owner/index.js'
import {gameFormat} from '../../../saves.js'
import {intentResolveRole} from './intent.js'
import {secondaryResolveRole} from './secondary.js'

const pair=Object.freeze({game:gameFormat,atlas:GENERATOR_ID,pin:GENERATOR_ID,generator:GENERATOR_ID})

// Rebuild transport data from the installed atlas. Its derived index is for
// the owner only. Persisting it would give a restored client stale authority.
export function seamResolveRole(state,input,context) {
  const {world,plan,requestId,generation,consumer,entry}=context??{}
  const refuse=(reason,field)=>({ok:false,next:state,events:[],reason,receipt:{field}})
  if (!world || !plan) return refuse('missing_provider',world?'context.plan':'context.world')
  if (Object.hasOwn(context,'pair') && Object.keys(pair).some(k=>context.pair?.[k]!==pair[k]))
    return refuse('version_conflict','context.pair')
  if (!entry?.id) return refuse('missing_required_role','entry.id')
  const service={world,pair,plan,requestId,generation,resolveRole,lookup}
  const pending=intentResolveRole(state,input,service)
  if (!pending.ok) return pending
  const owner=publicResolveRole(state,input,service)
  if (!owner.ok) return owner
  const {index,...receipt}=owner.receipt
  if (index[receipt.role]!==index[receipt.canonicalRole])
    return refuse('binding_conflict','receipt.canonicalRole')
  const reply={id:requestId,generation,data:{...owner,receipt}}
  return secondaryResolveRole(state,input,{...service,entry,featureId:entry.id,consumer,
    previous:pending.receipt,reply})
}
