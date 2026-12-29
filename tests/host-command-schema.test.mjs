import test from 'node:test'
import assert from 'node:assert/strict'
import examples from '../src/world-depth/host/examples.json' with {type:'json'}
import {applyCommand} from '../src/world-depth/host/contract.js'
import {schemaApplyCommand} from '../src/world-depth/host/owner/schema.js'

const call=({state,input,context})=>schemaApplyCommand(state,input,context)

function unchanged(row,field,reason){
  const before=structuredClone(row)
  const result=call(row)
  assert.equal(result.ok,false)
  assert.equal(result.reason,reason)
  assert.equal(result.next,row.state)
  assert.deepEqual(result.events,[])
  assert.equal(result.receipt.field,field)
  assert.equal(result.receipt.recovery,'correct_request')
  assert.ok(Object.isFrozen(result.receipt))
  assert.deepEqual(call(row),result)
  assert.deepEqual(row,before)
}

for(const row of examples.cases){
  test('A-HOST.A01 reports the missing command or cargo field before any commit for '+row.seed,()=>{
    for(const nested of [false,true]){
      const keys=Object.keys(nested?row.input.payload:row.input)
      for(const name of keys){
        const sample=structuredClone(row)
        const record=nested?sample.input.payload:sample.input
        delete record[name]
        unchanged(sample,(nested?'input.payload.':'input.')+name,nested?'invalid_payload':'invalid_command')
      }
    }
    const double=structuredClone(row)
    delete double.input.actor
    delete double.input.id
    unchanged(double,'input.id','invalid_command')
    const surplus=structuredClone(row)
    surplus.input.extra=true
    unchanged(surplus,'input','invalid_command')
  })

  test('A-HOST.A01 leaves accessor values unread and reopens the same committed receipt for '+row.seed,()=>{
    for(const field of ['payload','count']){
      const sample=structuredClone(row)
      let reads=0
      const parent=field==='count'?sample.input.payload:sample.input
      Object.defineProperty(parent,field,{enumerable:true,get(){reads++;throw Error('unexpected read')}})
      const refusal=call(sample)
      assert.equal(reads,0)
      assert.equal(refusal.receipt.field,field==='count'?'input.payload':'input')
      assert.equal(refusal.next,sample.state)
      assert.deepEqual(refusal.events,[])
    }
    const sample=structuredClone(row)
    const accepted=call(sample)
    assert.equal(accepted.ok,true)
    assert.deepEqual(accepted,applyCommand(sample.state,sample.input,sample.context))
    assert.deepEqual(accepted.receipt,row.expected.receipt)
    assert.equal(accepted.events.length,1)
    const retry=JSON.parse(JSON.stringify({...sample,state:accepted.next}))
    retry.context.tick=26
    const replay=call(retry)
    assert.equal(replay.next,retry.state)
    assert.deepEqual(replay,{...accepted,events:[]})
    assert.deepEqual(sample,row)
  })
}
