import test from 'node:test'
import assert from 'node:assert/strict'
import {enduranceSummary,intervalTiming} from '../tools/endurance.mjs'
const sample=i=>({
  frames:120*i,over50:i,over100:i,over250:0,maxGap:115,longTasks:i,taskMs:70*i
})
test('the session clock separates long frames across play, backup and menu phases',()=>{
  assert.deepEqual(intervalTiming(sample(1),sample(3)),{
    frames:240,over50:2,over100:2,over250:0,longTasks:2,taskMs:140
  })
  assert.throws(()=>intervalTiming(sample(3),sample(2)))
  assert.throws(()=>intervalTiming({},sample(2)))
})
test('the endurance report separates a rehearsal from an eight-hour trial and retains bad exits',()=>{
  const report={completed:false,elapsedMs:100,cycles:0,errors:[],network:[],samples:[],saves:[]}
  const usage={heap:100,embedder:10,backing:50,nodes:22,listeners:9,dedicated:0,urls:20,locked:false,
    ...Object.fromEntries(['workers','textures','bitmaps','buffers','programs','framebuffers','renderbuffers']
      .map(name=>[name,{live:name==='workers'?0:2}]))}
  for(let i=1;i<=12;i++)report.samples.push({phase:'menu',elapsedMs:i,usage:{...usage,heap:100+i,timing:sample(i)}})
  const short=enduranceSummary(report)
  assert.equal(short.eightHours,false)
  assert.equal(short.heap.first,101)
  assert.equal(short.heap.last,112)
  assert.equal(short.heap.firstMedian,103.5)
  assert.equal(short.heap.lastMedian,109.5)
  report.completed=true
  report.elapsedMs=8*3600*1000
  report.samples.at(-1).usage.dedicated=2
  report.saves.push({checkpointMs:46},{checkpointMs:415})
  report.errors.push('example')
  const full=enduranceSummary(report)
  assert.equal(full.eightHours,true)
  assert.equal(full.checkpointMs.max,415)
  assert.equal(full.checkpointMs.p95,415)
  assert.equal(full.workersAtMenu,2)
  assert.equal(full.errors,1)
  assert.equal(full.peakGap,115)
})
