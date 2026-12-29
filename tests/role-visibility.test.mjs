import test from 'node:test'
import assert from 'node:assert/strict'
import {World,GENERATOR_ID,saveWorld,restoreWorld} from '../Elsewhere/src/index.js'
import {centerBox} from '../Elsewhere/src/math.js'
import {resolveRole as lookup} from '../Elsewhere/src/world-depth/resolve.js'
import {resolveRole} from '../Elsewhere/src/world-depth/id/contract.js'
import {readResolveRole} from '../Elsewhere/src/world-depth/id/owner/read.js'
import {bindResolveRole} from '../src/world-depth/id/client/bind.js'
import {presentResolveRole} from '../src/world-depth/id/client/present.js'
import {visibilityResolveRole} from '../src/world-depth/id/client/visibility.js'
import {departures} from '../src/transit.js'
import examples from '../Elsewhere/src/world-depth/id/examples.json' with {type:'json'}

const copy=value=>JSON.parse(JSON.stringify(value))
const keyFor=seed=>JSON.stringify([GENERATOR_ID,seed,'world',1])
const options={cacheScale:.06}

function packet(world,index=0,placement){
  const {seed,generatorId}=world,planKey=keyFor(seed)
  assert.equal(generatorId,GENERATOR_ID)
  const record=examples.records.find(r=>r.context.plan.seed===seed)
  const pair={...record.context.pair,generator:GENERATOR_ID}
  const bindings=copy(record.context.plan.bindings)
  // Keep the published logical roles. Resolve their physical placement with
  // the atlas owner, never by constructing or trusting a projected receipt.
  bindings[1].id='terminal'
  bindings[2].id='second'
  if(placement){
    const {siteId,at,level}=placement
    Object.assign(bindings[1],{siteId,at,level})
  }
  const plan={key:planKey,version:1,seed,bindings}
  const {role,slot}=bindings[index]
  const {id:entity,level}=lookup(plan,role)
  const input={planKey,schema:1,role,entity,level,slot}
  const acceptedState={planKey,revision:7,lastReceipt:{role:'prior',revision:7},inventory:{privateParcel:3}}
  const featureId=placement?.featureId??entity
  const data=readResolveRole(acceptedState,input,{pair,plan,world,lookup})
  assert(data.ok,data.reason)
  assert.equal(data.next,acceptedState)
  assert.deepEqual(data.events,[])
  const context={pair,world:{seed,generatorId},acceptedState,plan,entry:{id:featureId,worldRole:role},featureId,
    requestId:1,generation:4,reply:{id:1,generation:4,cost:[1,2],trace:'private-diagnostic',data:copy(data)}}
  return {state:{planKey},input,context}
}

function project(row,world=row.context.world){
  const before=copy(row)
  const invoke=()=>visibilityResolveRole(row.state,row.input,{...row.context,world,lookup})
  const result=invoke()
  assert.deepEqual(invoke(),result)
  assert.deepEqual(row,before)
  assert.deepEqual(result.events,[])
  return result
}
function shared(row,world){
  const {planKey,schema,role,slot}=row.input
  const result=project(row,world)
  assert.deepEqual(result,{ok:true,next:{planKey},events:[],reason:null,receipt:{planKey,schema,role,slot},
    view:{preview:null,locked:false,success:true,action:null}})
  assert.notEqual(result.next,row.state)
  assert.notEqual(result.receipt,row.context.reply.data.receipt)
  return result
}
function refused(row,reason,field,action,world){
  const answer=project(row,world)
  assert.deepEqual(answer,{ok:false,next:field==='state'?null:row.state,events:[],reason,receipt:{field},
    view:{preview:null,locked:false,success:false,action}})
  return answer
}

test('only the selected role and slot cross the public cursor, independently of the owner view',()=>{
  const saved=new Map()
  for(const seed of ['0','00','00','0']){
    const world=new World(seed,options)
    const row=packet(world),result=shared(row)
    const c=row.context
    const owner=presentResolveRole(c.acceptedState,row.input,{...c,world,lookup,resolveRole})
    assert(owner.presentation.available)
    assert(owner.presentation.text.includes(c.reply.data.receipt.siteId))
    assert.equal(owner.next,c.acceptedState)
    const canonical=packet(world,1),other=packet(world,2)
    assert.equal(canonical.input.entity,row.input.entity)
    assert.notEqual(canonical.context.reply.data.receipt.progressKey,owner.receipt.progressKey)
    assert.notEqual(shared(canonical).receipt.role,result.receipt.role)
    assert.equal(shared(other).receipt.slot,1)
    const changed=copy(row)
    const privateData=changed.context
    privateData.viewer={owner:true,debug:true}
    privateData.acceptedState.inventory.privateParcel=88
    privateData.acceptedState.lastReceipt.role='private-selection'
    privateData.plan.bindings[1].source='owner-only'
    privateData.plan.bindings[1].siteId='private-location'
    privateData.plan.bindings[1].at=[12,34,56]
    privateData.plan.bindings.reverse()
    privateData.reply.trace='private-trace'
    privateData.reply.data=copy(readResolveRole(privateData.acceptedState,changed.input,
      {world,pair:c.pair,plan:privateData.plan,lookup}))
    assert.equal(privateData.reply.data.receipt.source,'owner-only')
    assert.deepEqual(shared(changed),result)
    if(saved.has(seed))assert.deepEqual(saved.get(seed),result)
    saved.set(seed,result)
  }
  assert.notEqual(saved.get('0').receipt.planKey,saved.get('00').receipt.planKey)
})

