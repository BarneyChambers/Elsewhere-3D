import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {planRoute} from '../Elsewhere/src/routing.js'
import {resolveRole} from '../Elsewhere/src/world-depth/resolve.js'
import {readResolveRole} from '../Elsewhere/src/world-depth/id/owner/read.js'
import {saveWorld,restoreWorld} from '../Elsewhere/src/saves.js'
import {liveExample} from './survey-replay.mjs'
import prior from '../src/world-depth/arc/examples.json' with {type:'json'}
import {moveChapter} from '../src/world-depth/arc/contract.js'
import {schemaMoveChapter as submit} from '../src/world-depth/arc/owner/schema.js'

const examples=liveExample(prior)
const copy=x=>JSON.parse(JSON.stringify(x))
const options={cacheScale:.04}

function refused(state,result,reason,field){
  assert.equal(result.ok,false)
  assert.equal(result.reason,reason)
  assert.equal(result.receipt.field,field)
  assert.equal(result.next,state)
  assert.deepEqual(result.events,[])
}

test('chapter schema rejects every missing required field synchronously on the original exchange',()=>{
  const {state,input,context,expected,invalid}=copy(examples.exchange)
  const before=copy({state,input,context})
  assert.deepEqual(submit(state,input,context),expected)
  assert.deepEqual(submit(state,invalid.input,invalid.context),invalid.expected)
  const required=['household','lead','chapter','base','facts','paused']
  assert.deepEqual(Object.keys(submit.fields).filter(k=>submit.fields[k].required),required)
  for(const key of required){
    const incomplete=copy(input)
    delete incomplete[key]
    const original=copy(incomplete)
    refused(state,submit(state,incomplete,context),'missing_field','input.'+key)
    assert.deepEqual(incomplete,original)
  }
  assert.deepEqual({state,input,context},before)
})

// Resolve the destination again after restore. Both homes have a main door
// with a generated footway linked to the public walk between the two streets.
function destination(world,pair,role){
  const [x,z]=world.home.p
  const features=world.query([x-320,z-320,x+320,z+320],19)
  const byId=new Map(features.map(f=>[f.id,f]))
  const homes=[]
  for(const site of features){
    if(!['house','detached','apartments'].includes(site.tags.building)||!site.tags['addr:street'])continue
    const door=byId.get(site.id+'/door'),access=byId.get(site.id+'/access')
    if(door?.tags.entrance!=='main'||access?.tags.highway!=='footway')continue
    const [dx,dz]=door.p[0]
    homes.push({site,door,access,d:Math.hypot(dx-x,dz-z)})
  }
  homes.sort((a,b)=>a.d-b.d||a.site.id.localeCompare(b.site.id))
  const start=homes[0],end=homes.find(h=>h.d>110&&h.site.tags['addr:street']!==start.site.tags['addr:street'])
  for(const h of [start,end])assert.deepEqual(h.access.p.at(-1),h.door.p[0])
  const path=planRoute(world,start.access.p[0],end.access.p[0],{mode:'walk',maxSnap:4},'field')
  assert.ok(path?.metres>0&&path.snap.every(d=>d<.001))
  const key=JSON.stringify([world.generatorId,world.seed,'world',1])
  const entity=JSON.stringify([key,'entity',end.site.id,0])
  const [a,b]=end.door.p[0],at=[a,world.groundAt(a,b),b]
  const plan={key,seed:world.seed,version:1,bindings:[
    {role:end.site.id,id:entity,siteId:end.site.id,level:0,slot:0,at},
    {role,slot:0,aliasOf:end.site.id}]}
  const result=readResolveRole({planKey:key,revision:0},{planKey:key,schema:1,role,level:0,slot:0,entity},
    {world,plan,pair,lookup:resolveRole})
  assert.equal(result.ok,true)
  assert.deepEqual(result.receipt.at,at)
  return result.receipt
}

for(const {seed} of examples.worlds.slice(0,2)){
  test(seed+' retains a handed-over home and both journals across a lost switch response',async()=>{
    const {state,input,context}=copy(examples.exchange)
    const world=new World(seed,options)
    const binding=destination(world,context.pair,input.base)
    state.planKey=context.command.world=context.clock.planKey=binding.planKey
    context.route.binding=binding
    const unavailable={...context,route:{...context.route,binding:null}}
    const stopped=submit(state,input,unavailable)
    refused(state,stopped,'missing_destination','context.route.binding')
    assert.equal(stopped.receipt.publicReturn,state.publicReturn)
    const handover=submit(state,input,context)
    assert.deepEqual(handover,moveChapter(state,input,context))
    assert.deepEqual(handover.events.map(e=>e.kind),['handover','reward','scene'])
    assert.equal(handover.receipt.destination.siteId,binding.siteId)
    assert.deepEqual(handover.next.home,{...state.home,base:input.base})
    const step=examples.switch
    const pending={...context.command,id:step.id,revision:handover.next.revision,payload:step.input}
    const checkpoint=await saveWorld(world,{progress:{household:handover.next,pending}})
    const calculated=submit(handover.next,step.input,{...context,command:pending})

    const cold=await restoreWorld(checkpoint,options)
    const {household,pending:request}=cold.progress
    assert.deepEqual(household,handover.next)
    assert.deepEqual(request,pending)
    const restored=destination(cold.world,context.pair,input.base)
    assert.deepEqual(restored,binding)
    const blocked=submit(household,request.payload,{...unavailable,command:request})
    refused(household,blocked,'missing_destination','context.route.binding')
    assert.deepEqual(blocked.receipt.previous,handover.receipt)
    assert.equal(blocked.receipt.publicReturn,context.route.returnRole)
    const host={...context,route:{...context.route,binding:restored},command:request}
    const change=submit(household,request.payload,host)
    assert.deepEqual(change,calculated)
    assert.deepEqual(change.events.map(e=>e.kind),['switch'])
    assert.deepEqual(change.next.leads,state.leads)
    assert.deepEqual(change.next.home,handover.next.home)
    assert.deepEqual(change.next.changes,['home-transferred'])
    assert.deepEqual(change.receipt.resume,step.receipt.resume)
    assert.equal(change.next.lead,step.input.lead)
    const committed=copy(change.next)
    for(const [command,receipt] of [[context.command,handover.receipt],[request,change.receipt]]){
      const again=submit(committed,command.payload,{...host,command})
      assert.equal(again.next,committed)
      assert.deepEqual(again.receipt,receipt)
      assert.deepEqual(again.events,[])
    }
    assert.deepEqual(committed,change.next)
    assert.deepEqual(household,handover.next)
  })
}
