import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {saveWorld,restoreWorld} from '../Elsewhere/src/saves.js'
import examples from '../src/world-depth/clock/examples.json' with {type:'json'}
import {advanceCalendar} from '../src/world-depth/clock/contract.js'
import {intentAdvanceCalendar as intent} from '../src/world-depth/clock/client/intent.js'
import {secondaryAdvanceCalendar as journal} from '../src/world-depth/clock/client/secondary.js'

const copy=value=>JSON.parse(JSON.stringify(value))
const reply=(state,context,command)=>copy({version:1,
  result:advanceCalendar(state,command.payload,{...context,command})})

function refused(state,result,reason,field){
  assert.equal(result.ok,false)
  assert.equal(result.next,state)
  assert.deepEqual(result.events,[])
  assert.equal(result.reason,reason)
  assert.equal(result.receipt.field,field)
  assert.equal('request' in result,false)
  assert.notEqual(result.send,true)
}

// Keep the resolved role and entity slot from the accepted exchange, scoped
// to this generated world. The caller supplies no preallocated command.
function bind(example,world){
  const {state,input,context:{command,...context}}=copy(example)
  const [previous,...identity]=JSON.parse(state.target)
  assert.equal(previous,state.planKey)
  state.planKey=context.binding.planKey=command.world=JSON.stringify([world.generatorId,world.seed,'world',1])
  state.target=context.binding.entity=command.target=JSON.stringify([state.planKey,...identity])
  return {state,input,command,context}
}

for(const example of examples.cases){
  test(example.state.session+' calendar keeps one pending command through reload and acknowledgement',async()=>{
    const world=new World(example.seed,{cacheScale:.06})
    const {state,input,command,context}=bind(example,world)
    refused(state,intent(state,example.negative.input,context),'negative_delta','input.tick')
    refused(state,intent(state,input,{...context,authority:'guest'}),'guest','context.authority')
    if(state.session==='offline'){
      refused(state,intent(state,{...input,paused:true},context),'paused','input.paused')
    }else assert.equal(input.paused,true)

    const issued=intent(state,input,context)
    assert.deepEqual(issued,{ok:true,events:[],reason:null,send:true,request:command})
    assert.notEqual(issued.request.payload,input)
    const pendingView=journal(state,issued)
    assert.equal(pendingView.ok,true)
    assert.equal(pendingView.value.revision,state.revision)
    assert.equal(pendingView.value.gameMs,state.gameMs)
    const first=reply(state,context,issued.request)
    const accepted=intent(state,input,context,issued.request,first)
    assert.deepEqual(accepted,first.result)
    assert.equal(accepted.next.gameMs-state.gameMs,60000)
    assert.equal(accepted.receipt.tick,600)
    assert.deepEqual(accepted.receipt.local,example.expected.receipt.local)
    assert.equal(accepted.events.filter(e=>e.subjects[1]==='boundary'&&e.gameMs===28860000).length,1)

    const nextInput={...input,tick:800,gameMs:28880000,events:['future']}
    const host={...context,admitted:200}
    const fresh=intent(accepted.next,nextInput,host)
    assert.equal(fresh.send,true)
    assert.deepEqual(fresh.request,{...command,id:'calendar-2',tick:600,revision:1,payload:nextInput})
    const checkpoint=await saveWorld(world,{progress:{state:accepted.next,pending:fresh.request}})
    // The owner produced a reply, then the client closed before publishing it.
    const packet=reply(accepted.next,host,fresh.request)
    const {world:reopened,progress}=await restoreWorld(checkpoint,{cacheScale:.06})
    const {state:prior,pending}=progress
    assert.equal(reopened.generatorId,world.generatorId)
    assert.equal(reopened.seed,example.seed)
    assert.deepEqual(prior.history,[{command,receipt:accepted.receipt}])
    assert.deepEqual(pending,fresh.request)
    const waiting=intent(prior,pending.payload,host,pending)
    assert.deepEqual(waiting,{...fresh,send:false})
    assert.notEqual(waiting.request,pending)
    refused(prior,intent(prior,nextInput,{...host,epoch:host.epoch+1},pending),'wrong_epoch','context.epoch')
    refused(prior,intent(prior,input,host,pending,packet),'request_pending','pending.payload')
    refused(prior,intent(prior,nextInput,host,{...pending,payload:input}),'request_pending','pending.payload')
    const changed={...pending,id:'calendar-3'}
    refused(prior,intent(prior,nextInput,host,changed,packet),'command_mismatch','pending.id')
    refused(prior,intent(prior,nextInput,host,pending,first),'result_mismatch','packet.result')
    assert.equal(await saveWorld(reopened,{progress}),checkpoint)

    const committed=intent(prior,pending.payload,host,pending,packet)
    assert.deepEqual(committed,packet.result)
    assert.equal(committed.next.revision,2)
    assert.equal(committed.next.gameMs,28880000)
    assert.deepEqual(committed.events.map(e=>e.subjects[1]),['future'])
    assert.equal(committed.receipt.commandId,pending.id)
    assert.equal(committed.receipt.grant.epoch,prior.epoch)
    assert.equal(await saveWorld(reopened,{progress}),checkpoint)

    const saved=await saveWorld(reopened,{progress:committed.next})
    const {progress:after}=await restoreWorld(saved,{cacheScale:.06})
    const latest=journal(prior,copy(committed))
    assert.equal(latest.ok,true)
    assert.equal(latest.value.commandId,pending.id)
    assert.equal(latest.value.revision,after.revision)
    assert.deepEqual(latest.value.settled,committed.receipt.settled)
    // A delayed success cannot move the visible journal back a revision.
    const late=journal(after,copy(accepted))
    assert.equal(late.ok,false)
    assert.equal(late.reason,'stale_revision')
    assert.deepEqual(late.value,latest.value)
    const altered=copy(committed)
    altered.next.history.at(-1).receipt.commandId='unrelated'
    assert.equal(journal(prior,altered).reason,'receipt_mismatch')
    for(const [request,scope,receipt] of [[pending,host,committed.receipt],[command,context,accepted.receipt]]){
      const retry=intent(after,request.payload,scope,request)
      assert.equal(retry.next,after)
      const duplicated=journal(after,copy(retry))
      assert.deepEqual(duplicated,latest)
      duplicated.value.settled.length=0
      assert.deepEqual(journal(after,copy(retry)),latest)
      assert.deepEqual(retry,{ok:true,next:after,events:[],reason:null,receipt})
      const replay=reply(after,scope,request)
      assert.deepEqual(retry,replay.result)
      assert.deepEqual(intent(after,request.payload,scope,request,replay),retry)
    }
    assert.equal(await saveWorld(reopened,{progress:after}),saved)
  })
}

