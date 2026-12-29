import {World} from '../../../../Elsewhere/src/world.js'
import {centerBox} from '../../../../Elsewhere/src/math.js'
import {GENERATOR_ID} from '../../../../Elsewhere/src/revision.js'
import {resolveRole as lookup} from '../../../../Elsewhere/src/world-depth/resolve.js'
import {resolveRole} from '../../../../Elsewhere/src/world-depth/id/contract.js'
import {readResolveRole} from '../../../../Elsewhere/src/world-depth/id/owner/read.js'
import {gameFormat} from '../../../saves.js'
import {bindResolveRole} from './bind.js'
import {intentResolveRole} from './intent.js'
import {presentResolveRole} from './present.js'
import {secondaryResolveRole} from './secondary.js'
import {syncResolveRole} from './sync.js'
import {unavailableResolveRole} from './unavailable.js'

const own=Object.hasOwn
const keyOf=w=>JSON.stringify([GENERATOR_ID,w.seed,'world',1])
const external=w=>own(w,'worldPlan')||own(w,'roleSource')
const services={lookup,resolveRole}
const station=f=>f.transit?.kind==='station'
export const stationFeature=f=>station(f)||f.transit?.kind==='lift'

function fail(code,field,view){
  throw Object.assign(Error(code),{code,field,view})
}
function requireAnswer(answer){
  if(!answer.ok)fail(answer.reason,answer.receipt.field,answer.view)
  return answer
}

// This synchronous inspection neither issues a progress event nor stores
// actor state. Runtime IDs come from the loaded game and pinned atlas.
function inspectRole(world,plan,input){
  const pair={game:gameFormat,atlas:GENERATOR_ID,pin:GENERATOR_ID,generator:GENERATOR_ID}
  const state={planKey:keyOf(world),revision:0}
  const context={...services,plan,pair,generation:0,requestId:0}
  const data=readResolveRole(state,input,{...context,world})
  const reply={id:context.requestId,generation:context.generation,data}
  return {state,input,context:{...context,reply}}
}

// Scope a delivery to this single feature. Installing a one-station provider
// on the shared World would hide every other station and legacy rail service.
function checked(world,entry,packet,saved){
  const {state,input,context}=packet
  const selected=Object.freeze({...packet,featureId:entry.id})
  const read=id=>id===entry.id?selected:null
  const source=Object.freeze({read,prepare:id=>({request:read(id)})})
  const active=Object.assign(Object.create(world),{worldPlan:context.plan,roleSource:source})
  const reply=saved?{...context.reply,data:{...context.reply.data,receipt:saved}}:context.reply
  // Reject an invalid selection before consulting the active provider. The
  // saved receipt belongs to the durable request, never to a fresh reply.
  const checkpoint={input,revision:state.revision,generation:context.generation,
    requestId:context.requestId,receipt:saved??null}
  const selection={...context,reply,entry,featureId:entry.id}
  const recovered=syncResolveRole(state,input,{...selection,world:active,checkpoint})
  const viewWorld=recovered.ok?active:{seed:world.seed,generatorId:world.generatorId}
  requireAnswer(unavailableResolveRole(state,input,{...selection,world:viewWorld}))
  requireAnswer(recovered)
  return {id:recovered.receipt.siteId,legacy:false,receipt:recovered.receipt}
}

// Decode the saved selection before any terrain query. A replay of a saved
// plan can reject a ticket, never authorise travel. Approval below always
// requires a fresh match against this World's generated station and lifts.
export function beforeStation(world,fixture){
  const entry={id:fixture.id}
  if(own(fixture,'roleClaim')){
    checkClaim(world,entry,fixture.roleClaim)
    if(!external(world))checkPlacement(world,fixture)
  }
  if(external(world)){
    const provider=own(world,'roleSource')&&world.roleSource
    const packet=typeof provider?.read==='function'?provider.read(entry.id):null
    if(!packet)bindResolveRole(world,entry)
    else requireAnswer(unavailableResolveRole(packet.state,packet.input,
      {...packet.context,world,entry,featureId:packet.featureId}))
  }
}

