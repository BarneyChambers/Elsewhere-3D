import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {once} from 'node:events'
import {MessageChannel} from 'node:worker_threads'
import {World,GENERATOR_ID,saveWorld,restoreWorld} from '../Elsewhere/src/index.js'
import {resolveRole as lookupPlacement} from '../Elsewhere/src/world-depth/resolve.js'
import {resolveRole} from '../Elsewhere/src/world-depth/id/contract.js'
import {receiveResolveRole} from '../src/world-depth/id/client/receive.js'
import {bindResolveRole} from '../src/world-depth/id/client/bind.js'
import {intentResolveRole} from '../src/world-depth/id/client/intent.js'
import {presentResolveRole} from '../src/world-depth/id/client/present.js'

const {records:retained}=JSON.parse(readFileSync(new URL('../Elsewhere/src/world-depth/id/examples.json',import.meta.url)))
const clone=value=>JSON.parse(JSON.stringify(value))

// Historical v1 tuples stay in the exchange. Derive fresh test requests
// for this generator without rewriting a retained receipt or saved world.
const records=retained.map(source=>{
  const {state,input,context,expected}=clone(source)
  const {pair,plan}=context
  assert.deepEqual(JSON.parse(plan.key),[pair.generator,plan.seed,'world',1])
  const key=JSON.stringify([GENERATOR_ID,plan.seed,'world',1])
  const {receipt}=expected
  for(const row of plan.bindings)if(!row.aliasOf){
    assert.equal(row.id,JSON.stringify([plan.key,'entity',row.role,row.slot]))
    row.id=JSON.stringify([key,'entity',row.role,row.slot])
  }
  pair.generator=GENERATOR_ID
  plan.key=state.planKey=input.planKey=receipt.planKey=key
  input.entity=receipt.entity=plan.bindings.find(row=>row.role===receipt.canonicalRole).id
  receipt.progressKey=JSON.stringify([key,'progress',input.role,input.slot])
  expected.canonicalProgress=JSON.stringify([key,'progress',receipt.canonicalRole,input.slot])
  return {state,input,context,expected}
})

// Only the one-hop lookup uses the published example table. The actual atlas
// contract generates the reply before it crosses the message boundary.
function lookup(plan,role){
  const row=plan.bindings.find(b=>b.role===role)
  const target=plan.bindings.find(b=>b.role===(row?.aliasOf??role))
  return target?{...target,role}:null
}
function issue(i,generation=4,requestId=i,direct=false){
  const {state,input,context,expected}=clone(records[i])
  if(direct)input.role=expected.receipt.canonicalRole
  const data=resolveRole(state,input,{...context,lookup})
  assert(data.ok)
  if(!direct)assert.deepEqual(data.receipt,expected.receipt)
  return {state,input,context:{...context,requestId,generation,reply:{id:requestId,generation,data:clone(data)}}}
}
function show(request){
  const before=clone(request)
  const {state,input,context}=request
  const current={...context,lookup,resolveRole}
  const {presentation,...result}=presentResolveRole(state,input,current)
  assert.deepEqual(result,receiveResolveRole(state,input,current))
  assert.deepEqual(result.events,[])
  assert.equal(result.next,state)
  assert(Object.isFrozen(presentation))
  assert.deepEqual(request,before)
  return {...result,presentation}
}
function unavailable(request,reason,field){
  for(let i=0;i<2;i++){
    const {ok,receipt,presentation}=show(request)
    assert.equal(ok,false)
    assert.equal(receipt.field,field)
    const text=reason==='version_conflict'
      ?'World version conflict at '+field+'. Reload the matching world.'
      :'Role unavailable at '+field+' ('+reason+').'
    assert.deepEqual(presentation,{status:reason,available:false,text})
    assert.equal(Object.hasOwn(receipt,'at'),false)
  }
}

