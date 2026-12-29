import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {saveWorld,restoreWorld} from '../Elsewhere/src/saves.js'
import {resolveRole as lookup} from '../Elsewhere/src/world-depth/resolve.js'
import {resolveRole} from '../Elsewhere/src/world-depth/id/contract.js'
import {readResolveRole} from '../Elsewhere/src/world-depth/id/owner/read.js'
import {gameFormat} from '../src/saves.js'
import {departures} from '../src/transit.js'
import {inspect} from '../src/inspection.js'
import {intentResolveRole} from '../src/world-depth/id/client/intent.js'
import {secondaryResolveRole,roleViews} from '../src/world-depth/id/client/secondary.js'
import {bindResolveRole} from '../src/world-depth/id/client/bind.js'
import {presentResolveRole} from '../src/world-depth/id/client/present.js'
import {syncResolveRole} from '../src/world-depth/id/client/sync.js'

const copy=value=>JSON.parse(JSON.stringify(value))
const services={resolveRole,lookup}
const pair={game:gameFormat,atlas:GENERATOR_ID,pin:GENERATOR_ID,generator:GENERATOR_ID}
const requestId=41

// Keep the actual generated terminal and both its identities. The lift
// shares its terminal's physical binding but owns a separate progress key.
function station(world){
  const levels=world.cityLevels()
  const site=levels.find(row=>row.transit?.kind==='station')
  const lift=levels.find(row=>row.transit?.kind==='lift'&&row.stationId===site.id)
  const fixture={id:lift.id,p:lift.p[0].slice()}
  const board=departures(world,fixture)
  const alias=board.stationRole
  const canonical=departures(world,{id:site.id,p:site.p[0]}).stationRole
  assert.equal(alias.siteId,site.id)
  assert.equal(alias.role,lift.id)
  assert.equal(alias.entity,canonical.entity)
  assert.deepEqual(alias.at,[site.p[0][0],site.transit.platform,site.p[0][1]])
  assert.notEqual(alias.progressKey,canonical.progressKey)
  const claim=board.trips[0].boarding.roleClaim
  assert.deepEqual(claim.receipt,alias)
  const plan={key:alias.planKey,seed:world.seed,version:1,bindings:copy(claim.bindings)}
  const state={planKey:plan.key,revision:7,lastReceipt:canonical}
  return {fixture,alias,canonical,plan,state}
}
function select(typed){
  const {schema,planKey,role,entity,slot,level}=typed
  return {schema,planKey,role,entity,slot,level}
}
function incoming(world,record,typed,generation,consumer='host'){
  const input=select(typed)
  const {state,plan}=record
  const entry={id:typed.siteId,worldRole:input.role}
  const context={...services,world,pair,plan,requestId,generation,entry,featureId:entry.id,consumer}
  const pending=intentResolveRole(state,input,context)
  assert.equal(pending.ok,true,pending.reason)
  assert.equal(pending.receipt.phase,'pending')
  const owner=readResolveRole(state,input,context)
  assert.equal(owner.ok,true,owner.reason)
  assert.deepEqual(owner.receipt,typed)
  const reply={id:requestId,generation,data:copy(owner)}
  return {input,context:{...context,previous:pending.receipt,reply}}
}
function deliver(state,{input,context}){
  return secondaryResolveRole(state,input,context)
}

// roleViews is the actual publication boundary. A declined operation must
// keep the previous four views and the precise live source, including its
// non-enumerable reference which a JSON comparison would miss.
function reject(record,packet,previous,reason){
  const before=copy(previous)
  const source=previous.roleSource
  const cached=source.read(previous.host.siteId)
  const denied=deliver(record.state,packet)
  assert.equal(denied.ok,false)
  assert.equal(denied.reason,reason)
  assert.equal(denied.next,record.state)
  assert.deepEqual(denied.events,[])
  const retained=roleViews(previous,denied,services)
  assert.equal(retained,previous)
  assert.deepEqual(copy(retained),before)
  assert.equal(retained.roleSource,source)
  assert.equal(retained.roleSource.read(previous.host.siteId),cached)
  return {reason:denied.reason,field:denied.receipt.field,prior:retained.host.progressKey,
    identical:retained===previous,packetRetained:cached===retained.roleSource.read(previous.host.siteId)}
}

function accepted(record,packet,previous){
  const result=deliver(record.state,packet)
  assert.equal(result.ok,true,result.reason)
  assert.equal(result.next,record.state)
  assert.deepEqual(result.events,[])
  assert.equal(result.delivery.context.reply.data.receipt,result.receipt)
  assert.equal(roleViews(previous,result),previous)
  const views=roleViews(previous,result,services)
  assert.notEqual(views,previous)
  for(const value of [views.atlas.selection,views.worker.binding,views.inspector.entry,views.host]){
    assert.equal(value,result.receipt)
    assert(Object.isFrozen(value.at))
  }
  const source=views.roleSource
  const request=source.read(views.host.siteId)
  assert.equal(source.prepare(views.host.siteId).request,request)
  assert.equal(request.context.reply.data.receipt,result.receipt)
  assert.equal(source.prepare('absent').request,null)
  assert(!Object.hasOwn(source.prepare(views.host.siteId),'publish'))
  assert(!Object.hasOwn(copy(views),'roleSource'))
  return views
}

