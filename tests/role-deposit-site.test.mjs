import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {centerBox,dist} from '../Elsewhere/src/math.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {resolveRole as lookup} from '../Elsewhere/src/world-depth/resolve.js'
import {resolveRole} from '../Elsewhere/src/world-depth/id/contract.js'
import {readResolveRole} from '../Elsewhere/src/world-depth/id/owner/read.js'
import {gameFormat} from '../src/saves.js'
import {depositSite} from '../src/world-depth/id/client/deposit.js'
import {intentResolveRole} from '../src/world-depth/id/client/intent.js'
import {roleViews,secondaryResolveRole} from '../src/world-depth/id/client/secondary.js'

function checkApproach(world,site){
  const features=new Map(world.query(centerBox(world.home.p,320),17).map(f=>[f.id,f]))
  const {siteId,doorId,mount,approach}=site
  const shop=features.get(siteId),door=features.get(doorId),access=features.get(approach.accessId)
  assert.equal(shop.tags.amenity,'bank')
  assert.equal(shop.tags.name,site.branch)
  assert.equal(door.tags.entrance,'main')
  assert.equal(door.tags.access,'customers')
  assert.equal(access.tags.highway,'footway')
  assert.equal(access.tags.access,'customers')
  assert.deepEqual(approach.footway,access.p)
  assert.deepEqual(access.p.at(-1),door.p[0])
  assert.deepEqual(approach.kerb,access.p[0])
  assert.ok(dist(approach.path.at(-1),approach.kerb)<.001)
  assert.ok(dist(approach.back.path[0],approach.kerb)<.001)
  assert.ok(approach.metres>0&&approach.back.metres>0)
  assert.deepEqual(approach.use.at(-1),mount.stand)
  assert.ok(dist(mount.wall,door.p[0])>2)
  assert.ok(dist(mount.center,mount.stand)>mount.depth)
  const [x,z]=mount.center
  assert.deepEqual(site.at,[x,world.groundAt(x,z),z])
}

function checkDelivery(world,site,input){
  const pair={game:gameFormat,atlas:GENERATOR_ID,pin:GENERATOR_ID,generator:GENERATOR_ID}
  const state={planKey:site.plan.key,revision:0}
  const context={world,pair,plan:site.plan,lookup,resolveRole,generation:1,requestId:1}
  const data=readResolveRole(state,input,context)
  const pending=intentResolveRole(state,input,context)
  assert.equal(data.ok,true,data.reason)
  assert.equal(pending.ok,true,pending.reason)
  const reply={id:1,generation:1,data}
  const {receipt}=data
  assert.equal(receipt.role,input.role)
  assert.equal(receipt.canonicalRole,site.role)
  assert.equal(receipt.entity,site.entity)
  assert.equal(receipt.siteId,site.siteId)
  assert.deepEqual(receipt.at,site.at)
  for(const consumer of ['atlas','worker','host','inspector']){
    const answer=secondaryResolveRole(state,input,{...context,consumer,entry:site.entry,
      featureId:site.siteId,reply,previous:pending.receipt})
    assert.equal(answer.ok,true,answer.reason)
    assert.deepEqual(answer.events,[])
    const views=roleViews(null,answer,{lookup,resolveRole})
    const selected={atlas:views.atlas.selection,worker:views.worker.binding,
      host:views.host,inspector:views.inspector.entry}
    assert.deepEqual(selected[consumer],receipt)
    assert.equal(views.roleSource.read(site.siteId).context.reply.data.receipt,answer.receipt)
    assert.equal(views.roleSource.read(site.doorId),null)
  }
  return receipt.progressKey
}