function checkClaim(world,entry,claim){
  const {receipt,bindings}=claim??{}
  if(!receipt||typeof receipt!=='object')fail('invalid_reply','station.receipt')
  if(!Array.isArray(bindings)||bindings.length>3)fail('invalid_manifest','station.bindings')
  const {schema,planKey,role,entity,level,slot}=receipt
  if(role!==entry.id)fail('binding_conflict','station.receipt.role')
  const plan={version:1,key:keyOf(world),seed:world.seed,bindings}
  const input={schema,planKey,role,entity,level,slot}
  checked(world,entry,inspectRole(world,plan,input),receipt)
  if(own(world,'worldPlan'))
    checked(world,entry,inspectRole(world,world.worldPlan,input),receipt)
}

// A save can move both copies of a placement together. Inspect the actual
// generated line without LRU.get (even a hit would reorder the live cache).
// A restart or eviction may leave no such line. Survey that selection in
// a disposable World so a refusal cannot populate the active world's caches.
function checkPlacement(world,fixture){
  const {id,p,roleClaim}=fixture
  let features
  for(const model of world.conurbations.map.values()){
    const line=model.vertical?.line
    if(line?.some(f=>f.id===id&&stationFeature(f))){
      features=line
      break
    }
  }
  if(!features){
    const survey=new World(world.seed,{lakeStage:world.lakeStage,cacheScale:.06})
    features=survey.query(centerBox(p,192),19)
  }
  const entry=features.find(f=>f.id===id&&stationFeature(f))
  if(!entry||entry.p[0][0]!==p[0]||entry.p[0][1]!==p[1])
    fail('binding_conflict','station.entry',{preview:null,locked:false,success:false,action:'refresh_selection'})
  stationBinding(world,entry,features,'atlas',roleClaim)
}

// Only native station and lift records provide this relation. A display name,
// posted station hint or generic map tag cannot create a logical placement.
export function stationBinding(world,entry,features,consumer,prior){
  if(external(world)||!stationFeature(entry)){
    const binding=bindResolveRole(world,entry)
    if(prior&&(!binding.receipt||binding.receipt.entity!==prior.receipt.entity))
      fail('binding_conflict','station.receipt.entity')
    return binding
  }
  const siteId=entry.transit.station
  if(station(entry)?siteId!==entry.id:entry.stationId!==siteId)
    fail('binding_conflict','entry.transit.station')
  const sites=features.filter(f=>f.id===siteId&&station(f))
  if(sites.length!==1)fail(sites.length?'duplicate_binding':'missing_required_role','entry.stationId')
  const site=sites[0]
  const [x,z]=site.p[0]
  const at=[x,site.transit.platform,z]
  const level=site.stratum.level
  const key=keyOf(world),slot=0
  const entity=JSON.stringify([key,'entity',siteId,slot])
  const bindings=[{role:siteId,siteId,id:entity,slot,level,at}]
  if(entry.id!==siteId)bindings.push({role:entry.id,aliasOf:siteId,slot})
  const plan={version:1,key,seed:world.seed,bindings}
  const input={role:entry.id,planKey:key,schema:1,entity,slot,level}
  const {state,context}=inspectRole(world,plan,input)
  const {reply,...service}=context
  requireAnswer(reply.data)
  const pending=requireAnswer(intentResolveRole(state,input,{...service,world}))
  const answer=requireAnswer(secondaryResolveRole(state,input,{...context,world,consumer,
    previous:pending.receipt,entry:site,featureId:siteId}))
  // Forward the acknowledged value itself. Each route executes its own
  // read and only reattaches services imported by that game installation.
  const delivery=answer.delivery
  if(delivery?.featureId!==siteId||delivery.context.reply.data.receipt!==answer.receipt)
    fail('missing_provider','station.roleSource')
  const packet={...delivery,context:{...delivery.context,...services}}
  const binding=checked(world,entry,packet,prior?.receipt)
  if(consumer==='inspector')
    requireAnswer(presentResolveRole(packet.state,packet.input,{...packet.context,world}))
  return binding
}

// Persist just the selected physical binding and its requested alias.
// A boarding record never contains callbacks, a worker reply or a live cache.
export function saveStation(receipt){
  const {role,canonicalRole,slot,entity,siteId,at,level}=receipt
  const bindings=[{role:canonicalRole,id:entity,siteId,at,level,slot}]
  if(own(receipt,'source'))bindings[0].source=receipt.source
  if(role!==canonicalRole)bindings.push({role,aliasOf:canonicalRole,slot})
  return {receipt,bindings}
}