for(const [i,seed] of ['0','00'].entries()){
  test('present a selected role and resume on '+JSON.stringify(seed),async()=>{
    const world=new World(seed,{cacheScale:.08})
    const request=issue(i)
    const {state,input,context}=request
    const expected=records[i].expected.receipt
    assert.equal(expected.planKey,JSON.stringify([GENERATOR_ID,world.seed,'world',1]))
    const site=[[-64,-64,64,64],[64,-64,192,64]].flatMap(box=>world.query(box,18)).find(f=>f.id===expected.siteId)
    assert(site)
    assert.deepEqual([site.p[0][0],0,site.p[0][1]],expected.at)
    const saved=await saveWorld(world,{progress:request})
    const view=show(request)
    const linked=Object.create(world)
    linked.worldPlan=context.plan
    linked.roleSource={read:featureId=>({featureId,state,input,context:{...context,lookup,resolveRole}})}
    assert.deepEqual(bindResolveRole(linked,site).receipt,view.receipt)
    assert.deepEqual(view.receipt,expected)
    assert.deepEqual(view.presentation,{status:'resolved',available:true,units:'m',axes:'x east, y up, z south',
      alias:true,text:'T010-0001 → T011-0001 · '+site.id+' · ['+expected.at.join(', ')+'] m (y up) · level 0 · slot 0'})

    const direct=issue(i,4,i+2,true)
    const next=show(direct)
    assert.equal(next.presentation.alias,false)
    assert.equal(next.presentation.text,view.presentation.text.replace('T010-0001 → ',''))
    assert.equal(next.receipt.entity,view.receipt.entity)
    assert.notEqual(next.receipt.progressKey,view.receipt.progressKey)
    direct.context.reply=context.reply
    unavailable(direct,'stale_reply','reply.id')
    context.reply.data.receipt.at[0]++
    context.plan.bindings[1].at[1]--
    assert.deepEqual(view.receipt,expected)
    assert(Object.isFrozen(view.receipt.at))

    const restored=await restoreWorld(saved,{cacheScale:.08})
    assert.equal(restored.world.seed,seed)
    const pending=restored.progress
    pending.context.generation++
    unavailable(pending,'stale_reply','reply.generation')
    pending.context.reply=issue(i,pending.context.generation).context.reply
    assert.deepEqual(show(pending),view)
    assert.deepEqual(pending.state,state)
  })
}

test('outstanding messages cannot replace a new world using the same request number',async()=>{
  const {port1,port2}=new MessageChannel()
  try{
    const old=issue(0)
    const pending=once(port2,'message')
    port1.postMessage(old.context.reply)
    const fresh=issue(1,5,0)
    const active=show(fresh)
    const [late]=await pending
    const retry=clone(fresh)
    retry.context.reply=late
    unavailable(retry,'stale_reply','reply.generation')
    late.generation=5
    unavailable(retry,'version_conflict','reply.data.receipt.planKey')
    assert.deepEqual(show(fresh),active)
  }finally{
    port1.close()
    port2.close()
  }
})

test('refused role displays only the current reason and recovery',()=>{
  for(const [change,reason,field] of [
    [c=>{c.reply.data.receipt.schema=2},'version_conflict','reply.data.receipt.schema'],
    [c=>{c.plan.bindings[0].aliasOf='test-absent-target'},'missing_required_role','context.plan.bindings.T010-0001.aliasOf'],
    [c=>{c.plan.bindings[2].id=c.plan.bindings[1].id},'duplicate_binding','context.plan.bindings[2].id'],
    [c=>{c.reply.data.next.lastReceipt.role='other'},'invalid_reply','reply.data'],
    [c=>{c.reply.data.receipt.at[1]=1},'binding_conflict','reply.data.receipt.at']
  ]){
    const request=issue(0)
    change(request.context)
    unavailable(request,reason,field)
  }
})

for(const [i,seed] of ['0','00'].entries()){
  test('only a reply to the active request can acknowledge a role in '+seed,()=>{
    const {state,input,context}=issue(i,4,19)
    const {reply,...active}=context
    const before=clone({state,input,context})
    const intent=options=>intentResolveRole(state,input,{...active,resolveRole,lookup,...options})
    const start=intent({})
    assert.equal(start.ok,true,start.reason)
    const original=start.receipt
    assert.equal(original.phase,'pending')
    assert(Object.isFrozen(original.input))
    assert.equal(intent({previous:original}).receipt,original)
    const previous=clone(original)
    const later=intent({previous,reply:{...reply,generation:5}})
    assert.equal(later.reason,'stale_reply')
    assert.equal(later.next,state)
    assert.deepEqual(later.events,[])
    const accepted=intent({previous,reply})
    assert.equal(accepted.ok,true,accepted.reason)
    assert.equal(accepted.receipt.phase,'acknowledged')
    assert.deepEqual(accepted.receipt.result,show({state,input,context}).receipt)
    assert.equal(intent({previous:accepted.receipt,action:'retry'}).receipt,accepted.receipt)
    assert.equal(intent({previous:clone(accepted.receipt),generation:5,action:'retry'}).reason,'stale_reply')
    assert.equal(intent({previous:accepted.receipt}).receipt.id,20)
    assert.deepEqual(intent({previous,reply}).receipt,accepted.receipt)
    assert.deepEqual({state,input,context},before)
  })
}

