import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {resolveRole} from '../Elsewhere/src/world-depth/id/contract.js'
import {resolveRole as lookup} from '../Elsewhere/src/world-depth/resolve.js'
import {depositSite} from '../src/world-depth/id/client/deposit.js'
import {setResidency} from '../src/world-depth/stream/contract.js'
import {schemaSetResidency as request} from '../src/world-depth/stream/owner/schema.js'
import {receiveSetResidency as receive} from '../src/world-depth/stream/client/receive.js'
import {liveExample} from './survey-replay.mjs'
import recordedStream from '../src/world-depth/stream/examples.json' with {type:'json'}
import {gameFormat} from '../src/saves.js'
import {HALF,tile} from '../src/geo.js'
import {Space} from '../src/space.js'
import {Land,transferList} from '../src/tiles.js'
import {sectorGeometry} from '../src/sector-culling.js'

const examples=liveExample(recordedStream)
const copy=x=>JSON.parse(JSON.stringify(x))
function send(state,input,context,role=null){
  const data=request(state,input,context)
  const reply={id:17,generation:2,role,planKey:state.planKey,schema:1,data:copy(data)}
  return {...context,role,requestId:17,generation:2,reply}
}
function refused(actual,state,reason,field){
  assert.equal(actual.ok,false)
  assert.equal(actual.reason,reason)
  assert.equal(actual.receipt.field,field)
  assert.equal(actual.next,state)
  assert.deepEqual(actual.events,[])
}

test('A-STREAM.A01 accepts the six request fields without inherited data, coercion or property reads',()=>{
  const {state,input,context}=copy(examples.initial)
  const before=copy({state,input,context})
  assert.deepEqual(request(state,input,context),setResidency(state,input,context))
  for(const k of Object.keys(input)){
    const bad=copy(input)
    delete bad[k]
    refused(request(state,bad,context),state,'missing_field','input.'+k)
  }
  const noRead=()=>assert.fail('request getter executed')
  const trapped=(where,key)=>Object.defineProperty(where,key,{get:noRead,enumerable:true})
  for(const [patch,reason,path] of [
    [trapped({},'sector'),'invalid_sector','sector'],
    [{sector:[2147483648,0]},'invalid_sector','sector[0]'],
    [{sector:[0,-2147483649]},'invalid_sector','sector[1]'],
    [{bounds:[4,0,3,0]},'invalid_bounds','bounds'],
    [{bounds:[0,0,1,Infinity]},'invalid_bounds','bounds[3]'],
    [{bounds:trapped([0,0,1,1],0)},'invalid_bounds','bounds[0]'],
    [{lod:256},'invalid_lod','lod'],
    [{consumers:Object.assign(Array(3),{0:'west',2:'east'})},'invalid_id','consumers[1]'],
    [{consumers:['west','west']},'duplicate_consumer','consumers[1]'],
    [{consumers:Object.assign(['a'],{extra:'b'})},'invalid_consumers','consumers'],
    [{epoch:'5'},'invalid_epoch','epoch'],
    [{bytes:4294967296},'invalid_bytes','bytes'],
    [{other:true},'unknown_field','other']
  ]){
    const changed=Object.defineProperties(copy(input),Object.getOwnPropertyDescriptors(patch))
    refused(request(state,changed,context),state,reason,'input.'+path)
  }
  const inherited=Object.create(input)
  refused(request(state,inherited,context),state,'invalid_input','input')
  assert.deepEqual({state,input,context},before)
})

test('A-STREAM.B01 matches the complete reply before publishing a handle, counter or control',()=>{
  const {state,input,context,expected}=copy(examples.positive)
  const packet=send(state,input,context)
  const checked=receive(state,input,packet)
  assert.deepEqual(checked,expected)
  packet.reply.data.next.stream.active.collision='another'
  assert.deepEqual(checked,expected)
  const bad=(edit,reason,path)=>{
    const envelope=send(state,input,context)
    edit(envelope.reply)
    const result=receive(state,input,envelope)
    refused(result,state,reason,path)
    assert.equal(result.receipt.discard,undefined)
    return result.receipt
  }
  const version=bad(r=>r.schema=42,'version_conflict','reply.schema')
  assert.deepEqual(version,{field:'reply.schema',recovery:'reload_matching_world',supportedSchema:1,actualSchema:42})
  bad(r=>r.generation--,'stale_reply','reply.generation')
  bad(r=>r.id++,'stale_reply','reply.id')
  bad(r=>r.role='unassigned','role_conflict','reply.role')
  bad(r=>r.planKey+='x','world_conflict','reply.planKey')
  bad(r=>r.extra='x','invalid_reply','context.reply')
  bad(r=>Object.defineProperty(r,'data',{get:()=>assert.fail('getter ran')}),'invalid_reply','context.reply')
  for(const edit of [
    r=>r.data.next.stream.active.collision='other',
    r=>r.data.next.stream.visit.mainThreadStalls++,
    r=>r.data.next.stream.control=true,
    r=>r.data.events.reverse(),
    r=>delete r.data.events[1],
    r=>r.data.events[1].handle='another',
    r=>r.data.receipt.discard=['local'],
    r=>Object.defineProperty(r.data.events[0],'handle',{get:()=>assert.fail('getter ran')}),
    r=>r.data.next.stream[Symbol('hidden')]=1
  ])bad(edit,'result_mismatch','reply.data')
  assert.deepEqual(state,examples.positive.state)
})

