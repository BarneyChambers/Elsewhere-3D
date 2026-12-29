import test from 'node:test'
import {receiveCaptureRun} from '../tools/world-depth/lab/client/receive.js'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {readCaptureRun} from '../tools/world-depth/lab/owner/read.js'
import {captureRun} from '../tools/world-depth/lab/contract.js'

// Each endpoint decodes the same immutable source. The fixture's 20 deliberately
// slow frames describe an inert script, never a physical lab measurement.
const bytes=readFileSync(new URL('../tools/world-depth/lab/examples.json',import.meta.url),'utf8')
const read=()=>JSON.parse(bytes)
const reload=x=>JSON.parse(JSON.stringify(x))
const run=({state,input,context})=>captureRun(state,input,context)
const expected=({state,expected:e})=>({ok:true,next:{...state,...e.changes},events:e.events,reason:null,receipt:e.receipt})

function checkReplay(seed,message){
  const record=read().cases.find(x=>x.seed===seed)
  assert.deepEqual(message,expected(record))
  const {command,receipt}=message.next.runs[0]
  const {samples,settings}=command.payload
  const history=[]
  for(let tick=settings.window.firstTick;tick<settings.window.endTick;tick++){
    for(const edge of settings.trace)if(edge.tick===tick)history.push(edge)
  }
  assert.deepEqual(history,receipt.actionHistory)
  assert.deepEqual(samples.flatMap(s=>s.actions),history.map(e=>e.seq))
  assert.equal(receipt.activeSeconds,10)
  assert.equal(Object.hasOwn(receipt,'failure'),false)
  assert.equal(Object.hasOwn(receipt,'previous'),false)
}

function checkProfile(seed,message){
  const record=read().cases.find(x=>x.seed===seed)
  assert.deepEqual(message.next,{...record.state,...record.expected.changes})
  const {receipt,command}=message.next.runs[0]
  const {samples}=command.payload
  const outcomes=rows=>rows.map(s=>[s.arrival,s.actions,s.omissions])
  assert.deepEqual(outcomes(samples),outcomes(record.input.samples))
  assert.deepEqual(samples.map(s=>s.memoryBytes),record.input.samples.map(s=>s.memoryBytes))
  assert.equal(receipt.frameCount,samples.reduce((n,s)=>n+s.frameUs.length,0))
  assert.equal(samples.reduce((n,s)=>n+s.activeUs,0),10000000)
  assert.deepEqual(samples.map(s=>[s.setupUs,s.loadingUs]),[[12000,34000],[0,0]])
}

function exercise(record){
  const {seed,state,input,context,expected:e}=record
  const before=reload(record)
  const planKey=JSON.stringify([input.pair.generator,seed,'world',1])
  assert.equal(context.command.world,planKey)
  assert.equal(input.samples[0].firstFrame,0)
  assert.equal(input.settings.trace[0].tick,0)
  const preview=run({...record,context:{...context,phase:'inspect'}})
  const inspection=readCaptureRun(state,input,context)
  assert.deepEqual(inspection,{ok:true,input,events:[],reason:null,receipt:e.receipt})
  assert.notEqual(inspection.input.samples,input.samples)
  assert.ok(Object.isFrozen(inspection.input.samples[0]))
  assert.deepEqual(preview,{ok:true,next:state,events:[],reason:null,receipt:e.receipt})

  // Lose the calculation before publication and resume from the unchanged snapshot.
  const discarded=run(record)
  assert.deepEqual(record,before)
  const first=run(reload(before))
  assert.deepEqual(first,discarded)
  assert.deepEqual(first,expected(record))
  assert.deepEqual(reload(first),first)
  assert.ok(Object.isFrozen(first.receipt))
  for(const check of [checkReplay,checkProfile]){
    const reader=reload(first)
    check(seed,reader)
    const reconnect=reload(record)
    reconnect.state=reader.next
    reconnect.context.command.tick++
    const again=run(reconnect)
    assert.deepEqual(again,{...first,events:[]})
    assert.equal(again.next.runs.length,e.receiptCount)
    assert.deepEqual(reader,first)
  }
  return first
}

