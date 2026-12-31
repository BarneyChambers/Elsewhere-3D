import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {resolveRole as lookup} from '../Elsewhere/src/world-depth/resolve.js'
import {resolveRole} from '../Elsewhere/src/world-depth/id/contract.js'
import examples from '../Elsewhere/src/world-depth/id/examples.json' with {type:'json'}
import vectors from './role-identity/client.json' with {type:'json'}
import {seamResolveRole,visibilityResolveRole} from '../src/world-depth/id/client/index.js'
import {bindResolveRole} from '../src/world-depth/id/client/bind.js'
import {receiveResolveRole} from '../src/world-depth/id/client/receive.js'
import {presentResolveRole} from '../src/world-depth/id/client/present.js'
import {intentResolveRole} from '../src/world-depth/id/client/intent.js'
import {unavailableResolveRole} from '../src/world-depth/id/client/unavailable.js'
import {syncResolveRole} from '../src/world-depth/id/client/sync.js'
import {roleViews} from '../src/world-depth/id/client/secondary.js'

function exchange(row,consumer='worker') {
  const original=examples.records.find(r=>r.context.plan.seed===row.seed)
  const generator=original.context.pair.generator
  const {state,input,context:{plan}}=JSON.parse(JSON.stringify(original).replaceAll(generator,GENERATOR_ID))
  const world=new World(row.seed)
  const site=plan.bindings.find(b=>b.role===row.canonicalRole)
  const entry={id:site.siteId,worldRole:input.role}
  const context={world,plan,consumer,entry,requestId:row.requestId,generation:row.generation}
  return {state,input,context}
}

test('A-ID.B09 the installed provider handles startup, refresh and rejoin without a supplied answer',()=>{
  const keys=new Set()
  for(const {context:{plan:{seed}}} of examples.records){
    const {state,input,context}=exchange({...vectors[0],seed})
    const {plan}=context
    const before=structuredClone({state,input,plan})
    const results=[]
    for(const [generation,consumer] of ['atlas','worker','inspector','host'].entries()){
      const service={...context,world:new World(seed),consumer,generation,plan:structuredClone(plan),
        lookup:assert.fail,resolveRole:assert.fail,reply:{data:{ok:true}}}
      if(generation%2)service.plan.bindings.reverse()
      const answer=seamResolveRole(state,input,service)
      assert.ok(answer.ok,JSON.stringify(answer))
      assert.equal(answer.next,state)
      assert.deepEqual(answer.events,[])
      assert.equal(answer.delivery.context.generation,generation)
      assert.equal(answer.delivery.context.reply.data.receipt,answer.receipt)
      assert.equal(Object.hasOwn(answer.receipt,'index'),false)
      const canonical=seamResolveRole(state,{...input,role:answer.receipt.canonicalRole},
        {...service,entry:{id:answer.receipt.siteId}})
      assert.equal(canonical.receipt.entity,answer.receipt.entity)
      assert.notEqual(canonical.receipt.progressKey,answer.receipt.progressKey)
      results.push(answer.receipt)
    }
    for(const result of results)assert.deepEqual(result,results[0])
    keys.add(results[0].entity)
    assert.deepEqual({state,input,plan},before)
  }
  assert.equal(keys.size,2)
})

test('A-ID.B09 refuse absent or conflicting sources without replacing any accepted view',()=>{
  const {state,input,context}=exchange(vectors[0])
  const {plan}=context
  const bindings=plan.bindings.filter(row=>row.role!==input.role && !row.aliasOf)
  const accepted=roleViews(null,seamResolveRole(state,input,context),{resolveRole,lookup})
  assert.ok(accepted)
  for(const [patch,reason] of [
    [{world:null},'missing_provider'],
    [{plan:null},'missing_provider'],
    [{pair:{atlas:'stale'}},'version_conflict'],
    [{plan:{...plan,bindings:plan.bindings.filter(row=>row.aliasOf)}},'missing_required_role'],
    [{plan:{...plan,bindings:[...plan.bindings,{...bindings[0],role:'copy'}]}},'duplicate_binding']
  ]){
    const result=seamResolveRole(state,input,{...context,...patch})
    assert.equal(result.reason,reason)
    assert.equal(result.next,state)
    assert.deepEqual(result.events,[])
    assert.equal(roleViews(accepted,result,{resolveRole,lookup}),accepted)
  }
})

test('A-ID.B09 replay the eight client controls in ticket order against the installed generator',()=>{
  assert.deepEqual(vectors.map(r=>r.ticket),Array.from({length:8},(_,i)=>'A-ID.B0'+(i+1)))
  for(const row of vectors){
    const {state,input,context}=exchange(row)
    const answer=seamResolveRole(state,input,context)
    assert.equal(answer.ok,true)
    for(const field of ['role','canonicalRole','level','slot','at','siteId'])
      assert.deepEqual(answer.receipt[field],row[field],row.ticket+' '+field)
    const views=roleViews(null,answer,{lookup,resolveRole})
    const {entry,plan,world,requestId,generation}=context
    const active=Object.assign(Object.create(world),{roleSource:views.roleSource,worldPlan:plan})
    const source=views.roleSource.read(entry.id)
    const env={...source.context,world:active,entry,featureId:entry.id}
    switch(row.ticket){
      case 'A-ID.B01':assert.deepEqual(receiveResolveRole(state,input,env).receipt,answer.receipt);break
      case 'A-ID.B02':assert.deepEqual(bindResolveRole(active,entry).receipt,answer.receipt);break
      case 'A-ID.B03':assert.equal(presentResolveRole(state,input,env).presentation.alias,true);break
      case 'A-ID.B04':{
        const {reply,...service}=env
        const pending=intentResolveRole(state,input,service)
        assert.equal(intentResolveRole(state,input,{...env,previous:pending.receipt}).receipt.phase,'acknowledged')
        break
      }
      case 'A-ID.B05':assert.equal(unavailableResolveRole(state,input,env).view.success,true);break
      case 'A-ID.B06':{
        const checkpoint={input,requestId,generation,revision:state.revision,receipt:answer.receipt}
        assert.deepEqual(syncResolveRole(state,input,{...env,checkpoint}).receipt,answer.receipt)
        break
      }
      case 'A-ID.B07':assert.deepEqual(views.worker.binding,views.atlas.selection);break
      case 'A-ID.B08':{
        const value=visibilityResolveRole({planKey:state.planKey},input,{...env,acceptedState:state})
        assert.deepEqual(value.receipt,{planKey:state.planKey,schema:1,role:input.role,slot:input.slot})
      }
    }
  }
})