test('retained role packets cannot acknowledge a different generator',()=>{
  for(const [i,old] of retained.entries()){
    const {state,input,context}=issue(i)
    const {pair,plan,requestId,generation}=context
    const original=resolveRole(old.state,old.input,{...old.context,lookup})
    assert.deepEqual(original.receipt,old.expected.receipt)
    if(pair.generator===old.context.pair.generator){
      assert.deepEqual(context.reply.data,original)
      continue
    }
    const previous=intentResolveRole(old.state,old.input,{...old.context,requestId,generation})
    const active={pair,plan,requestId,generation,lookup,resolveRole}
    const denied=intentResolveRole(state,input,{...active,previous:previous.receipt})
    assert.equal(denied.reason,'version_conflict')
    assert.equal(denied.receipt.field,'context.previous.input.planKey')
    assert.equal(denied.next,state)
    assert.deepEqual(denied.events,[])
    const stale={...context,reply:{...context.reply,data:clone(original)}}
    unavailable({state,input,context:stale},'version_conflict','reply.data.receipt.planKey')
    assert.equal(show({state,input,context}).presentation.available,true)
  }
})

test('terminal source is authoritative for an alias through acknowledge, retry and a refreshed plan',()=>{
  for(const row of records){
    const {state,input,context}=clone(row)
    const {plan}=context
    const [alias,terminal]=plan.bindings
    const source='official/'+plan.seed
    const other='other/'+plan.seed
    terminal.source=source
    alias.aliasOf='middle'
    plan.bindings.push({role:'middle',aliasOf:terminal.role,slot:5})
    const world=new World(plan.seed)
    const active={...context,world,generation:4,requestId:73,resolveRole,lookup:lookupPlacement}
    for(const query of [input,{...input,source}]){
      const send=patch=>intentResolveRole(state,query,{...active,...patch})
      const pending=send({})
      assert.equal(pending.ok,true)
      const data=resolveRole(state,query,active)
      assert.equal(data.receipt.source,source)
      const reply={id:73,generation:4,data:clone(data)}
      const ack=send({previous:pending.receipt,reply})
      assert.equal(ack.ok,true)
      assert.equal(ack.receipt.result.source,source)
      const retry=send({previous:clone(ack.receipt),action:'retry'})
      assert.deepEqual(retry,ack)
      const mixed=clone(reply)
      mixed.data.receipt.source=other
      const mismatch=send({previous:pending.receipt,reply:mixed})
      assert.equal(mismatch.ok,false)
      assert.deepEqual(mismatch.events,[])
      const refreshed=clone(plan)
      refreshed.bindings[1].source=other
      const live={generatorId:world.generatorId,seed:world.seed,worldPlan:refreshed}
      const stale=send({previous:ack.receipt,action:'retry',world:live})
      assert.equal(stale.reason,'binding_conflict')
      assert.equal(stale.next,state)
      assert.deepEqual(stale.events,[])
    }
    const wrong=intentResolveRole(state,{...input,source:other},active)
    assert.equal(wrong.reason,'binding_conflict')
    assert.equal(wrong.receipt.field,'input.source')
    const bad=clone(plan)
    bad.bindings.at(-1).source=other
    const conflict=intentResolveRole(state,input,{...active,plan:bad})
    assert.equal(conflict.reason,'duplicate_binding')
    assert.equal(conflict.receipt.field,'context.plan.bindings.middle.source')
    assert.deepEqual(conflict.events,[])
    assert.equal(conflict.next,state)
  }
})
