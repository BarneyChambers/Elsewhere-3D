import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {resolveRole as lookup} from '../Elsewhere/src/world-depth/resolve.js'
import {resolveRole} from '../Elsewhere/src/world-depth/id/contract.js'
import {readResolveRole} from '../Elsewhere/src/world-depth/id/owner/read.js'
import {gameFormat} from '../src/saves.js'
import {saveStation,stationBinding} from '../src/world-depth/id/client/station.js'
import {syncResolveRole} from '../src/world-depth/id/client/sync.js'
import {intentResolveRole} from '../src/world-depth/id/client/intent.js'
import {secondaryResolveRole,roleViews} from '../src/world-depth/id/client/secondary.js'

const copy=v=>JSON.parse(JSON.stringify(v))
const pair={game:gameFormat,atlas:GENERATOR_ID,pin:GENERATOR_ID,generator:GENERATOR_ID}

function selected(seed) {
  const world=new World(seed,{cacheScale:.06})
  const levels=world.cityLevels()
  const site=levels.find(f=>f.transit?.kind==='station')
  const link=levels.find(f=>f.transit?.kind==='lift'&&f.stationId===site.id)
  const canonical=stationBinding(world,site,levels,'atlas').receipt
  const alias=stationBinding(world,link,levels,'worker').receipt
  assert.equal(alias.entity,canonical.entity)
  assert.notEqual(alias.progressKey,canonical.progressKey)
  const plan={key:alias.planKey,version:1,seed,bindings:saveStation(alias).bindings}
  const state={planKey:plan.key,revision:7,lastReceipt:canonical}
  const input={role:alias.role,entity:alias.entity,planKey:alias.planKey,schema:1,level:alias.level,slot:alias.slot}
  const ctx={pair,plan,world,resolveRole,lookup,requestId:31,generation:3}
  const data=readResolveRole(state,input,ctx)
  assert.equal(data.ok,true)
  assert.deepEqual(data.receipt,alias)
  return {world,input,state,canonical,alias,plan}
}

// The read method reproduces the original eager cache. The same provider
// offers a read-only calculation and an idempotent publication to new clients.
function request(station,ack) {
  const {state,input,world,alias,plan}=station
  const entry={id:alias.siteId,worldRole:input.role},featureId=entry.id
  const attached=Object.create(world)
  attached.worldPlan=copy(plan)
  const checkpoint=copy({input,receipt:ack?alias:null,revision:state.revision,requestId:31,generation:3})
  const context={pair,plan,world:attached,resolveRole,lookup,requestId:31,generation:3,checkpoint,entry,featureId}
  const cache=new Map([[station.canonical.progressKey,station.canonical]])
  const counters={read:0,prepared:0,calculated:0,publish:0,writes:0}
  const control={alter:()=>{},offline:false,interrupted:false}
  const reply=()=>{
    const {requestId,generation}=context
    const data=readResolveRole(state,input,{pair,plan,world,lookup,resolveRole})
    assert.equal(data.ok,true)
    return {id:requestId,generation,data:copy(data)}
  }
  const compute=()=>{
    const packet={featureId,state,input,context:{pair:{...pair},plan:copy(plan),resolveRole,lookup,
      generation:context.generation,requestId:context.requestId,reply:reply()}}
    counters.calculated++
    control.alter(packet)
    return packet
  }
  const provider={
    read(id){
      counters.read++
      const packet=compute()
      cache.set(id,packet.context.reply.data.receipt)
      counters.writes++
      return packet
    },
    prepare(id){
      counters.prepared++
      assert.equal(id,featureId)
      if(control.offline)throw Error('offline')
      const request=compute()
      return {request,publish(receipt){
        counters.publish++
        if(control.interrupted)throw Error('lost before replace')
        assert.deepEqual(receipt,alias)
        const key=receipt.progressKey
        if(cache.has(key))assert.deepEqual(cache.get(key),receipt)
        else{
          cache.set(key,receipt)
          counters.writes++
        }
      }}
    }
  }
  attached.roleSource=provider
  const read=(extra={})=>syncResolveRole(state,input,{...context,...extra})
  const saved=()=>JSON.stringify({state,input,checkpoint})
  return {context,attached,entry,featureId,cache,provider,reply,read,saved,counters,control}
}