test('the host and both readers recover one history across interruption, retry and reverse load order',()=>{
  const [a,b]=read().cases
  assert.deepEqual([a.seed,b.seed],['0','00'])
  assert.equal(a.state.revision,0)
  assert.equal(a.state.epoch,0)
  assert.notEqual(a.state.planKey,b.state.planKey)
  const forward=[a,b].map(exercise)
  assert.deepEqual(read().cases.reverse().map(exercise),forward.slice().reverse())
})

test('missing frame counters preserve a precise failure log and grant mismatches publish no events',()=>{
  for(const original of read().cases){
    const {expected:e}=original
    const bad=reload(original)
    delete bad.input.samples[1].frameCount
    // The host binds exactly the one-field input mutation as its payload.
    bad.context.command.payload=reload(bad.input)
    const before=reload(bad)
    const refusal=run(bad)
    assert.deepEqual(refusal,{ok:false,next:bad.state,events:[],reason:'missing_counter',receipt:e.missingCounter})
    assert.deepEqual(run(reload(before)),refusal)
    assert.deepEqual(bad,before)
    const log=reload(refusal.receipt.failure)
    assert.equal(log.field,'input.samples.1.frameCount')
    assert.equal(Object.hasOwn(log,'save'),false)
    assert.deepEqual(log.bundle,bad.input)
    assert.equal(log.bundle.samples[0].frameUs[0],950000)
    const accepted=run(original)
    assert.deepEqual(accepted,expected(original))
    assert.equal(accepted.next.runs[0].command.payer,original.state.payer)
    const wrongPayer=reload(original)
    wrongPayer.context.command.payer='foreign'
    assert.equal(run(wrongPayer).reason,'wrong_payer')
    wrongPayer.state=reload(accepted.next)
    const retry=run(wrongPayer)
    assert.equal(retry.reason,'wrong_payer')
    assert.deepEqual(retry.next,accepted.next)
    assert.deepEqual(retry.receipt.previous,accepted.receipt)
    for(const {field,value,reason} of e.mutations){
      const replay=reload(original)
      replay.state=reload(accepted.next)
      replay.context[field]=value
      const rejected=run(replay)
      assert.equal(rejected.reason,reason)
      assert.equal(rejected.ok,false)
      assert.deepEqual(rejected.events,[])
      assert.deepEqual(rejected.next,accepted.next)
      assert.deepEqual(rejected.receipt.previous,accepted.receipt)
    }
  }
})

test('comparison requires a matching manifest, and slow frames survive a faster repeat',()=>{
  const discrete=entry=>entry.command.payload.samples.map(s=>[s.actions,s.arrival,s.omissions])
  for(const original of read().cases){
    const absent=reload(original)
    delete absent.state.manifest
    assert.equal(run(absent).reason,'missing_manifest')
    const first=run(original)
    const repeat=reload(original)
    repeat.state=reload(first.next)
    repeat.context.command.id+='-repeat'
    assert.equal(run(repeat).reason,'stale_revision')
    repeat.context.command.revision=first.next.revision
    const drift=reload(repeat)
    drift.input.settings.hardware.driver='different-build'
    drift.context.command.payload=reload(drift.input)
    const rejected=run(drift)
    assert.equal(rejected.reason,'config_drift')
    assert.equal(rejected.receipt.usable,false)
    assert.equal(rejected.receipt.field,'input.settings')
    assert.deepEqual(rejected.receipt.previous,first.receipt)
    assert.deepEqual(rejected.next,first.next)
    assert.deepEqual(rejected.events,[])

    repeat.input.samples[0].frameUs=Array(10).fill(500000)
    repeat.context.command.payload=reload(repeat.input)
    const conflict=reload(repeat)
    conflict.context.command.id=original.context.command.id
    conflict.context.command.revision=original.context.command.revision
    assert.equal(run(conflict).reason,'id_conflict')
    const second=run(repeat)
    assert.equal(second.ok,true)
    const [slow,fast]=second.next.runs
    assert.deepEqual(discrete(slow),discrete(fast))
    assert.deepEqual(slow.receipt.actionHistory,fast.receipt.actionHistory)
    assert.notEqual(slow.receipt.measurementKey,fast.receipt.measurementKey)
    for (const [index,source] of [[0,fast],[1,slow]]) {
      const replaced=reload(second.next)
      const command=replaced.runs[index].command
      command.payload.samples[0].frameUs=reload(source.command.payload.samples[0].frameUs)
      const snapshot=reload(replaced)
      const refusal=captureRun(replaced,reload(command.payload),{...original.context,command:reload(command)})
      assert.equal(refusal.reason,'invalid_receipt')
      assert.equal(refusal.receipt.usable,false)
      assert.deepEqual(refusal.events,[])
      assert.deepEqual(refusal.next,snapshot)
    }
    assert.deepEqual(slow.command.payload.settings,fast.command.payload.settings)
    assert.deepEqual(slow,first.next.runs[0])
    assert.equal(slow.command.payload.samples[0].frameUs[0],950000)
    assert.equal(fast.command.payload.samples[0].frameUs[0],500000)
    assert.deepEqual(run({...original,state:reload(second.next)}),{...first,next:second.next,events:[]})
  }
})

