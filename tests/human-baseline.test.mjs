import {test} from 'node:test'
import assert from 'node:assert/strict'
import {measureWardrobe} from '../tools/human/benchmark.mjs'

test('wardrobe measurement exercises actual animated clothing and reports real buffer sizes',async()=>{
  const run=await measureWardrobe(3)
  assert.equal(run.samples,3)
  assert.equal(run.rig,'hiker')
  assert.ok(run.triangles>1000)
  assert.ok(run.buffers>=run.triangles*3*2)
  assert.ok(run.clips>=40)
  assert.ok(run.animationMs>0)
  assert.ok(run.buildMs.p95>=run.buildMs.median)
  assert.ok(run.identityBytes>0&&run.identityBytes<96)
})
