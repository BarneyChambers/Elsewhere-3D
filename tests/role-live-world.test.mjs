import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {World,GENERATOR_ID,saveWorld,restoreWorld} from '../Elsewhere/src/index.js'
import {resolveRole} from '../Elsewhere/src/world-depth/id/contract.js'
import {readResolveRole} from '../Elsewhere/src/world-depth/id/owner/read.js'
import {bindResolveRole} from '../src/world-depth/id/client/bind.js'
import {presentResolveRole} from '../src/world-depth/id/client/present.js'
import {intentResolveRole} from '../src/world-depth/id/client/intent.js'

const {records}=JSON.parse(readFileSync(new URL('../Elsewhere/src/world-depth/id/examples.json',import.meta.url)))
const clone=value=>JSON.parse(JSON.stringify(value))
const lookup=(plan,role)=>{
  const binding=plan.bindings.find(b=>b.role===role)
  const terminal=plan.bindings.find(b=>b.role===(binding.aliasOf??role))
  return {...terminal,role}
}

function active(record){
  const {state,input,context}=clone(record)
  const {plan,pair}=context
  pair.generator=GENERATOR_ID
  plan.key=state.planKey=input.planKey=JSON.stringify([GENERATOR_ID,plan.seed,'world',1])
  for(const row of plan.bindings)if(!row.aliasOf)
    row.id=JSON.stringify([plan.key,'entity',row.role,row.slot])
  input.entity=lookup(plan,input.role).id
  return {state,input,context}
}

function check(record,world,expectedField){
  const {state,input,context}=record
  const trace=clone(record)
  const initial={...context,lookup,resolveRole,generation:5,requestId:7}
  const reply={id:7,generation:5,data:clone(resolveRole(state,input,initial))}
  const trigger=options=>intentResolveRole(state,input,{...initial,...options})
  const pending=trigger({}).receipt
  const previous=trigger({previous:pending,reply}).receipt
  assert.equal(previous.phase,'acknowledged')
  assert.equal(presentResolveRole(state,input,{...initial,reply}).presentation.available,true)
  const matches=!expectedField
  const linked=Object.create(world)
  if(Object.hasOwn(world,'worldPlan'))linked.worldPlan=world.worldPlan
  linked.roleSource={read:featureId=>({featureId,state,input,context:{...initial,reply}})}
  const bind=()=>bindResolveRole(linked,{id:reply.data.receipt.siteId})
  if(matches)assert.deepEqual(bind().receipt,reply.data.receipt)
  else assert.throws(bind,e=>e.code==='version_conflict'&&e.field==='world.planKey')
  if(expectedField!=='context.world.worldPlan.key'){
    const owner=readResolveRole(state,input,{...initial,world})
    assert.equal(owner.ok,matches)
    if(!matches)assert.equal(owner.receipt.field,expectedField)
  }
  const unexpected=()=>assert.fail('foreign packet reached the provider')
  const live=matches?{world}:{world,resolveRole:unexpected,lookup:unexpected}
  const view=presentResolveRole(state,input,{...initial,...live,reply})
  const actions=[view,trigger(live),trigger({...live,previous:pending}),
    trigger({...live,previous:pending,reply}),trigger({...live,previous,action:'retry'})]
  for(const result of actions){
    assert.equal(result.ok,matches)
    assert.equal(result.next,state)
    assert.deepEqual(result.events,[])
    if(!matches){
      assert.equal(result.reason,'version_conflict')
      assert.equal(result.receipt.field,expectedField)
      assert.equal(result.receipt.recovery,'reload_matching_world')
    }
  }
  assert.equal(view.presentation.available,matches)
  if(matches){
    assert.equal(actions[2].receipt,pending)
    assert.deepEqual(actions[3].receipt,previous)
    assert.equal(actions[4].receipt,previous)
    assert.equal(trigger({...live,previous}).receipt.id,8)
  }
  assert.deepEqual(record,trace)
}

for(const [index,seed] of ['0','00'].entries()){
  test('live role requests remain bound after a world reset on '+JSON.stringify(seed),async()=>{
    const world=new World(seed,{cacheScale:.08})
    const request=active(records[index])
    const saved=await saveWorld(world,{progress:request})
    const restored=await restoreWorld(saved,{cacheScale:.08})
    restored.world.worldPlan=clone(request.context.plan)
    check(restored.progress,restored.world)
    const different=active(records[1-index])
    check(different,restored.world,'context.world.seed')
    if(records[index].context.pair.generator!==GENERATOR_ID)
      check(records[index],restored.world,'context.world.generatorId')
    const wrongPlan=Object.create(restored.world)
    wrongPlan.worldPlan=different.context.plan
    check(restored.progress,wrongPlan,'context.world.worldPlan.key')
    check(restored.progress,restored.world)
    assert.equal(await saveWorld(restored.world,{progress:restored.progress}),saved)
  })
}

for(const [index,seed] of ['0','00'].entries()){
  test('live manifest changes with an unchanged plan key on '+JSON.stringify(seed),()=>{
    const {state,input,context}=active(records[index])
    const initial={...context,lookup,resolveRole,generation:5,requestId:7}
    const reply={id:7,generation:5,data:clone(resolveRole(state,input,initial))}
    const trigger=options=>intentResolveRole(state,input,{...initial,...options})
    const pending=trigger({}).receipt
    const previous=trigger({previous:pending,reply}).receipt
    assert.equal(previous.phase,'acknowledged')
    const original=clone({state,input,reply,pending,previous})
    const world=new World(seed,{cacheScale:.08})
    const place=reply.data.receipt.siteId
    world.roleSource={read:featureId=>({featureId,state,input,context:{...initial,reply}})}
    const read=()=>bindResolveRole(world,{id:place})
    const operations=()=>[
      presentResolveRole(state,input,{...initial,reply,world}),
      trigger({world}),trigger({previous:pending,world}),
      trigger({previous:pending,reply,world}),trigger({previous,action:'retry',world})
    ]
    for(const change of [
      rows=>rows.splice(1,1),
      rows=>{rows[2].id=rows[1].id},
      rows=>{rows[1].siteId=records[1-index].context.plan.bindings[1].siteId},
      rows=>{rows[1].at[0]+=1}
    ]){
      world.worldPlan=clone(context.plan)
      change(world.worldPlan.bindings)
      assert.throws(read,err=>['binding_conflict','duplicate_binding','missing_required_role'].includes(err.code))
      const results=operations()
      assert.equal(results[0].presentation.available,false)
      for(const result of results){
        assert.equal(result.ok,false)
        assert.ok(['binding_conflict','duplicate_binding','missing_required_role'].includes(result.reason),result.reason)
        assert.equal(result.next,state)
        assert.deepEqual(result.events,[])
      }
      assert.deepEqual({state,input,reply,pending,previous},original)
    }
    world.worldPlan=clone(context.plan)
    world.worldPlan.bindings.reverse()
    assert.equal(read().id,place)
    const restored=operations()
    assert.ok(restored.every(result=>result.ok))
    assert.equal(restored[2].receipt,pending)
    assert.equal(restored[4].receipt,previous)
    assert.deepEqual({state,input,reply,pending,previous},original)
  })
}