test('clean regressions and warm holdouts preserve controls and non-exploration clocks',()=>{
  const {cases,legacy}=read()
  const profiles=cases.map(({input:{tier,settings:s}})=>[tier,s.session,s.profile,s.cohort,s.controls[0].binding])
  assert.deepEqual(profiles,[['L','offline','clean','regression','KeyW'],['R','trusted-host','warm','holdout','ArrowUp']])
  for(const {mode,firstUs,activeSeconds} of legacy){
    const record=reload(cases[0])
    record.input.settings.mode=mode
    record.state.manifest.settings.mode=mode
    record.input.samples[0].activeUs=firstUs
    record.input.samples[0].frameUs=Array(10).fill(firstUs/10)
    record.context.command.payload=reload(record.input)
    const result=run(record)
    assert.equal(result.ok,true)
    assert.equal(result.receipt.activeSeconds,activeSeconds)
    assert.deepEqual(result.next.runs[0].command.payload,record.input)
  }
})

test('seed code units survive transport without numeric conversion, trimming or normalisation',()=>{
  const seeds=['0','00','\u00e9','e\u0301','\u{1f332}'.repeat(40)]
  const keys=seeds.map(seed=>{
    const record=read().cases[0]
    const {state,input,context}=record
    const key=JSON.stringify([input.pair.generator,seed,'world',1])
    state.planKey=context.planKey=context.command.world=key
    state.manifest.seed=input.seed=context.command.payload.seed=seed
    const captured=run(reload(record))
    assert.equal(captured.ok,true)
    assert.equal(JSON.parse(captured.receipt.planKey)[1],seed)
    assert.equal(reload(captured.next).runs[0].command.payload.seed,seed)
    return captured.receipt.planKey
  })
  assert.equal(new Set(keys).size,seeds.length)
  for(const seed of [' ','0 ','\n0',seeds.at(-1)+'x']){
    const record=read().cases[0]
    record.input.seed=record.context.command.payload.seed=seed
    assert.equal(run(record).reason,'invalid_seed')
  }
})

test('an identically damaged archive and retry cannot validate one another',()=>{
  for(const original of read().cases){
    const accepted=run(original)
    const broken=reload(original)
    broken.state=reload(accepted.next)
    delete broken.state.runs[0].command.payload.samples[1].frameCount
    broken.context.command=reload(broken.state.runs[0].command)
    broken.input=reload(broken.context.command.payload)
    const before=reload(broken)
    const refused=run(broken)
    assert.equal(refused.ok,false)
    assert.equal(refused.reason,'missing_counter')
    assert.equal(refused.receipt.usable,false)
    assert.equal(refused.receipt.previous,null)
    assert.deepEqual(refused.receipt.failure.bundle,broken.input)
    assert.deepEqual(refused.events,[])
    assert.deepEqual(refused.next,before.state)
    assert.deepEqual(broken,before)
    const forged=reload(original)
    forged.state=reload(accepted.next)
    forged.state.runs[0].receipt.activeSeconds++
    assert.equal(run(forged).reason,'invalid_receipt')
    assert.deepEqual(run({...original,state:reload(accepted.next)}),{...accepted,events:[]})
  }
})

