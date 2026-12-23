import test from 'node:test'
import assert from 'node:assert/strict'
import {assertNearReplay} from './mesh-replay.mjs'

const original={data:new Float32Array(64000),indices:new Uint16Array([0,2,1])}
const replay=value=>assertNearReplay({generate(...args){
  assert.deepEqual(args,[12,-34,0,'explore','near'])
  return value
}},12,-34,original)

test('near replay reports the sector and first different entry without dumping buffers',()=>{
  const copy=structuredClone(original)
  replay(copy)
  copy.indices[1]=9
  copy.data[62001]=19
  assert.throws(()=>replay(copy),{message:'Near sector (12, -34).data[62001] 19 expected 0'})
  copy.data[62001]=0
  assert.throws(()=>replay(copy),{message:'Near sector (12, -34).indices[1] 9 expected 2'})
})
test('near replay still checks missing, additional and differently typed fields',()=>{
  assert.throws(()=>replay(undefined),/missing replay/)
  assert.throws(()=>replay({data:original.data}),/indices missing/)
  assert.throws(()=>replay({...original,extra:true}),/extra missing/)
  assert.throws(()=>replay({...original,indices:new Uint16Array()}),/indices.length 0 expected 3/)
  assert.throws(()=>replay({...original,indices:new Uint32Array(original.indices)}),/indices type differs/)
})