test('A-ID.B09 generated deposit terminal keeps one clear doorway and two independent role claims',()=>{
  const prior=new Map()
  for(const seed of ['0','00','00','0']){
    const world=new World(seed,{cacheScale:.06})
    const cells=[[-1,-1],[-1,0],[0,-1],[0,0]]
    for(const [x,z]of prior.has(seed)?cells.reverse():cells)world.chunk(x,z,17)
    const site=depositSite(world)
    assert.equal(site.ok,true,site.reason)
    assert.equal(site.role,'T011-0001')
    assert.equal(site.alias,'T010-0001')
    assert.equal(site.plan.seed,seed)
    assert.equal(Object.isFrozen(site.plan.bindings[0].at),true)
    checkApproach(world,site)
    const account=checkDelivery(world,site,site.input)
    const tow=checkDelivery(world,site,site.aliasInput)
    assert.notEqual(account,tow)
    if(prior.has(seed))assert.deepEqual(site,prior.get(seed))
    else prior.set(seed,site)
  }
  assert.notEqual(prior.get('0').entity,prior.get('00').entity)
})

test('No access path, stale world or unbuilt serial cannot supply a deposit terminal',()=>{
  const world=new World('0',{cacheScale:.06})
  const blocked=Object.create(world)
  blocked.query=(...args)=>world.query(...args).filter(f=>!f.id.endsWith('/access'))
  assert.deepEqual(depositSite(blocked),{ok:false,reason:'missing_required_role',field:'world.depositSite'})
  const stale=Object.create(world)
  stale.worldPlan={key:'different-world'}
  stale.query=()=>assert.fail('invalid request reached placement survey')
  assert.equal(depositSite(stale).reason,'version_conflict')
  const {plan}=depositSite(world)
  stale.worldPlan={...plan,bindings:[]}
  assert.equal(depositSite(stale).reason,'missing_provider')
  assert.equal(depositSite(Object.create(stale)).reason,'missing_provider')
  Object.defineProperty(stale,'worldPlan',{get:()=>assert.fail('untrusted external plan'),configurable:true})
  assert.equal(depositSite(stale,2).reason,'missing_provider')
  delete stale.worldPlan
  Object.defineProperty(stale,'roleSource',{get:()=>assert.fail('untrusted callback')})
  assert.deepEqual(depositSite(stale),{ok:false,reason:'missing_provider',field:'world.roleSource'})
  assert.equal(depositSite(Object.create(stale)).reason,'missing_provider')
  for(const n of [2,127,128,227])assert.equal(depositSite(stale,n).reason,'missing_provider')
  assert.deepEqual(depositSite(world,227),{ok:false,reason:'missing_required_role',field:'serial'})
  for(const n of [0,'1',1.5,228])assert.equal(depositSite(stale,n).reason,'invalid_serial')
  assert.equal(depositSite(null).reason,'missing_provider')
})

test('A second terminal has its own public approach and two roles on each ordinary seed',()=>{
  const prior=new Map()
  for(const seed of ['0','00','00','0']){
    const world=new World(seed,{cacheScale:.06})
    const cells=[[-1,-1],[-1,0],[0,-1],[0,0]]
    for(const cell of prior.has(seed)?cells.reverse():cells)world.chunk(...cell,17)
    const first=depositSite(world)
    const second=depositSite(world,2)
    assert.equal(first.ok,true,first.reason)
    assert.equal(second.ok,true,second.reason)
    assert.equal(second.serial,2)
    assert.equal(second.role,'T011-0002')
    assert.equal(second.alias,'T010-0002')
    assert.equal(first.plan.key,second.plan.key)
    assert.notEqual(first.entity,second.entity)
    assert.notEqual(first.siteId,second.siteId)
    assert.notEqual(first.doorId,second.doorId)
    assert.notDeepEqual(first.address,second.address)
    assert.ok(dist(first.mount.stand,second.mount.stand)>3.6)
    assert.ok(dist(first.mount.center,second.mount.center)>3.6)
    assert.ok(Object.isFrozen(second.mount.stand))
    checkApproach(world,second)
    const account=checkDelivery(world,second,second.input)
    const tow=checkDelivery(world,second,second.aliasInput)
    assert.notEqual(account,tow)
    assert.notEqual(checkDelivery(world,first,first.input),account)
    if(prior.has(seed))assert.deepEqual(second,prior.get(seed))
    else prior.set(seed,second)
  }
  assert.notEqual(prior.get('0').entity,prior.get('00').entity)
})