function reject(station,s,reason,extra={},canPrepare=false){
  const before=[s.saved(),JSON.stringify([...s.cache]),s.counters.writes,s.counters.publish,s.counters.read]
  const prepared=s.counters.prepared
  const answer=s.read(extra)
  assert.equal(answer.ok,false)
  assert.equal(answer.reason,reason)
  assert.equal(answer.next,station.state)
  assert.deepEqual(answer.events,[])
  assert.equal(answer.presentation.available,false)
  assert.deepEqual([s.saved(),JSON.stringify([...s.cache]),s.counters.writes,s.counters.publish,s.counters.read],before)
  assert.equal(s.counters.prepared-prepared,canPrepare?1:0)
  return [answer.reason,answer.receipt.field,s.counters.prepared-prepared,s.counters.writes-before[2]]
}

function run(station,ack) {
  const s=request(station,ack)
  const {context,attached,entry,featureId,control,provider,counters,cache}=s
  const {state,input,alias,canonical}=station
  const prior=s.saved()
  const refusals={}
  for(const [kind,change,reason] of [
    ['absent',p=>p.bindings.shift(),'missing_required_role'],
    ['duplicate',p=>p.bindings.push({...p.bindings[0],role:'second-terminal'}),'duplicate_binding'],
    ['version',p=>p.version=2,'version_conflict'],
    ['cycle',p=>p.bindings[1].aliasOf=p.bindings[1].role,'alias_cycle'],
    ['moved',p=>p.bindings[0].at[0]++,'binding_conflict'],
    ['source',p=>p.bindings[0].source='other','binding_conflict']
  ]){
    change(attached.worldPlan)
    refusals[kind]=reject(station,s,reason)
    attached.worldPlan=copy(context.plan)
  }
  attached.roleSource={read:provider.read}
  refusals.eagerOnly=reject(station,s,'missing_provider')
  attached.roleSource=provider
  const stale=s.reply()
  stale.generation--
  refusals.oldEnvelope=reject(station,s,'stale_reply',{reply:stale})
  const forged=s.reply()
  forged.data.receipt.at[0]++
  refusals.envelope=reject(station,s,'binding_conflict',{reply:forged})
  const acknowledged={...copy(context.checkpoint),receipt:copy(alias)}
  acknowledged.receipt.schema++
  refusals.oldCheckpoint=reject(station,s,'version_conflict',{checkpoint:acknowledged})
  for(const [kind,change,reason] of [
    ['replyVersion',q=>q.reply.data.receipt.schema=2,'version_conflict'],
    ['replyKey',q=>q.reply.data.receipt.planKey='other','version_conflict'],
    ['replyRole',q=>q.reply.data.receipt.role=canonical.role,'binding_conflict'],
    ['replyProgress',q=>q.reply.data.receipt.progressKey=canonical.progressKey,'binding_conflict'],
    ['replyPoint',q=>q.reply.data.receipt.at[2]++,'binding_conflict'],
    ['replyGeneration',q=>q.reply.generation++,'stale_reply'],
    ['requestId',q=>q.requestId++,'stale_reply'],
    ['wrongPin',q=>q.pair.pin='other','version_conflict'],
    ['providerDuplicate',q=>q.plan.bindings.push({...q.plan.bindings[0],role:'extra'}),'duplicate_binding'],
    ['lost',q=>delete q.reply,'invalid_reply']
  ]){
    control.alter=packet=>change(packet.context)
    refusals[kind]=reject(station,s,reason,{},true)
  }
  control.alter=()=>{attached.roleSource={...provider}}
  refusals.changed=reject(station,s,'stale_reply',{},true)
  attached.roleSource=provider
  control.alter=()=>{}
  control.offline=true
  refusals.offline=reject(station,s,'missing_provider',{},true)
  control.offline=false
  const beforeCut=counters.calculated
  control.interrupted=true
  const lost=s.read()
  assert.equal(lost.reason,'missing_provider')
  assert.equal(counters.calculated,beforeCut+1)
  assert.equal(counters.publish,1)
  assert.equal(counters.writes,0)
  assert.equal(cache.get(canonical.progressKey),canonical)
  assert.equal(cache.size,1)
  assert.equal(s.saved(),prior)
  control.interrupted=false
  context.generation++
  const fresh=s.read()
  assert.equal(fresh.ok,true)
  assert.deepEqual(fresh.receipt,alias)
  assert.equal(fresh.next,state)
  assert.deepEqual(fresh.events,[])
  assert.equal(counters.writes,1)
  assert.equal(cache.get(alias.progressKey),fresh.receipt)
  assert.deepEqual(cache.get(canonical.progressKey),canonical)
  assert.equal(cache.size,2)
  attached.worldPlan.bindings.reverse()
  assert.deepEqual(s.read({reply:s.reply()}),fresh)
  assert.deepEqual(s.read(),fresh)
  assert.equal(counters.writes,1)
  assert.equal(counters.read,0)
  assert.equal(s.saved(),prior)
  const confirmed=cache.get(alias.progressKey)
  control.alter=packet=>packet.context.reply.data.receipt.schema++
  refusals.after=reject(station,s,'version_conflict',{},true)
  assert.equal(cache.get(alias.progressKey),confirmed)
  return {ack,seed:context.plan.seed,refusals,counters,reply:fresh.receipt,prior:state.lastReceipt,
    retained:cache.get(alias.progressKey)===confirmed,events:fresh.events}
}