function checkRefusals(record,packet,prior){
  const rows={}
  for(const [name,change,reason] of [
    ['oldAck',c=>c.reply.generation--,'stale_reply'],
    ['schema',c=>c.reply.data.receipt.schema++,'version_conflict'],
    ['missing',c=>c.plan.bindings.shift(),'missing_required_role'],
    ['duplicate',c=>c.plan.bindings.push({...c.plan.bindings[0],role:'duplicate'}),'duplicate_binding'],
    ['moved',c=>c.reply.data.receipt.at[0]++,'binding_conflict']
  ]){
    const {context,input}=packet
    const changed={...context,plan:copy(context.plan),reply:copy(context.reply)}
    change(changed)
    const before=copy({state:record.state,input,plan:changed.plan,reply:changed.reply})
    rows[name]=reject(record,{input,context:changed},prior,reason)
    assert.deepEqual({state:record.state,input,plan:changed.plan,reply:changed.reply},before)
  }
  return rows
}

// Persist only the ordinary world, the typed selection and its correlation
// data. A pending or acknowledged packet cannot recreate a live provider.
async function reconnect(world,record,ack){
  const {alias,canonical,state,plan}=record
  const current=incoming(world,record,alias,3)
  const checkpoint={input:current.input,revision:state.revision,requestId,generation:3,receipt:null}
  if(ack){
    const result=deliver(state,current)
    assert.equal(result.ok,true)
    checkpoint.receipt=result.receipt
  }
  const original=copy({record,checkpoint})
  const file=await saveWorld(world,{progress:original})
  const restored=await restoreWorld(file,{cacheScale:.06})
  assert.notEqual(restored.world,world)
  assert.deepEqual(restored.progress,original)
  const {record:saved,checkpoint:pending}=restored.progress
  const prior=accepted(saved,incoming(restored.world,saved,saved.canonical,4,'atlas'),null)
  assert.deepEqual(prior.host,canonical)
  const fresh=incoming(restored.world,saved,saved.alias,4,'worker')
  assert.deepEqual(fresh.input,pending.input)
  assert.equal(fresh.context.requestId,pending.requestId)
  const active=Object.assign(Object.create(restored.world),{worldPlan:copy(saved.plan)})
  const context={...fresh.context,world:active,checkpoint:pending}
  const sync=()=>syncResolveRole(saved.state,pending.input,context)
  const offline=sync()
  assert.equal(offline.reason,'missing_provider')
  assert.equal(offline.receipt.field,'world.roleSource')
  assert.equal(offline.next,saved.state)
  assert.equal(roleViews(prior,offline,services),prior)
  const refusals=checkRefusals(saved,fresh,prior)
  const views=accepted(saved,fresh,prior)
  assert.deepEqual(views.host,alias)
  assert.deepEqual(prior.host,canonical)
  active.roleSource=views.roleSource
  const verified=sync()
  assert.equal(verified.ok,true,verified.reason)
  assert.equal(verified.next,saved.state)
  assert.deepEqual(verified.receipt,alias)
  assert.deepEqual(verified.events,[])
  assert.deepEqual(sync(),verified)
  const bound=bindResolveRole(active,context.entry)
  assert.equal(bound.legacy,false)
  assert.deepEqual(bound.receipt,alias)
  const presented=presentResolveRole(saved.state,pending.input,context)
  assert.equal(presented.presentation.available,true)
  assert.deepEqual(presented.receipt,alias)
  const [x,,z]=alias.at
  const published=departures(active,{id:alias.siteId,p:[x,z]},'host')
  assert.deepEqual(published.stationRole,alias)
  assert.equal(published.id,alias.siteId)
  assert(published.trips.length>0)

  const late=copy(fresh.context.reply)
  late.generation--
  const after=reject(saved,{input:fresh.input,context:{...fresh.context,reply:late}},views,'stale_reply')
  delete active.roleSource
  const disconnected=sync()
  assert.equal(disconnected.reason,'missing_provider')
  assert.equal(roleViews(views,disconnected,services),views)
  active.roleSource=views.roleSource
  active.worldPlan.bindings.reverse()
  assert.deepEqual(sync(),verified)
  assert.deepEqual(restored.progress,original)
  assert.equal(await saveWorld(restored.world,{progress:restored.progress}),file)
  assert.deepEqual(plan,saved.plan)
  return {cut:ack?'after acknowledgement':'before acknowledgement',requestId:pending.requestId,
    savedGeneration:pending.generation,recoveredGeneration:context.generation,
    initial:prior.host.progressKey,priorReceiptSaved:pending.receipt!==null,
    offline:[offline.reason,offline.receipt.field],refusals,after,
    verified:verified.receipt.progressKey,presented:presented.receipt.progressKey,
    station:published.id,trips:published.trips.length,events:verified.events,
    disconnected:[disconnected.reason,disconnected.receipt.field],resumed:sync().receipt.progressKey}
}

async function replay(seed){
  const world=new World(seed,{cacheScale:.06})
  const record=station(world)
  const {state,fixture,alias,canonical}=record
  const before=copy(record)
  const receipts={}
  for(const consumer of ['atlas','worker','inspector','host']){
    const packet=incoming(world,record,alias,1,consumer)
    const views=accepted(record,packet,null)
    const observed=consumer==='inspector'?
      inspect(world,fixture.p,undefined,fixture).features.find(f=>f.id===fixture.id).stationRole:
      departures(world,fixture,consumer).stationRole
    assert.deepEqual(observed,views.host)
    receipts[consumer]=observed.progressKey
  }
  const cuts=[]
  for(const ack of [false,true])cuts.push(await reconnect(world,record,ack))
  assert.deepEqual(record,before)
  return {seed,fixture,input:select(alias),prior:state.lastReceipt,receipt:alias,
    canonicalProgress:canonical.progressKey,receipts,cuts}
}

test('secondary role views reconnect before and after acknowledgement without losing a prior selection',async()=>{
  const first=await replay('0')
  const second=await replay('00')
  assert.notEqual(first.input.planKey,second.input.planKey)
  assert.notEqual(first.receipt.progressKey,second.receipt.progressKey)
  return [first,second]
})