function generated(seed){
  const world=new World(seed,{cacheScale:.08})
  const site=depositSite(world)
  assert.ok(site.ok,site.reason)
  const generator=world.generatorId
  const pair={game:gameFormat,atlas:generator,pin:generator,generator}
  const {plan,aliasInput}=site
  let state={planKey:plan.key,revision:0}
  const found=resolveRole(state,aliasInput,{pair,plan,lookup})
  assert.ok(found.ok,found.reason)
  const binding=found.receipt
  const sector=site.mount.center.map(tile)
  const data=new Land(world).generate(...sector,0,'explore','full')
  const [x,z]=data.origin,terminal=data.depositMachine
  assert.equal(terminal.id,binding.entity)
  const bounds=[x-HALF,z-HALF,x+HALF,z+HALF]
  const bytes=transferList(data).reduce((n,b)=>n+b.byteLength,0)
  const space=new Space()
  const allocated=new Map(),disposed=[]
  // These are renderer geometries created from the real mesh. Track their
  // disposal events without opening a canvas or requiring a graphics device.
  function create(id){
    const geo=sectorGeometry(structuredClone(data.base))
    assert.ok(geo.attributes.position.count>0)
    geo.addEventListener('dispose',()=>disposed.push(id))
    allocated.set(id,geo)
  }
  const both=['west','east']
  const input={sector,bounds,lod:0,consumers:both,epoch:5,bytes}
  const current=()=>space.insideObstacle(terminal.p,terminal.y,1.68)
  function step(phase,id,values={},changes={}){
    const ctx={pair,seed,id,payer:'host',target:sector,phase,expectedRevision:state.revision,...values}
    const row={...input,...changes}
    const sent=send(state,row,ctx,site.alias)
    const result=receive(state,row,sent)
    assert.deepEqual(result,sent.reply.data)
    for(const event of result.events){
      if(event.type==='bind'){
        assert.ok(allocated.has(event.handle))
        space.add(data)
      }else if(event.type==='dispose'){
        allocated.get(event.handle).dispose()
        if(!result.next.stream.active)space.remove(data.key)
      }
    }
    for(const h of result.receipt.discard??[])allocated.get(h).dispose()
    state=result.next
    return result
  }
  const fresh=(handle,frame=true,ground=true)=>({plan,binding,frame,ground,handle})
  create('base')
  const opened=step('ready','enter',fresh('base'))
  assert.ok(opened.ok&&state.stream.control)
  assert.equal(state.stream.resources,1)
  // The harbour may share this sector with the bound deposit terminal.
  const machines=data.depositMachines??[terminal]
  function checkMachines(){
    assert.ok(space.depositMachines.has(terminal))
    assert.equal(space.depositMachines.size,machines.length)
    assert.equal(new Set(machines.map(machine=>machine.id)).size,machines.length)
    for(const machine of machines)assert.ok(space.depositMachines.has(machine))
  }
  checkMachines()
  assert.ok(current())
  create('late')
  const late=step('ready','old',fresh('late'),{epoch:4})
  refused(late,state,'stale_epoch','input.epoch')
  assert.deepEqual(disposed,['late'])
  assert.ok(current())
  const left=step('retain','leave-west',{skippedInteractive:1,mainThreadStalls:2},{consumers:['east']})
  assert.ok(left.ok&&state.stream.resources===1)
  const blocked=step('release','still-watching',{}, {consumers:['east']})
  refused(blocked,state,'sector_in_use','input.consumers')
  const loss=step('lost','graphics',{}, {consumers:['east']})
  assert.deepEqual(loss.events.map(e=>e.type),['invalidateView'])
  assert.ok(!state.stream.control&&current())
  state=copy(state)
  const pending=step('request','next',{}, {epoch:6,consumers:['east']})
  assert.ok(pending.ok&&!state.stream.control&&current())
  assert.equal(state.stream.active.collision,'base')
  assert.equal(state.stream.visit.retainedObjects,1)
  assert.equal(state.stream.visit.cacheBytes,bytes)
  create('replacement')
  const rebuilt=step('ready','rebuild',fresh('replacement',true,false),{epoch:6,consumers:['east']})
  assert.deepEqual(rebuilt.events.map(e=>[e.type,e.handle]),[['bind','replacement'],['dispose','base']])
  assert.ok(current()&&!state.stream.control)
  const waiting=step('present','ground',{frame:false,ground:true},{epoch:6})
  assert.ok(waiting.ok&&!state.stream.control&&current())
  const shown=step('present','frame',{frame:true,ground:true},{epoch:6})
  assert.ok(shown.ok&&state.stream.control&&current())
  checkMachines()
  assert.equal(state.stream.active.collision,'replacement')
  assert.equal(state.stream.visit.mainThreadStalls,2)
  assert.equal(state.stream.visit.skippedInteractive,1)
  const exit={epoch:6,consumers:[]}
  assert.ok(step('retain','approach',{approaches:['door']},exit).ok)
  refused(step('release','busy',{interactions:['terminal']},exit),state,'sector_in_use','context.interactions')
  assert.ok(current())
  const prior=state
  const released=step('release','exit',{},exit)
  assert.ok(released.ok&&!state.stream.control)
  assert.equal(space.sectors.size,0)
  assert.equal(space.depositMachines.size,0)
  assert.equal(state.stream.resources,0)
  assert.equal(state.stream.visit.retainedObjects,0)
  const retry=step('release','exit',{expectedRevision:prior.revision},exit)
  assert.ok(retry.ok)
  assert.deepEqual(retry.events,[])
  assert.deepEqual(disposed,['late','base','replacement'])
  return {seed,entity:site.entity,bytes,disposed,revision:state.revision}
}

test('two observers share one terminal, discard a late mesh and keep real collision through graphics loss',()=>{
  const a=generated('0'),b=generated('00')
  assert.notEqual(a.entity,b.entity)
  console.log('SECTOR_RESTORE',JSON.stringify([a,b]))
})
