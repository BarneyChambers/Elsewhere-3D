import {strict as assert} from 'node:assert'
import test from 'node:test'
import {GraphicsProbe} from '../src/gpu-probe.js'
import {compareTrials,validateTrial} from '../tools/compare-timings.mjs'

function rig(){
  let now=10
  const events=[]
  const gl={CURRENT_QUERY:1,QUERY_RESULT_AVAILABLE:2,QUERY_RESULT:3,SYNC_GPU_COMMANDS_COMPLETE:4,
    ALREADY_SIGNALED:5,CONDITION_SATISFIED:6,WAIT_FAILED:7,TIMEOUT_EXPIRED:8,
    getExtension:()=>({GPU_DISJOINT_EXT:9,TIME_ELAPSED_EXT:10}),getQuery:()=>null,
    isContextLost:()=>!!gl.lost,createQuery:()=>({}),beginQuery:()=>events.push('begin'),
    endQuery:()=>events.push('end'),deleteQuery:()=>events.push('deleteQuery'),
    fenceSync:()=>({}),deleteSync:()=>events.push('deleteSync'),
    getParameter:()=>!!gl.disjoint,
    getQueryParameter:(query,key)=>{
      if(key===gl.QUERY_RESULT_AVAILABLE)return gl.ready
      assert.ok(gl.ready,'must never synchronously wait on a pending query')
      events.push('result')
      return 2635123
    },
    clientWaitSync:(sync,flags,timeout)=>{
      assert.equal(flags,0)
      assert.equal(timeout,0)
      return gl.ready?gl.ALREADY_SIGNALED:gl.TIMEOUT_EXPIRED
    }}
  const probe=new GraphicsProbe(gl,()=>now)
  const draw=()=>events.push('render')
  return {probe,gl,events,draw,tick:delta=>{now+=delta}}
}

test('GPU samples never wait and attach only to their original frame',()=>{
  const {probe,gl,events,draw,tick}=rig()
  const ticket=probe.draw(draw)
  tick(5)
  assert.equal(probe.draw(draw),undefined)
  assert.deepEqual(events,['begin','render','end','render'])
  gl.ready=true
  tick(4);probe.poll()
  assert.deepEqual(ticket,{gpu:'ready',gpuMs:2.635,completion:'ready',completionMs:9,submissionMs:0})
  assert.deepEqual(events.slice(-3),['result','deleteQuery','deleteSync'])
  assert.equal(probe.summary().outstanding,0)
})

test('first draw records submission separately from later completion observation',()=>{
  const {probe,gl,tick}=rig()
  const first=probe.draw(()=>tick(480))
  tick(25);gl.ready=true
  probe.poll()
  assert.equal(first.submissionMs,480)
  assert.equal(first.completionMs,25)
})

test('disjoint clocks discard pending timers but retain completion evidence',()=>{
  const {probe,gl,events,draw}=rig()
  const first=probe.draw(draw)
  for(let i=0;i<probe.stride-1;i++)probe.draw(draw)
  const second=probe.draw(draw)
  gl.ready=gl.disjoint=true
  probe.poll()
  assert.equal(probe.disjoint,1)
  assert.ok(!events.includes('result'))
  for(const report of [first,second]){
    assert.equal(report.gpu,'disjoint')
    assert.equal(report.gpuMs,undefined)
    assert.equal(report.completion,'ready')
  }
})

test('graphics loss, exceptions, bounded queries, timeouts and missing timers preserve rendering',()=>{
  const {probe,gl,events,draw,tick}=rig()
  const sample=probe.draw(draw)
  for(let i=0;i<100;i++)probe.draw(draw)
  assert.equal(probe.queue.length,16)
  assert.ok(probe.skipped>0)
  assert.equal(events.filter(e=>e==='render').length,101)
  tick(3010);probe.poll()
  assert.equal(sample.gpu,'expired')
  assert.equal(probe.queue.length,0)
  const failing=rig()
  assert.throws(()=>failing.probe.draw(()=>{throw Error('renderer')}),/renderer/)
  assert.deepEqual(failing.events,['begin','end','deleteQuery'])
  gl.getExtension=()=>null
  const unsupported=new GraphicsProbe(gl,()=>10)
  const missing=unsupported.draw(draw)
  gl.lost=true;unsupported.poll()
  assert.deepEqual(missing,{gpu:'unavailable',completion:'lost',submissionMs:0})
  assert.equal(unsupported.summary().outstanding,0)
})

function run(trial='one',gpu=false){
  const resolution='1280 × 720',quality='High'
  return {format:'elsewhere-timings/1',status:'Unattended',flags:[],trial,
    build:'b'.repeat(64),generator:'a'.repeat(64),mode:'horde',nonce:47,seed:'Ember-Field',
    environment:{browser:'Chrome/145',renderer:'GPU A',platform:'Linux',resolution,
      quality,fov:57,viewport:[1280,720],pixelRatio:1,profile:gpu?'gpu':'ordinary'},
    ...(gpu&&{graphics:{extension:true}}),frames:Array.from({length:1000},(_,i)=>({
      atMs:i*20,frameMs:20,quality,resolution,living:250,pursuing:250,submitted:128,inFrustum:90,
      ...(gpu&&i%4===0&&{graphics:{gpu:'ready',gpuMs:5}})}))}
}
test('comparisons reject duplicates, partial traces, changed scenes and silent hardware changes',()=>{
  const a=run(),b=run('two')
  assert.equal(compareTrials([a,b]).ordinary.medianFps,50)
  assert.throws(()=>compareTrials([a,a]),/duplicate/)
  for(const key of ['seed','mode','nonce','build','generator','environment']){
    assert.throws(()=>compareTrials([a,{...b,[key]:null}]))
  }
  for(const key of ['browser','renderer','platform','quality','resolution','viewport','fov','pixelRatio']){
    assert.throws(()=>compareTrials([a,{...b,environment:{...b.environment,[key]:'other'}}]))
  }
  for(const edit of [r=>r.frames.pop()&&r.frames.splice(80),r=>r.frames[90].pursuing--,
    r=>r.frames[10].atMs=0,r=>r.status='Interactive',r=>r.flags.push('Hidden tab')]){
    const r=run();edit(r)
    assert.throws(()=>validateTrial(r))
  }
  const gpu=run('three',true)
  assert.throws(()=>compareTrials([a,gpu]),/profile/)
  const byMode=compareTrials([a,gpu],{instrumentCost:true})
  assert.equal(byMode.fpsChangePercent,0)
  assert.equal(byMode.gpu.trials[0].gpuSamples,250)
  assert.equal(byMode.ordinary.trials[0].gpuSamples,0)
})

test('GPU profiling covers both phases of alternating reflection work',()=>{
  const {probe,gl,draw}=rig()
  gl.ready=true
  const counts=[0,0]
  for(let i=0;i<1200;i++)if(probe.draw(draw))counts[i%2]++
  assert.deepEqual(counts,[120,120])
})
