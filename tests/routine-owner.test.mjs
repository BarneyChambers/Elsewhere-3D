import test from 'node:test'
import assert from 'node:assert/strict'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import calendar from '../src/world-depth/clock/examples.json' with {type:'json'}
import life from '../src/world-depth/life/examples.json' with {type:'json'}
import saves from '../src/world-depth/save/examples.json' with {type:'json'}
import {commitAdvanceCalendar} from '../src/world-depth/clock/owner/commit.js'
import {refuseAdvanceCalendar} from '../src/world-depth/clock/owner/refuse.js'
import {commitChooseRoutine} from '../src/world-depth/life/owner/commit.js'
import {refuseChooseRoutine} from '../src/world-depth/life/owner/refuse.js'
import {schemaRestoreLedger} from '../src/world-depth/save/owner/schema.js'

const reload=value=>JSON.parse(JSON.stringify(value))

for(const row of calendar.cases){
  test('the host commits one calendar page and reopens its receipt for '+JSON.stringify(row.seed),()=>{
    const {state,input,context,expected}=reload(row)
    const refused=refuseAdvanceCalendar(state,input,{...context,authority:'guest'})
    assert.equal(refused.next,state)
    assert.equal(refused.reason,'guest')
    assert.equal(refused.recovery,'request_host_advance')
    assert.deepEqual(refused.events,[])
    const commit=()=>commitAdvanceCalendar(state,input,context)
    const lost=commit()
    assert.equal(lost.ok,true)
    assert.deepEqual(lost.receipt,expected.receipt)
    assert.deepEqual(lost.events,expected.events)
    const confirmed=commit()
    assert.deepEqual(confirmed,lost)
    assert.equal(confirmed.receipt,confirmed.next.history.at(-1).receipt)
    assert.ok(Object.isFrozen(confirmed))
    const reopened=reload(confirmed.next)
    const again=commitAdvanceCalendar(reopened,input,context)
    assert.equal(again.next,reopened)
    assert.deepEqual(again.receipt,confirmed.receipt)
    assert.deepEqual(again.next.history,confirmed.next.history)
    assert.deepEqual({state,input,context},{state:row.state,input:row.input,context:row.context})
  })
}

for(const seed of ['0','00']){
  test('the resident journey and reservation survive a lost acknowledgement for '+JSON.stringify(seed),()=>{
    const {state,input,context}=reload(life)
    const world=JSON.stringify([GENERATOR_ID,seed,'world',1])
    const legacy=commitChooseRoutine(state,input,context)
    assert.equal(legacy.reason,'wrong_mode')
    assert.equal(legacy.next,state)
    const mode='explore',generation=7
    Object.assign(state,{planKey:world,mode,generation})
    Object.assign(context,{mode,generation})
    Object.assign(context.binding,{planKey:world,generation})
    Object.assign(context.clock,{planKey:world,mode,policy:'exploration'})
    context.command.world=world
    const start=reload(state)
    const no=refuseChooseRoutine(state,input,{...context,authority:'guest'})
    assert.equal(no.next,state)
    assert.equal(no.reason,'guest')
    assert.equal(no.receipt.category,'denied')
    assert.equal(no.receipt.recovery,'request_host')
    assert.deepEqual(no.events,[])
    const published=commitChooseRoutine(state,input,context)
    assert.equal(published.ok,true,published.reason)
    assert.notEqual(published.next.residents,state.residents)
    assert.notEqual(published.next.residents[0].memory,state.residents[0].memory)
    assert.equal(published.receipt.planKey,world)
    assert.equal(published.next.revision,life.expected.revision)
    const restored=reload(published.next)
    const retry=commitChooseRoutine(restored,input,context)
    assert.equal(retry.next,restored)
    assert.deepEqual(retry.receipt,published.receipt)
    assert.equal(retry.next.history.length,life.expected.retryCount)
    assert.deepEqual(retry.next.places,published.next.places)
    assert.deepEqual(state,start)
  })
}

for(const row of saves.cases){
  test('a missing save field cannot consume the recovery slot for '+JSON.stringify(row.seed),()=>{
    const {state,input,context,expected}=reload(row)
    for(const key of ['world','schema','seq','baseDigest','receipts','changes','lead']){
      const partial={...input}
      delete partial[key]
      const result=schemaRestoreLedger(state,partial,context)
      assert.equal(result.ok,false)
      assert.equal(result.next,state)
      assert.equal(result.receipt.field,'input.'+key)
      assert.deepEqual(result.events,[])
    }
    const accepted=schemaRestoreLedger(state,input,context)
    assert.equal(accepted.ok,true)
    assert.deepEqual(accepted.receipt,expected.receipt)
    assert.deepEqual(accepted.next.slots[0],state.slots[0])
    const reopened=reload(accepted.next)
    const retry=schemaRestoreLedger(reopened,input,context)
    assert.deepEqual(retry,accepted)
    assert.equal(retry.next.slots[1].receipts.length,expected.receiptCount)
    assert.deepEqual(state,row.state)
  })
}
