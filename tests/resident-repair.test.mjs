import test from 'node:test'
import assert from 'node:assert/strict'
import fixture from '../src/world-depth/life/examples.json' with {type:'json'}
import {chooseRoutine} from '../src/world-depth/life/contract.js'
import {repairChooseRoutine} from '../src/world-depth/life/owner/repair.js'

for(const [key,reason] of [['open','closed'],['usable','unusable_socket'],['legal','illegal_door']])
  test('a worker returns to the public fallback when the destination is '+reason,()=>{
    const {state,input,context}=structuredClone(fixture)
    const valid=repairChooseRoutine(state,input,context)
    assert.equal(valid.repair,null)
    state.places.find(p=>p.id===input.destination)[key]=false
    const before=structuredClone({state,input,context})
    const read=repairChooseRoutine(state,input,context)
    assert.equal(read.ok,true,read.reason)
    assert.deepEqual(read.repair,{rejected:input.destination,reason,replacement:input.fallback})
    assert.deepEqual(read.events,[])
    assert.deepEqual({state,input,context},before)
    const move=chooseRoutine(state,input,context)
    assert.equal(move.ok,true)
    assert.equal(move.receipt.place,input.fallback)
    assert.equal(move.events.length,1)
    const restored=JSON.parse(JSON.stringify(move.next))
    restored.places.find(p=>p.id===input.destination)[key]=true
    const retry=repairChooseRoutine(restored,input,context)
    assert.equal(retry.ok,true,retry.reason)
    assert.deepEqual(retry.repair,{...read.repair,reason:'unavailable'})
    assert.deepEqual(retry.events,[])
    assert.equal(retry.record.place,input.fallback)
    assert.deepEqual(chooseRoutine(restored,input,context).events,[])
    assert.equal(restored.history.length,1)
  })

import {diagnosticsChooseRoutine} from '../src/world-depth/life/owner/diagnostics.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'

// Project the public fixture onto the current Exploration rules, without
// presenting it as a migrated player file or a generated street.
for(const seed of ['0','00'])test('the closed shop explanation survives a later reopening on '+seed,()=>{
  const {state,input,context}=structuredClone(fixture)
  const key=JSON.stringify([GENERATOR_ID,seed,'world',1])
  state.planKey=context.command.world=context.clock.planKey=context.binding.planKey=key
  state.mode=context.mode=context.clock.mode='explore'
  context.clock.policy='exploration'
  state.places.find(p=>p.id===input.destination).open=false
  const result=diagnosticsChooseRoutine(state,input,context)
  assert.equal(result.ok,true,result.reason)
  const decision=result.diagnostics
  assert.equal(decision.chosen.place,input.fallback)
  assert.deepEqual(decision.rejected.find(r=>r.place===input.destination),
    {place:input.destination,reason:'closed'})
  const saved=JSON.parse(JSON.stringify(result.next))
  saved.places.find(p=>p.id===input.destination).open=true
  const prior=structuredClone(saved)
  const after=diagnosticsChooseRoutine(saved,input,context)
  assert.equal(after.ok,true,after.reason)
  assert.equal(after.next,saved)
  assert.deepEqual(after.diagnostics.rejected,decision.rejected)
  assert.deepEqual(after.diagnostics.chosen,decision.chosen)
  assert.deepEqual(after.events,[])
  assert.deepEqual(saved,prior)
})
