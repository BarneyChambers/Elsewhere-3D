import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {resolveRole} from '../Elsewhere/src/world-depth/resolve.js'
import {restoreWorld,saveWorld} from '../Elsewhere/src/saves.js'
import examples from '../src/world-depth/clock/examples.json' with {type:'json'}
import {advanceCalendar} from '../src/world-depth/clock/contract.js'
import {syncAdvanceCalendar as sync} from '../src/world-depth/clock/client/sync.js'

const copy=x=>JSON.parse(JSON.stringify(x))
const routes=['reload','unload','reconnect']
const options={cacheScale:.04}

// Re-resolve the lift from each newly generated world, including after a cold save.
// The command in the save never supplies its own authority or identity binding.
function binding(world){
  const features=world.cityLevels()
  const stop=features.find(f=>f.transit?.kind==='station')
  const lift=features.find(f=>f.stationId===stop.id&&f.transit?.kind==='lift'&&f.tags.wheelchair==='yes')
  const level=stop.stratum.level
  const landing=lift.transit.levels.find(p=>p.level===level)
  const transfer=features.find(f=>f.id===lift.id+'/'+level)
  assert.deepEqual(transfer.p[0],lift.p[0])
  assert.deepEqual(transfer.p.at(-1),landing.p)
  assert.equal(landing.y,stop.transit.platform)
  const key=JSON.stringify([world.generatorId,world.seed,'world',1])
  const id=JSON.stringify([key,'entity',stop.id,0])
  const at=[stop.p[0][0],landing.y,stop.p[0][1]]
  const plan={key,seed:world.seed,version:1,bindings:[
    {role:stop.id,siteId:stop.id,id,slot:0,level,at},
    {role:lift.id,slot:0,aliasOf:stop.id}]}
  const placed=resolveRole(plan,lift.id)
  assert.deepEqual(placed.at,at)
  assert.equal(placed.canonicalRole,stop.id)
  return {planKey:placed.planKey,role:placed.role,entity:placed.id,schema:1}
}

function refuse(state,result,reason,field){
  assert.equal(result.ok,false)
  assert.equal(result.reason,reason)
  assert.equal(result.receipt.field,field)
  assert.equal(result.next,state)
  assert.deepEqual(result.events,[])
  assert.ok(!Object.hasOwn(result,'display')&&!Object.hasOwn(result,'resume'))
}

for(const example of examples.cases){
  test(example.state.session+' restores a pending clock page and ignores a late acknowledgement',async()=>{
    const world=new World(example.seed,options)
    const {state,input,context}=copy(example)
    const identity=binding(world)
    const {planKey,role,entity:target}=identity
    Object.assign(state,{planKey,role,target,limit:2})
    context.binding=identity
    input.events=['z-weather','a-depart']
    Object.assign(context.command,{world:planKey,target,payload:input})
    const baseline=advanceCalendar(state,input,context)
    const page=sync(state,input,context,'unload')
    assert.equal(page.ok,true)
    assert.deepEqual(page.next,baseline.next)
    assert.deepEqual(page.receipt,baseline.receipt)
    assert.equal(page.display.status,'settling')
    assert.equal(page.next.gameMs,state.gameMs)
    assert.equal(page.next.tick,0)
    assert.deepEqual(page.events.map(e=>e.subjects[1]),['a-depart','z-weather'])
    const {resume}=page
    assert.equal(resume.admitted,0)
    assert.deepEqual(resume.input.events,['boundary'])
    const pending={...context.command,id:resume.id,revision:resume.revision,payload:resume.input}
    const checkpoint=await saveWorld(world,{progress:{clock:page.next,pending}})
    const host={...context,command:pending,admitted:resume.admitted}
    const calculated=sync(page.next,resume.input,host,'unload')

    // Drop the unpublished result and reopen the last durable page.
    const cold=await restoreWorld(checkpoint,options)
    const {clock,pending:request}=cold.progress
    const grant={...context,binding:binding(cold.world),command:request,admitted:0}
    assert.deepEqual(grant.binding,identity)
    assert.deepEqual(clock,page.next)
    assert.deepEqual(request,pending)
    const stale=sync(clock,input,context,'reload')
    assert.deepEqual(stale.resume,resume)
    assert.deepEqual(stale.events,[])
    const recovered=sync(clock,request.payload,grant,'reconnect')
    assert.deepEqual(recovered,calculated)
    assert.equal(recovered.resume,null)
    assert.equal(recovered.display.status,input.paused?'live_menu':'committed')
    assert.equal(recovered.display.deltaMs,60000)
    assert.equal(recovered.next.tick,600)
    assert.equal(recovered.next.gameMs,28860000)
    assert.deepEqual(recovered.receipt.local,example.expected.receipt.local)
    assert.deepEqual(recovered.events.map(e=>[e.subjects[1],e.gameMs]),[['boundary',28860000]])
    const saved=await saveWorld(cold.world,{progress:{clock:recovered.next}})
    const reopened=await restoreWorld(saved,options)
    const committed=reopened.progress.clock
    const renewed={...grant,binding:binding(reopened.world)}
    const before=copy(committed)
    for(const route of routes){
      const ack=sync(committed,request.payload,renewed,route)
      assert.deepEqual(ack.receipt,recovered.receipt)
      const old=sync(committed,input,{...context,binding:renewed.binding},route)
      assert.deepEqual(old.receipt,page.receipt)
      for(const reply of [old,ack]){
        assert.equal(reply.next,committed)
        assert.deepEqual(reply.events,[])
        assert.deepEqual(reply.display,recovered.display)
        assert.equal(reply.resume,null)
      }
    }
    const changed={...request.payload,gameMs:request.payload.gameMs+100}
    const collision={...renewed,command:{...request,payload:changed}}
    refuse(committed,sync(committed,changed,collision),'id_conflict','context.command.id')
    refuse(committed,sync(committed,request.payload,{...renewed,authority:'guest'}),'guest','context.authority')
    refuse(committed,sync(committed,request.payload,renewed,'other'),'invalid_route','route')
    assert.deepEqual(committed,before)
    assert.deepEqual(clock,page.next)
    assert.deepEqual(request,pending)
  })
}
