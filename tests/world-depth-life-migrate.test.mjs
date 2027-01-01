import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {advanceCalendar} from '../src/world-depth/clock/contract.js'
import {eventsChooseRoutine as current} from '../src/world-depth/life/owner/events.js'
import {migrateChooseRoutine as migrate} from '../src/world-depth/life/owner/migrate.js'
import {chooseRoutine as write} from './fixtures/life-precursor/writer.mjs'
import {exercise} from './fixtures/life-precursor/exercise.mjs'
import archived from './fixtures/life-precursor/observations.json' with {type:'json'}
import {liveExample} from './survey-replay.mjs'
import inputs from './fixtures/life-precursor/inputs.json' with {type:'json'}
import proposed from './fixtures/life-precursor/proposed.json' with {type:'json'}

const copy=value=>JSON.parse(JSON.stringify(value))
const sha=value=>createHash('sha256').update(value).digest('hex')
const bytes=file=>readFileSync(new URL(file,import.meta.url))
const fixture=file=>bytes('./fixtures/life-precursor/'+file)
const canonical=value=>JSON.stringify(value,(_,entry)=>entry&&typeof entry==='object'&&!Array.isArray(entry)?
  Object.fromEntries(Object.keys(entry).sort().map(key=>[key,entry[key]])):entry)
const seeds=['0','00']

function pinned(state,input,context,reason,field){
  const before=JSON.stringify({state,input,context})
  const answer=migrate(state,input,context)
  assert.deepEqual(answer,{ok:false,next:state,events:[],reason,receipt:{field,route:'pinned-build'}})
  assert.equal(answer.next,state)
  assert.deepEqual(migrate(state,input,context),answer)
  assert.equal(JSON.stringify({state,input,context}),before)
  return answer
}

test('unpublished writer reproduces both archived checkpoints without opening them in this generator',async t=>{
  // The original experiment supplied CLOCK separately. The checked-in
  // dependency is byte-identical to that writer's calendar prerequisite.
  assert.equal(sha(bytes('../src/world-depth/clock/contract.js')),
    'd4c7a9c07e351e812f97e9ce12c01c66b3b4aa3fdb00791f6bf360a3f651ba20')
  assert.equal(sha(fixture('writer.mjs')),'ced5e45fe18ade5a58b1a9287566e4c41aec2d0d8623c601494089a27748b6a1')
  assert.equal(sha(fixture('exercise.mjs')),'43193eab35b96edc6c92591f696adcf7e90852fd4784eacbb419353228118bde')
  const original=fixture('observations.json')
  assert.equal(sha(original),'46decc063855a44f2813a8cc620c6c17a5d401c496df70a9fa0034b843642a69')
  assert.equal(sha(fixture('inputs.json')),'f51c655be5613aece03c6ffb117fc2ae2c9c838917d132c51e689c470607b4dd')
  assert.equal(sha(fixture('proposed.json')),'ae61751e35914fbff1255538a7991eb283dfb3daf2ec11a79e2badc2937cf55c')
  assert.equal(canonical(archived),original.toString('utf8'))
  assert.deepEqual(archived.order,[...seeds,...seeds.toReversed()])
  for(const rows of [archived.controls,proposed.historical,inputs.departures,proposed.controls])
    assert.deepEqual(rows.map(row=>row.seed),seeds)
  assert.notEqual(inputs.archivedPair.generator,GENERATOR_ID)
  for(const seed of archived.order){
    const saved=archived.controls.find(row=>row.seed===seed)
    const literal=proposed.historical.find(row=>row.seed===seed)
    // Observe the exact first request from the archived exercise. The writer
    // itself computes every result, including refusal, closure and re-entry.
    let request
    function load(name){
      if(name==='src/world-depth/clock/contract.js')return {advanceCalendar}
      assert.equal(name,'src/world-depth/life/contract.js')
      return {chooseRoutine(state,input,context){
        if(!request&&context.phase==='commit')request=copy({state,input,context})
        return write(state,input,context)
      }}
    }
    const observed=await exercise(seed,load,assert,{},inputs.archivedPair)
    assert.equal(canonical({seed,...observed}),canonical(saved))
    assert.deepEqual(request.state,saved.prior)
    assert.deepEqual(request.input,saved.observed.input)
    const {state,input,context}=request
    const result=write(state,input,context)
    assert.deepEqual(result,saved.observed.success)
    const checkpoint=canonical(result.next)
    assert.equal(checkpoint,canonical(literal.state))
    assert.equal(checkpoint,canonical(saved.observed.success.next))
    assert.equal(sha(checkpoint),literal.sha256)
    assert(original.includes(Buffer.from(checkpoint)))
    assert(!Object.hasOwn(result.next,'mode'))
    assert(!Object.hasOwn(result.next.history[0],'journey'))
    const reloaded=JSON.parse(checkpoint)
    const retry=write(reloaded,input,context)
    assert.equal(retry.next,reloaded)
    assert.deepEqual(retry.receipt,result.receipt)
    assert.deepEqual(retry.events,[])
    pinned(reloaded,input,context,'wrong_world','state.planKey')
    assert.equal(canonical(reloaded),checkpoint)
    t.diagnostic(JSON.stringify({seed,precursor:sha(checkpoint),tier:result.receipt.tier}))
  }
  assert.equal(canonical(archived),original.toString('utf8'))
  assert.deepEqual(fixture('observations.json'),original)
})

