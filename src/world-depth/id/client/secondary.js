import {tileAt} from '../../../geo.js'
import {GENERATOR_ID} from '../../../../Elsewhere/src/revision.js'
import {intentResolveRole} from './intent.js'

// Keep the accepted JSON snapshot independent of later edits to the request.
// Provider functions belong to the current client, never to a saved packet.
function snapshot(value) {
  const result = JSON.parse(JSON.stringify(value))
  const pending = [result]
  while (pending.length) {
    const row = pending.pop()
    for (const field of Object.values(row)) if (field && typeof field === 'object') pending.push(field)
    Object.freeze(row)
  }
  return result
}

// This is the roleSource interface used by bindResolveRole and transit.
// Give it the acknowledged typed value itself. Never infer a station from
// its label or recalculate an entity, position, slot or progress key.
function forward(state, input, context, ack, receipt) {
  const {pair, plan} = context
  const saved = snapshot({state, input, pair, plan})
  const data = Object.freeze({ok:true, next:saved.state, events:Object.freeze([]), reason:null, receipt})
  const reply = Object.freeze({id:ack.id, generation:ack.generation, data})
  return Object.freeze({
    featureId:receipt.siteId, state:saved.state, input:saved.input,
    context:Object.freeze({pair:saved.pair, plan:saved.plan, requestId:ack.id,
      generation:ack.generation, reply})
  })
}

export function secondaryResolveRole(state, input, context) {
  const refuse = (reason, field) => ({
    ok:false, next:state, events:[], reason, receipt:Object.freeze({field})
  })
  if (context && Object.hasOwn(context, 'world')) {
    const {world, pair, plan} = context
    if (world?.generatorId !== GENERATOR_ID || pair?.generator !== GENERATOR_ID)
      return refuse('version_conflict', 'context.world.generatorId')
    if (typeof world.seed !== 'string' || world.seed !== plan?.seed)
      return refuse('version_conflict', 'context.world.seed')
    if (Object.hasOwn(world, 'worldPlan') && world.worldPlan?.key !== plan.key)
      return refuse('version_conflict', 'context.world.worldPlan.key')
  }
  const answer = intentResolveRole(state, input, context)
  if (!answer.ok) return answer
  if (!['atlas','worker','inspector','host'].includes(context.consumer))
    return refuse('invalid_consumer','context.consumer')
  const request = answer.receipt
  if (request.phase !== 'acknowledged') return refuse('missing_reply','context.reply')
  const value = request.result
  const receipt = Object.isFrozen(value) && Object.isFrozen(value.at) ? value : snapshot(value)
  if (Object.hasOwn(context,'featureId') && context.featureId !== receipt.siteId)
    return refuse('binding_conflict','context.featureId')
  if (Object.hasOwn(context,'entry') && context.entry?.id !== receipt.siteId)
    return refuse('binding_conflict','entry.id')
  if (context.entry && Object.hasOwn(context.entry,'worldRole') && context.entry.worldRole !== receipt.role)
    return refuse('binding_conflict','entry.worldRole')
  // A detached reader retains its original JSON result. A named downstream
  // feature also receives a frozen data packet, with no callbacks on the wire.
  const result = {...answer, receipt}
  if (context.entry || context.featureId) result.delivery = forward(state,input,context,request,receipt)
  return result
}

// Publish by replacing a single reference only after all validation succeeds.
// Real station, worker and terrain readers take views.roleSource. An inspector
// can consume the same source packet through presentResolveRole.
export function roleViews(previous, answer, services) {
  if (!answer.ok) return previous
  const value = answer.receipt
  const [x,height,z] = value.at
  const point = Object.freeze([x,z])
  const views = {
    host:value,
    atlas:Object.freeze({selection:value,point,height}),
    worker:Object.freeze({binding:value,sector:tileAt(point)}),
    inspector:Object.freeze({entry:value,progressKey:value.progressKey})
  }
  if (answer.delivery) {
    // Only the current, trusted client can supply live owner callbacks.
    // Saved views need to revalidate their request before publication.
    const {resolveRole, lookup} = services ?? {}
    if (typeof resolveRole !== 'function' || typeof lookup !== 'function') return previous
    const packet = answer.delivery
    if (packet.context.reply.data.receipt !== value) return previous
    const source = Object.freeze({...packet, context:Object.freeze({...packet.context, resolveRole, lookup})})
    const read = id => id === source.featureId ? source : null
    const roleSource = Object.freeze({read, prepare:id => ({request:read(id)})})
    Object.defineProperty(views, 'roleSource', {value:roleSource})
  }
  return Object.freeze(views)
}