test('changing every recorded viewport leaves an incompatible archived receipt',()=>{
  for(const original of read().cases){
    const first=run(original)
    assert.equal(first.ok,true)
    const row=reload(original)
    row.state=reload(first.next)
    const width=row.state.manifest.settings.viewport[0]+1
    row.state.manifest.settings.viewport[0]=width
    row.state.runs[0].command.payload.settings.viewport[0]=width
    row.context.command=reload(row.state.runs[0].command)
    row.input=reload(row.context.command.payload)
    const before=reload(row)
    const rejected=run(row)
    assert.equal(rejected.ok,false)
    assert.equal(rejected.reason,'invalid_receipt')
    assert.equal(rejected.receipt.field,'state.runs.0.receipt')
    assert.equal(rejected.receipt.usable,false)
    assert.equal(rejected.receipt.previous,null)
    assert.deepEqual(rejected.events,[])
    assert.deepEqual(rejected.next,before.state)
    assert.deepEqual(rejected.next.runs[0].receipt,first.receipt)
    assert.deepEqual(run(reload(row)),rejected)
    assert.deepEqual(row,before)
    assert.deepEqual(run({...original,state:reload(first.next)}),{...first,events:[]})
    const legal=reload(original)
    legal.state.manifest.settings.viewport[0]=width
    legal.input.settings.viewport[0]=width
    legal.context.command.payload=reload(legal.input)
    const recaptured=run(legal)
    assert.equal(recaptured.ok,true)
    assert.equal(recaptured.receipt.measurementKey,first.receipt.measurementKey)
    assert.notEqual(recaptured.receipt.runKey,first.receipt.runKey)
  }
})

test('an interrupted lab capture cannot publish forged, stale or cross-world history',()=>{
  for(const seed of ['0','00']){
    const sample=read().cases.find(row=>row.seed===seed)
    const {state,input,context}=sample
    const result=run(sample)
    assert.equal(result.ok,true,result.reason)
    const reply={id:17,schema:1,planKey:context.planKey,role:input.route,generation:4,data:reload(result)}
    const request={...context,requestId:reply.id,generation:reply.generation,role:reply.role}
    const receive=(packet,from=state)=>receiveCaptureRun(from,input,{...request,reply:packet})
    const previous=JSON.stringify(sample)
    const accepted=receive(reload(reply))
    assert.deepEqual(accepted,result)
    assert.notEqual(accepted.receipt,reply.data.receipt)
    const saved=reload(accepted.next)
    const retry=receive(reload(reply),saved)
    assert.equal(retry.ok,true,retry.reason)
    assert.equal(retry.next,saved)
    assert.deepEqual(retry.events,[])
    assert.deepEqual(retry.receipt,accepted.receipt)
    const forged=reload(reply)
    forged.data.next.runs[0].receipt.activeSeconds++
    const trap=reload(reply)
    Object.defineProperty(trap.data,'events',{enumerable:true,get(){throw Error('untrusted getter')}})
    for(const [reason,packet] of [
      ['stale_reply',{...reply,id:18}],['stale_reply',{...reply,generation:3}],
      ['version_conflict',{...reply,schema:2}],['role_conflict',{...reply,role:'elsewhere'}],
      ['world_conflict',{...reply,planKey:read().cases.find(row=>row.seed!==seed).state.planKey}],
      ['invalid_reply',forged],['invalid_reply',trap]
    ]){
      const denied=receive(packet,saved)
      assert.equal(denied.reason,reason)
      assert.equal(denied.next,saved)
      assert.equal(denied.receipt.usable,false)
      assert.deepEqual(denied.receipt.previous,accepted.receipt)
      assert.deepEqual(denied.events,[])
    }
    assert.equal(JSON.stringify(sample),previous)
    assert.deepEqual(saved,accepted.next)
  }
})