function forward(station) {
  const s=request(station,true)
  const {context,attached}=s
  const pending=intentResolveRole(station.state,station.input,context)
  assert.equal(pending.ok,true)
  const answer=secondaryResolveRole(station.state,station.input,
    {...context,consumer:'inspector',previous:pending.receipt,reply:s.reply()})
  const views=roleViews(null,answer,{resolveRole,lookup})
  assert(views?.roleSource)
  attached.roleSource=views.roleSource
  const received=s.read()
  assert.equal(received.ok,true)
  assert.deepEqual(received.receipt,station.alias)
  return received.receipt.progressKey
}

test('a reconnect validates both role manifests before a deferred provider cache publication',()=>{
  const progress=[]
  for(const seed of ['0','00']){
    const station=selected(seed)
    progress.push(forward(station))
    for(const ack of [false,true])run(station,ack)
  }
  assert.notEqual(progress[0],progress[1])
})

test('an incompatible provider plan reports its own version across repeated attempts before and after acknowledgement',()=>{
  for(const seed of ['00','0'])for(const acknowledged of [false,true]){
    const station=selected(seed)
    const s=request(station,acknowledged)
    const before=[s.saved(),JSON.stringify([...s.cache])]
    s.control.alter=packet=>{packet.context.plan.version=2}
    for(let attempt=1;attempt<=2;attempt++){
      const denied=s.read()
      assert.equal(denied.ok,false)
      assert.equal(denied.reason,'version_conflict')
      assert.deepEqual(denied.receipt,{field:'context.plan.version',recovery:'reload_matching_world',
        supportedSchema:1,actualSchema:2})
      assert.equal(denied.next,station.state)
      assert.deepEqual(denied.events,[])
      assert.equal(denied.presentation.available,false)
      assert.deepEqual([s.saved(),JSON.stringify([...s.cache])],before)
      assert.deepEqual(s.counters,{prepared:attempt,calculated:attempt,publish:0,read:0,writes:0})
    }
    s.control.alter=()=>{}
    const restored=s.read()
    assert.equal(restored.ok,true)
    assert.deepEqual(restored.receipt,station.alias)
    assert.equal(s.counters.writes,1)
    assert.equal(s.counters.publish,1)
  }
})
