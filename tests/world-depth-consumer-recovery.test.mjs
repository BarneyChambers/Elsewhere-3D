import test from 'node:test'
import assert from 'node:assert/strict'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import chapters from '../src/world-depth/arc/examples.json' with {type:'json'}
import cash from '../src/world-depth/cash/examples.json' with {type:'json'}
import saves from '../src/world-depth/save/examples.json' with {type:'json'}
import clocks from '../src/world-depth/clock/examples.json' with {type:'json'}
import {moveChapter} from '../src/world-depth/arc/contract.js'
import {receiveMoveChapter} from '../src/world-depth/arc/client/receive.js'
import {postLedger} from '../src/world-depth/cash/contract.js'
import {receivePostLedger} from '../src/world-depth/cash/client/receive.js'
import {restoreLedger} from '../src/world-depth/save/contract.js'
import {receiveRestoreLedger} from '../src/world-depth/save/client/receive.js'
import {advanceCalendar} from '../src/world-depth/clock/contract.js'
import {unavailableAdvanceCalendar} from '../src/world-depth/clock/client/unavailable.js'

const wire=value=>JSON.parse(JSON.stringify(value))
function refused(result,state){
  assert.equal(result.ok,false)
  assert.equal(result.next,state)
  assert.deepEqual(result.events,[])
}
function trap(object,field){
  Object.defineProperty(object,field,{enumerable:true,get(){return assert.fail('read an accessor in an untrusted reply')}})
  return object
}

for(const [label,rows,owner,receive] of [
  ['chapter',[chapters.exchange],moveChapter,receiveMoveChapter],
  ['cash',[cash],postLedger,(s,i,c,result)=>receivePostLedger(s,i,c,wireBinding(c,result))],
  ['save',saves.cases,restoreLedger,receiveRestoreLedger]
]){
  for(const row of rows)test(label+' receives a detached reply and replays without effects in '+row.state.planKey,()=>{
    const {state,input,context}=wire(row)
    const first=owner(state,input,context)
    assert.equal(first.ok,true)
    const inbound=wire(first)
    const local=receive(state,input,context,inbound)
    assert.deepEqual(local,first)
    assert.notEqual(local.next,inbound.next)
    assert.notEqual(local.receipt,inbound.receipt)
    for(const key of ['next','events','receipt']){
      refused(receive(state,input,context,trap(wire(first),key)),state)
    }
    inbound.events.push({type:'invented'})
    inbound.next.unverified=true
    assert.deepEqual(local,first)
    refused(receive(state,input,context,inbound),state)
    const current=wire(local.next)
    const retry=wire(owner(current,input,context))
    const ack=receive(current,input,context,retry)
    assert.equal(ack.ok,true)
    assert.equal(ack.next,current)
    assert.deepEqual(ack.events,[])
    assert.deepEqual(ack.receipt,first.receipt)
    assert.deepEqual({state,input,context},{state:row.state,input:row.input,context:row.context})
  })
}

function wireBinding({pair,identity},result){
  return {...wire({pair,identity}),result}
}
test('an acknowledged reservation tolerates a delayed event once without making a second hold',()=>{
  const {state,input,context}=wire(cash)
  const packet=wireBinding(context,wire(postLedger(state,input,context)))
  const held=receivePostLedger(state,input,context,packet)
  assert.equal(held.ok,true)
  assert.equal(held.events.length,1)
  const retry=receivePostLedger(held.next,input,context,packet)
  assert.equal(retry.ok,true)
  assert.equal(retry.next,held.next)
  assert.deepEqual(retry.events,[])
  packet.result.events[0].revision++
  refused(receivePostLedger(held.next,input,context,packet),held.next)
  refused(receivePostLedger(state,input,context,trap(packet,'identity')),state)
})

for(const row of saves.cases)test('an earlier restore cannot roll back the active save for '+row.seed,()=>{
  const {state,input,context,follow}=wire(row)
  const first=receiveRestoreLedger(state,input,context)
  const second=receiveRestoreLedger(first.next,follow,context)
  assert.ok(first.ok&&second.ok)
  assert.notDeepEqual(second.next,first.next)
  const retained=wire(second.next)
  refused(receiveRestoreLedger(second.next,input,context,wire(first)),second.next)
  const ack=receiveRestoreLedger(second.next,input,context,wire(restoreLedger(second.next,input,context)))
  assert.equal(ack.ok,true)
  assert.equal(ack.next,second.next)
  assert.deepEqual(ack.events,[])
  assert.deepEqual(ack.next,retained)
})

for(const row of clocks.cases)test('refused calendar input releases controls and a reconnect posts no second delta for '+row.seed,()=>{
  const {seed,state,input,context}=wire(row)
  function frame(calendar){
    const packet={version:1,result:wire(advanceCalendar(calendar,input,context))}
    return {seed,calendar,mode:calendar.mode,clock:calendar.gameMs/60000,calendarFrame:{input,context,packet}}
  }
  const foreign=unavailableAdvanceCalendar(frame(state))
  refused(foreign,state)
  assert.equal(foreign.ui.action,'open_world')
  const planKey=JSON.stringify([GENERATOR_ID,seed,'world',1])
  const target=JSON.stringify([planKey,'entity',JSON.parse(state.target)[2],0])
  Object.assign(state,{planKey,target})
  Object.assign(context.binding,{planKey,entity:target})
  Object.assign(context.command,{world:planKey,target,payload:wire(input)})
  const initial=frame(state)
  const guest=unavailableAdvanceCalendar({...initial,serverReplica:true})
  refused(guest,state)
  assert.equal(guest.ui.action,'sync_host')
  assert.equal(guest.ui.inputLocked,false)
  assert.equal(guest.ui.preview,null)
  assert.equal(guest.deltaMs,0)
  const bad=frame(state)
  trap(bad.calendarFrame.packet,'result')
  const malformed=unavailableAdvanceCalendar(bad)
  refused(malformed,state)
  assert.equal(malformed.reason,'invalid_frame')
  const accepted=unavailableAdvanceCalendar(initial)
  assert.equal(accepted.ok,true,accepted.reason)
  assert.equal(accepted.fresh,true)
  const saved=wire(accepted.next)
  const again=unavailableAdvanceCalendar(frame(saved))
  assert.equal(again.ok,true,again.reason)
  assert.equal(again.fresh,false)
  assert.equal(again.deltaMs,0)
  assert.deepEqual(again.events,[])
  assert.equal(again.next,saved)
  assert.equal(again.ui.inputLocked,false)
  assert.equal(again.ui.preview,null)
  assert.equal(again.ui.status,saved.pending?'settling':'replayed')
})