// New controlled writes use two surveyed walks with the current generator
// and an explicit mode. No historical record is re-keyed or given a mode.
for(const seed of seeds)test('same-generator resident migration on '+JSON.stringify(seed),t=>{
  const source=liveExample(inputs.departures.find(row=>row.seed===seed))
  const control=liveExample(proposed.controls.find(row=>row.seed===seed))
  const before=JSON.stringify({source,control})
  const {state,input,context,promotion}=copy(source)
  assert.equal(state.planKey,JSON.stringify([GENERATOR_ID,seed,'world',1]))
  assert.equal(state.mode,'explore')
  assert.deepEqual(input,control.input)
  assert.deepEqual(promotion,control.context)
  const legacy=write(state,input,context)
  assert.equal(legacy.ok,true,legacy.reason)
  assert.deepEqual({seed,state,input,context,promotion},source)
  const checkpoint=canonical(legacy.next)
  assert.equal(checkpoint,canonical(control.state))
  assert.equal(legacy.receipt.tier,'far')
  assert(!Object.hasOwn(legacy.next.history[0],'journey'))
  const departure=current(state,input,context)
  assert.equal(departure.ok,true,departure.reason)
  assert.deepEqual(departure.receipt,legacy.receipt)
  const expected=current(departure.next,input,promotion)
  assert.equal(expected.ok,true,expected.reason)
  assert.deepEqual(expected,control.expected)

  const old=JSON.parse(checkpoint)
  const inspect=migrate(old,input,{...promotion,phase:'inspect'})
  assert.equal(inspect.next,old)
  assert.deepEqual(inspect.events,[])
  assert.deepEqual(inspect.receipt,expected.receipt)
  const moved=migrate(old,input,promotion)
  assert.deepEqual(moved,expected)
  assert.deepEqual(migrate(JSON.parse(checkpoint),input,promotion),moved)
  assert.equal(canonical(old),checkpoint)
  assert.equal(moved.events.length,1)
  assert.equal(moved.receipt.tier,'near')
  assert.equal(moved.receipt.resident,input.resident)
  assert.equal(moved.receipt.edge,state.edges[1].id)
  assert.equal(moved.receipt.side,state.edges[1].side)
  assert.deepEqual(moved.next.routines,[moved.receipt])
  assert.deepEqual(moved.next.history[0].receipt,legacy.receipt)
  const retry=migrate(moved.next,input,promotion)
  assert.equal(retry.next,moved.next)
  assert.deepEqual(retry.receipt,moved.receipt)
  assert.deepEqual(retry.events,[])

  const untagged=copy(old)
  delete untagged.mode
  pinned(untagged,input,promotion,'wrong_mode','state.mode')
  const unknown=control.invalid
  assert.deepEqual(pinned(unknown.state,unknown.input,unknown.context,'unknown_version','state.schema'),unknown.expected)
  const missing=copy(old)
  missing.places=missing.places.filter(place=>place.id!==input.destination)
  pinned(missing,input,promotion,'incomplete_journey','state.history[0].journey')
  const closed=copy(old)
  closed.places.find(place=>place.id===input.destination).open=false
  const redirected=migrate(closed,input,promotion)
  assert.equal(redirected.ok,true,redirected.reason)
  assert.equal(redirected.receipt.place,input.fallback)
  assert.deepEqual(redirected.next.routines,[redirected.receipt])
  assert.deepEqual(redirected.next.history.map(row=>row.journey.available),[true,false])
  assert.equal(JSON.stringify({source,control}),before)
  t.diagnostic(JSON.stringify({seed,sameGenerator:sha(checkpoint),side:moved.receipt.side,
    elapsedMs:moved.receipt.elapsedMs,retryEvents:retry.events.length,closed:redirected.receipt.place}))
})