test('a saved calendar continuation settles the last deadline without admitting another tick',async()=>{
  const example=examples.cases[0]
  const world=new World(example.seed,{cacheScale:.06})
  const {state,input,context}=bind(example,world)
  state.limit=2
  const {request}=intent(state,input,context)
  const page=intent(state,input,context,request,reply(state,context,request))
  assert.equal(page.next.gameMs,state.gameMs)
  assert.equal(page.next.tick,state.tick)
  const saved=await saveWorld(world,{progress:page.next})
  const {progress}=await restoreWorld(saved,{cacheScale:.06})
  const {resume}=progress.history[0].receipt
  const waiting=journal(state,copy(page))
  assert.equal(waiting.ok,true)
  assert.equal(waiting.value.gameMs,state.gameMs)
  assert.deepEqual(waiting.value.settled,page.receipt.settled)
  assert.equal(resume.admitted,0)
  const host={...context,admitted:resume.admitted}
  refused(progress,intent(progress,resume.input,context),'admission_mismatch','context.admitted')
  const follow=intent(progress,resume.input,host)
  assert.equal(follow.send,true)
  assert.equal(follow.request.id,resume.id)
  assert.equal(follow.request.revision,resume.revision)
  const packet=reply(progress,host,follow.request)
  const final=intent(progress,resume.input,host,follow.request,packet)
  assert.equal(final.next.epoch,state.epoch)
  assert.equal(final.next.tick,input.tick)
  assert.equal(final.next.gameMs,input.gameMs)
  assert.equal('pending' in final.next,false)
  const done=journal(progress,copy(final))
  assert.equal(done.ok,true)
  assert.equal(done.value.revision,final.next.revision)
  assert.equal(done.value.gameMs,input.gameMs)
  assert.deepEqual(done.value.settled,final.receipt.settled)
  assert.deepEqual(journal(final.next,copy(page)).value,done.value)
  assert.deepEqual([...page.events,...final.events].map(e=>e.subjects[1]),['a-depart','z-weather','boundary'])
})