test('public refusals keep diagnostics private and recovery does not repair the stale packet in place',()=>{
  for(const seed of ['0','00']){
    const row=packet(new World(seed,options))
    const expected=shared(row)
    assert.deepEqual(bindResolveRole(row.context.world,{id:'terminal/platform'}),{id:'terminal',legacy:true})
    const corrupt=(edit,...reason)=>{
      const attempt=copy(row)
      attempt.context.viewer={owner:true,debug:true}
      edit(attempt.context,attempt.input,attempt.state)
      return refused(attempt,...reason)
    }
    corrupt(c=>{delete c.acceptedState},'missing_provider','context.provider','reconnect_provider')
    corrupt(c=>{delete c.entry},'missing_required_role','context.plan.bindings','reload_manifest')
    corrupt(c=>{c.plan.bindings[0].aliasOf='private-selection'},'missing_required_role','context.plan.bindings','reload_manifest')
    corrupt(c=>{c.plan.bindings[2].id='terminal'},'duplicate_binding','context.plan.bindings','reload_manifest')
    corrupt(c=>{c.reply.generation--},'stale_reply','reply','request_fresh_reply')
    corrupt(c=>{c.reply.data.next.inventory.privateParcel++},'invalid_reply','reply','request_fresh_reply')
    corrupt(c=>{c.reply.data.receipt.at=[1,2,3]},'binding_conflict','input.role','refresh_selection')
    corrupt((c,i)=>{i.slot=65536},'invalid_slot','input','review_request')
    corrupt((c,i)=>{i.level=-32769},'invalid_level','input','review_request')
    corrupt((c,i)=>{i.schema++},'version_conflict','input.schema','reload_matching_world')
    corrupt(c=>{c.plan.version++},'version_conflict','context.plan.version','reload_matching_world')
    corrupt(c=>{c.acceptedState.planKey=keyFor(seed==='0'?'00':'0')},'version_conflict','state.planKey','reload_matching_world')
    corrupt((c,i,s)=>{s.inventory=c.acceptedState.inventory},'invalid_input','state','review_request')
    const stale=copy(row)
    stale.context.reply.data.receipt.schema=2
    const {view}=refused(stale,'version_conflict','reply.data.receipt.schema','reload_matching_world')
    const retry=copy(stale)
    Object.assign(retry.context,{view,action:view.action,reload:{plan:copy(row.context.plan),requestId:2,generation:5}})
    assert.deepEqual(shared(retry),expected)
    assert.equal(retry.context.reply.data.receipt.schema,2)
    assert.deepEqual(shared(row),expected)
  }
})

// Attach the test host only after it has the new world's real owner reply.
// The public projection and the transit reader see the same private record.
function connect(world,row){
  const {input,context:c}=row
  const state=c.acceptedState
  const context={...c,lookup,resolveRole}
  const source={featureId:c.featureId,state,input,context}
  world.worldPlan=c.plan
  world.roleSource={read:id=>id===source.featureId?source:null}
}

test('a restored station refuses an archived reply until reconnection, then shows the same departures',async()=>{
  for(const seed of ['0','00']){
    const world=new World(seed,options)
    const stops=world.cityLevels().filter(f=>f.transit?.kind==='station')
    const station=stops[0]
    const entry=world.query(centerBox(station.transit.entry,192),19).find(f=>f.stationId===station.id)
    const fixture={id:entry.id,p:entry.p[0]}
    const at=[station.p[0][0],station.transit.platform,station.p[0][1]]
    const row=packet(world,0,{featureId:entry.id,siteId:station.id,at,level:1})
    connect(world,row)
    const publicResult=shared(row,world)
    const board=departures(world,fixture)
    assert.equal(board.id,station.id)
    assert.equal(board.trips.length,stops.length-1)
    assert(board.trips.length>0)
    assert(board.trips.every(t=>t.boarding.planKey===row.state.planKey&&t.boarding.id===entry.id))
    const snapshot=await saveWorld(world,{progress:row})
    const restored=await restoreWorld(snapshot,options)
    assert.deepEqual(restored.progress,row)
    const lost=refused(restored.progress,'missing_provider','context.provider','reconnect_provider',restored.world)
    const fresh=copy(restored.progress)
    const c=fresh.context
    c.generation=c.reply.generation=5
    c.requestId=c.reply.id=2
    c.reply.data=copy(readResolveRole(c.acceptedState,fresh.input,{world:restored.world,pair:c.pair,plan:c.plan,lookup}))
    connect(restored.world,fresh)
    refused(restored.progress,'stale_reply','reply','request_fresh_reply',restored.world)
    const retry=copy(fresh)
    retry.context.view=lost.view
    retry.context.action=lost.view.action
    assert.deepEqual(shared(retry,restored.world),publicResult)
    assert.deepEqual(departures(restored.world,fixture),board)
    assert.deepEqual(restored.progress,row)
    assert.equal(await saveWorld(restored.world,{progress:restored.progress}),snapshot)
  }
})
