import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {receiveAdvanceCalendar} from '../src/world-depth/clock/client/receive.js'
import {schemaAdvanceCalendar} from '../src/world-depth/clock/owner/schema.js'
import {evaluateAdvanceCalendar} from '../src/world-depth/clock/owner/evaluate.js'
import {eligibleAdvanceCalendar} from '../src/world-depth/clock/owner/eligible.js'
import {readAdvanceCalendar} from '../src/world-depth/clock/owner/read.js'
import {advanceCalendar} from '../src/world-depth/clock/contract.js'
import {createHash} from 'node:crypto'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {World} from '../Elsewhere/src/world.js'
import {saveWorld,restoreWorld} from '../Elsewhere/src/saves.js'
import {PlayClock} from '../src/play-clock.js'
import {MINUTES_PER_SECOND} from '../src/climate.js'

// Immutable generator of the accepted A-ID.K02 fixture exchange.
const recordedGenerator='62570a974e6590a7eecf707044fb01e1ef035b21ed2b2c8888e90590851670a1'
const bytes=readFileSync(new URL('../src/world-depth/clock/examples.json',import.meta.url),'utf8')
const contract=readFileSync(new URL('../src/world-depth/clock/contract.js',import.meta.url))
const digest=data=>createHash('sha256').update(data).digest('hex')
// Original game pins need no unpublished atlas files. These are frozen
// A-ID.K02 outputs. The exchange check separately runs the reviewed owner.
const resolved=[
  {seed:'0',siteId:'cover/50/-1/-1/wood/2'},
  {seed:'00',siteId:'cover/50/-1/-1/wood/0'}
]
const records=()=>JSON.parse(bytes).cases
const reload=value=>JSON.parse(JSON.stringify(value))
const invoke=({state,input,context})=>advanceCalendar(state,input,context)
function accepted(row){
  const {state,expected:e}=row
  return {ok:true,next:{...state,...e.changes},events:e.events,reason:null,receipt:e.receipt}
}

test('two resolved worlds deliver a single 08:01 boundary with chronological ID tie breaks',()=>{
  const saved=JSON.parse(bytes)
  const signature='advanceCalendar(state, input, context)'
  assert.equal(saved.version,1)
  assert.deepEqual(saved.contract,{ticket:'A-CLOCK.K01',signature,
    signatureDigest:digest(signature),moduleDigest:digest(contract)})
  assert.deepEqual(saved.source,{ticket:'A-ID.K02',
    fixtureDigest:'870e122559eddb4811cd33eecdb6aec51a9cbf17e008d965e2f33721398e9307',
    contractDigest:'2aa805c811ef28df79dae5e11082acf588301c1ca82653763ef39eee75884acd'})
  const [a,b]=records()
  assert.deepEqual([a.seed,b.seed],['0','00'])
  assert.notEqual(a.state.planKey,b.state.planKey)
  assert.notEqual(a.siteId,b.siteId)
  const check=row=>{
    const planKey=JSON.stringify([recordedGenerator,row.seed,'world',1])
    const entity=JSON.stringify([planKey,'entity','T011-0001',0])
    assert.deepEqual(row.context.binding,{schema:1,planKey,role:'T010-0001',entity})
    assert.equal(row.state.target,entity)
    assert.equal(row.siteId,resolved.find(r=>r.seed===row.seed).siteId)
    assert.equal(row.state.planKey,planKey)
    const untouched=reload(row)
    assert.deepEqual(untouched,row)
    assert.equal(untouched.state.tick,0)
    assert.equal(Object.hasOwn(untouched.context,'retainedMs'),false)
    assert.equal(JSON.parse(untouched.state.planKey)[1],row.seed)
    const inspect=invoke({...row,context:{...row.context,phase:'inspect'}})
    assert.deepEqual(inspect,{...accepted(row),next:row.state,events:[]})
    const discarded=invoke(row)
    assert.deepEqual(row,untouched)
    const first=invoke(reload(row))
    assert.deepEqual(first,discarded)
    assert.deepEqual(first,accepted(row))
    assert.deepEqual(first.events.map(e=>e.subjects[1]),['a-depart','z-weather','boundary'])
    assert.equal(first.events.filter(e=>e.gameMs===28860000).length,1)
    const consumer=records().find(r=>r.seed===row.seed)
    assert.deepEqual(reload(first),accepted(consumer))
    assert.equal(first.next.gameMs-first.next.start.gameMs,600*100)
    assert.deepEqual(first.receipt.local,{year:1,day:1,weekday:1,hour:8,minute:1})
    assert.deepEqual(first.receipt.reconcile,['needs','queues','reservations','weather'])
    const restored=reload(first.next)
    const delayed=reload(row.context)
    delayed.command.tick=700
    const replay=advanceCalendar(restored,consumer.input,delayed)
    assert.deepEqual(replay,{...first,next:restored,events:[]})
    assert.equal(replay.next.history.length,row.expected.receiptCount)
    return first
  }
  const first=[a,b].map(check)
  assert.deepEqual(records().reverse().map(check),first.reverse())
})

test('negative, paused, unsafe and remote requests leave the previously accepted clock intact',()=>{
  for(const row of records()){
    const invalid=reload(row)
    invalid.input.tick=-1
    invalid.context.command.payload=reload(invalid.input)
    assert.deepEqual(invalid.input,row.negative.input)
    const denied={ok:false,next:row.state,events:[],reason:row.negative.reason,
      receipt:{field:row.negative.field,previous:null}}
    assert.deepEqual(invoke(invalid),denied)
    assert.deepEqual(invoke(reload(invalid)),denied)
    const guest=reload(row)
    guest.context.authority='guest'
    assert.deepEqual(invoke(guest),{...denied,reason:'guest',receipt:{field:'context.authority',previous:null}})
    const menu=reload(row)
    menu.input.paused=menu.context.command.payload.paused=true
    if(row.state.session==='offline'){
      assert.deepEqual(invoke(menu),{...denied,reason:'paused',receipt:{field:'input.paused',previous:null}})
    }else assert.deepEqual(invoke(menu),accepted(row))
  }
  const unsafe=records()[0]
  unsafe.context.allowSkip=false
  unsafe.context.admitted=0
  Object.assign(unsafe.input,{phase:'travel',tick:0})
  unsafe.context.command.payload=reload(unsafe.input)
  assert.equal(invoke(unsafe).reason,'unsafe_skip')
  assert.equal(invoke(unsafe).next,unsafe.state)
})

test('interrupted rest, travel and unload reconcile the same deadlines without inventing active ticks',()=>{
  const row=records()[0]
  const continuous=invoke(row)
  function skip(state,phase,gameMs,events){
    const input={...row.input,tick:state.tick,phase,gameMs,events}
    const command={...row.context.command,id:'skip-'+state.revision,revision:state.revision,payload:input}
    return advanceCalendar(state,input,{...row.context,admitted:0,command})
  }
  const start=skip(row.state,'rest',28820000,['z-weather','a-depart'])
  const restored=skip(reload(row.state),'rest',28820000,['z-weather','a-depart'])
  assert.deepEqual(start,restored)
  const end=skip(reload(restored.next),'travel',28860000,['boundary'])
  const whole=skip(row.state,'unload',28860000,row.input.events)
  assert.deepEqual([...start.receipt.settled,...end.receipt.settled],continuous.receipt.settled)
  assert.deepEqual(whole.receipt.settled,continuous.receipt.settled)
  for(const result of [whole,end]){
    assert.equal(result.next.tick,0)
    assert.equal(result.next.sequence,continuous.next.sequence)
    assert.equal(result.next.gameMs,continuous.next.gameMs)
    assert.deepEqual(result.receipt.local,continuous.receipt.local)
  }
})

test('PlayClock never banks a long frame and legacy world time comes from the retained owner',()=>{
  const frame=new PlayClock()
  assert.equal(frame.frame(1000),.082)
  assert.equal(frame.frame(1000),0)
  for(const mode of ['explore','survival','horde']){
    const row=records()[0]
    Object.assign(row.state,{mode,policy:'retained',schedule:[]})
    const gameMs=row.state.gameMs+Math.round(MINUTES_PER_SECOND*60000)
    Object.assign(row.input,{mode,tick:60,gameMs,events:[]})
    Object.assign(row.context,{admitted:60,retainedMs:gameMs})
    row.context.command.payload=reload(row.input)
    const accepted=invoke(row)
    assert.equal(accepted.next.gameMs,gameMs)
    assert.equal(accepted.next.tick,60)
    row.context.retainedMs++
    const refused=invoke(row)
    assert.equal(refused.reason,'clock_drift')
    assert.equal(refused.next,row.state)
  }
})

test('saved receipt tampering, duplicate IDs and a changed intent cannot settle twice',()=>{
  const row=records()[0]
  const prior=invoke(row)
  const damaged=reload(prior.next)
  damaged.history[0].receipt.settled[0].reason='arrival'
  const refused=invoke({...row,state:damaged})
  assert.equal(refused.reason,'invalid_history')
  assert.equal(refused.next,damaged)
  assert.deepEqual(refused.events,[])
  const conflict=reload(row)
  conflict.state=reload(prior.next)
  conflict.input.tick++
  conflict.context.command.payload=reload(conflict.input)
  assert.equal(invoke(conflict).reason,'id_conflict')
  const duplicate=records()[0]
  duplicate.input.events.push('boundary')
  duplicate.context.command.payload=reload(duplicate.input)
  assert.equal(invoke(duplicate).reason,'invalid_events')
})

test('multi-day catch-up splits at midnight with a bounded full-day count',()=>{
  const row=records()[0]
  row.state.schedule=[{id:'first',at:86400000,reason:'arrival'},
    {id:'last',at:3*86400000+100,reason:'expiry'}]
  row.context.admitted=0
  Object.assign(row.input,{tick:0,phase:'unload',gameMs:3*86400000+100,events:['last','first']})
  row.context.command.payload=reload(row.input)
  const result=invoke(row)
  assert.deepEqual(result.receipt.interval,{leadingMs:57600000,fullDays:2,trailingMs:100})
  assert.deepEqual(result.receipt.local,{year:1,day:4,weekday:4,hour:0,minute:0})
  assert.deepEqual(result.events.map(e=>e.subjects[1]),['first','last'])
  assert.equal(result.next.tick,0)
  const altered=reload(result.next)
  altered.epoch=row.context.epoch=24
  const rejected=invoke({...row,state:altered})
  assert.equal(rejected.reason,'invalid_history')
  assert.equal(rejected.next,altered)
  assert.deepEqual(rejected.events,[])
})

// Consumer simulation. Persist the evicted record under its original ID
// before replacing the active checkpoint. A retry reads at most one row.
function settle(advance,row,phase,count,limit,full=false) {
  const initial=reload(row)
  const state=initial.state
  const start=state.gameMs,end=start+60000
  const ids=Array.from({length:count},(_,i)=>'deadline-'+String(i).padStart(3,'0'))
  state.schedule=ids.map(id=>({id,at:start+20000,reason:'arrival'})).reverse()
  state.limit=limit
  const expectedTicks=phase==='step'?600:0
  let input={...initial.input,phase,tick:expectedTicks,gameMs:end,
    events:ids.slice(0,full?count:limit).reverse()}
  let current=state
  let archive=new Map(), commandId='calendar-1', admitted=expectedTicks, earliest
  const pageEvents=[],versions=[]
  const merged=[]
  let maxHistory=0
  while(merged.length<count){
    const command={...row.context.command,id:commandId,revision:current.revision,payload:input}
    const context={...row.context,admitted,command}
    const before=JSON.stringify(current)
    const preview=advance(current,input,{...context,phase:'inspect'})
    assert.equal(preview.next,current)
    assert.deepEqual(preview.events,[])
    const lost=advance(current,input,context)
    const reopened=JSON.parse(before)
    const result=advance(reopened,reload(input),reload(context))
    assert.equal(result.ok,true,result.reason||'calendar refused')
    assert.deepEqual(lost,result)
    assert.deepEqual(preview.receipt,result.receipt)
    assert.equal(JSON.stringify(current),before)
    assert(result.events.length>0&&result.events.length<=limit)
    if(!earliest)earliest=reload({input,context,receipt:result.receipt})
    if(current.history.length===8){
      const record=current.history[0]
      archive.set(record.command.id,reload({start:current.start,...record}))
    }
    current=reload(result.next)
    const retry=advance(current,input,{...context,command:{...command,tick:91}})
    assert.equal(retry.next,current)
    assert.deepEqual(retry.receipt,result.receipt)
    assert.deepEqual(retry.events,[])
    maxHistory=Math.max(maxHistory,current.history.length)
    assert(maxHistory<=8)
    merged.push(...result.events.map(e=>e.subjects[1]))
    versions.push(current.revision)
    pageEvents.push(result.events.length)
    assert.equal(current.cursor,merged.length)
    assert.equal(current.sequence,merged.length)
    assert.equal(new Set(merged).size,merged.length)
    if(merged.length===count)break
    const next=result.receipt.resume
    assert.equal(current.gameMs,start)
    assert.equal(current.tick,0)
    assert.equal(current.pending.gameMs,end)
    assert.deepEqual(result.receipt.reconcile,[])
    assert(next)
    assert.equal(next.admitted,0)
    assert.equal(next.revision,current.revision)
    assert.deepEqual(next.input.events,ids.slice(merged.length,merged.length+limit))
    const altered={...next.input,gameMs:end+1}
    const changed=advance(current,altered,{...context,admitted:0,command:{...command,
      id:next.id,revision:next.revision,payload:altered}})
    assert.equal(changed.reason,'pending_target')
    assert.equal(changed.next,current)
    assert.deepEqual(changed.events,[])
    input=next.input
    commandId=next.id
    admitted=next.admitted
  }
  assert.deepEqual(merged,ids)
  assert.equal(current.gameMs,end)
  assert.equal(current.tick,expectedTicks)
  assert(!Object.hasOwn(current,'pending'))
  assert.equal(current.history.at(-1).receipt.resume,undefined)
  assert.deepEqual(current.history.at(-1).receipt.reconcile,['needs','queues','reservations','weather'])
  assert.equal(versions.length,Math.ceil(count/limit))
  assert.equal(current.history.length,8)
  assert.equal(current.start.revision,versions.length-8)
  assert.equal(archive.size,current.start.revision)
  assert.equal(current.history.some(r=>r.command.id===earliest.context.command.id),false)
  // Actor and binding checks precede access to the read-only durable index.
  const noArchive=advance(current,earliest.input,earliest.context)
  assert.equal(noArchive.reason,'archive_required')
  assert.equal(noArchive.next,current)
  assert.deepEqual(noArchive.events,[])
  let reads=0
  const receiptFor=(id,world,target)=>{
    reads++
    assert.equal(world,state.planKey)
    assert.equal(target,state.target)
    return reload(archive.get(id)??null)
  }
  const replay={...earliest.context,receiptFor}
  const guest=advance(current,earliest.input,{...replay,authority:'guest'})
  assert.equal(guest.reason,'guest')
  assert.equal(reads,0)
  const prior=advance(current,earliest.input,replay)
  assert.equal(reads,1)
  assert.equal(prior.next,current)
  assert(prior.ok)
  assert.deepEqual(prior.events,[])
  assert.deepEqual(prior.receipt,earliest.receipt)
  const stale=advance(current,earliest.input,{...replay,
    command:{...replay.command,revision:current.revision}})
  assert.equal(stale.reason,'id_conflict')
  assert.equal(stale.next,current)
  const fake=reload(archive.get(earliest.context.command.id))
  fake.receipt.settled[0].reason='expiry'
  const corrupt=advance(current,earliest.input,{...replay,receiptFor:()=>fake})
  assert.equal(corrupt.reason,'invalid_archive')
  assert.equal(corrupt.next,current)
  assert.deepEqual(corrupt.events,[])
  const dropped=reload(current)
  delete dropped.start.cursor
  assert.equal(advance(dropped,earliest.input,replay).ok,false)
  return {phase,limit,count,pages:versions.length,settled:merged.length,unique:new Set(merged).size,
    first:merged[0],last:merged.at(-1),maxHistory,retired:archive.size,
    clock:current.gameMs,ticks:current.tick,checkpoint:current.start.revision,
    archivedReplayEvents:prior.events.length,missing:noArchive.reason,tampered:corrupt.reason,
    perPage:pageEvents,seed:row.seed}
}

test('same-time work resumes across a removed checkpoint and verifies the archived receipt without another event',()=>{
  const saved=JSON.parse(bytes)
  const run=row=>settle(advanceCalendar,row,'step',23,2,true)
  const results=records().map(run)
  assert.deepEqual(results,records().reverse().map(run).reverse())
  for(const result of results){
    assert.deepEqual(result.perPage,saved.recovery.steps)
    assert.equal(result.unique,23)
    assert.equal(result.ticks,600)
    assert.equal(result.archivedReplayEvents,0)
  }
  for(const phase of ['rest','travel','unload']){
    const split=settle(advanceCalendar,records()[0],phase,73,6)
    assert.equal(split.unique,73)
    assert.equal(split.pages,13)
    assert.equal(split.ticks,0)
    assert.equal(split.clock,28860000)
  }
})

// Only a pristine request is projected onto the current pin. The historical
// inputs, expectations, commands, event IDs and save images remain unchanged.
function clockRequest(row,world){
  const {state,input,context}=reload(row)
  const old=JSON.stringify([recordedGenerator,row.seed,'world',1])
  assert.equal(state.planKey,old)
  assert.equal(state.history.length,0)
  assert.equal(state.revision,0)
  assert.equal(world.seed,row.seed)
  assert.equal(world.generatorId,GENERATOR_ID)
  const key=JSON.stringify([world.generatorId,world.seed,'world',1])
  const entity=JSON.stringify([key,'entity','T011-0001',0])
  assert.equal(state.target,JSON.stringify([old,'entity','T011-0001',0]))
  state.planKey=context.command.world=context.binding.planKey=key
  state.target=context.command.target=context.binding.entity=entity
  return {state,input,context}
}

test('current clock saves keep their generator, resolved target and exactly-once calendar history',async()=>{
  for(const row of records()){
    const image=JSON.stringify(row)
    const historical=invoke(row)
    assert.deepEqual(historical,accepted(row))
    const world=new World(row.seed)
    const current=clockRequest(row,world)
    const first=invoke(current)
    assert.equal(first.ok,true,first.reason)
    assert.deepEqual(first,invoke(reload(current)))
    const key=current.state.planKey
    assert.equal(first.receipt.planKey,key)
    assert.equal(first.receipt.grant.target,current.state.target)
    assert.equal(first.receipt.gameMs,28860000)
    assert.deepEqual(first.receipt.settled,historical.receipt.settled)
    assert.deepEqual(first.events.map(e=>e.subjects[1]),['a-depart','z-weather','boundary'])
    for(const event of first.events){
      assert.equal(event.id,JSON.stringify([key,'calendar',event.subjects[1]]))
      assert.equal(event.subjects[0],current.state.target)
    }
    const text=await saveWorld(world,{progress:{clock:first.next}})
    const opened=await restoreWorld(text)
    assert.equal(opened.world.seed,row.seed)
    assert.equal(opened.world.generatorId,GENERATOR_ID)
    assert.deepEqual(opened.progress.clock,first.next)
    const retry={...reload(current),state:opened.progress.clock}
    const again=invoke(retry)
    assert.deepEqual(again,{...first,events:[]})
    assert.equal(again.next,retry.state)
    assert.equal(await saveWorld(opened.world,opened),text)
    const previous={...reload(row),state:reload(historical.next)}
    assert.deepEqual(invoke(previous),{...historical,events:[]})
    if(recordedGenerator!==GENERATOR_ID){
      assert.notEqual(first.events[0].id,historical.events[0].id)
      for(const [a,b] of [[previous,retry],[retry,previous]]){
        for(const [field,reason] of [['binding','wrong_role'],['command','wrong_world']]){
          const mixed=reload(a)
          mixed.context[field]=reload(b.context[field])
          const snapshot=reload(mixed)
          const denied=invoke(mixed)
          assert.equal(denied.ok,false)
          assert.equal(denied.reason,reason)
          assert.equal(denied.receipt.field,field==='binding'?'context.binding':'context.command.world')
          assert.equal(denied.next,mixed.state)
          assert.deepEqual(denied.events,[])
          assert.deepEqual(mixed,snapshot)
        }
      }
    }
    assert.equal(JSON.stringify(row),image)
  }
  assert.equal(readFileSync(new URL('../src/world-depth/clock/examples.json',import.meta.url),'utf8'),bytes)
})

test('calendar input refuses absent or computed fields before dispatching a deadline',async()=>{
  for(const row of records()){
    const world=new World(row.seed)
    const request=clockRequest(row,world)
    const {state,input,context}=request
    const saved=await saveWorld(world,{progress:request})
    const first=schemaAdvanceCalendar(state,input,context)
    const preview=readAdvanceCalendar(state,input,context)
    assert.deepEqual(preview,{ok:true,input,events:[],reason:null,receipt:first.receipt})
    assert.notEqual(preview.input,input)
    assert.notEqual(preview.input.events,input.events)
    assert.notEqual(preview.input.events,preview.receipt.eventIds)
    assert.ok(Object.isFrozen(preview.input))
    assert.ok(Object.isFrozen(preview.input.events))
    assert.throws(()=>{preview.input.events.push('unadmitted')},TypeError)
    assert.equal(Object.isFrozen(input.events),false)
    assert.equal(first.ok,true)
    assert.deepEqual(first,invoke(request))
    for(const key of ['tick','gameMs','phase','mode','events','paused']){
      const partial=reload(input)
      delete partial[key]
      for(const computed of [false,true]){
        if(computed)Object.defineProperty(partial,key,{
          enumerable:true,get(){return assert.fail('unexpected read of '+key)}
        })
        const refusal=schemaAdvanceCalendar(state,partial,context)
        const denied=readAdvanceCalendar(state,partial,context)
        assert.deepEqual(denied,refusal)
        assert.equal(denied.next,state)
        assert.equal(refusal.next,state)
        assert.equal(refusal.reason,'missing_field')
        assert.equal(refusal.receipt.field,'input.'+key)
        assert.deepEqual(refusal.events,[])
      }
    }
    assert.equal(await saveWorld(world,{progress:request}),saved)
    const {progress}=await restoreWorld(saved)
    const retry=schemaAdvanceCalendar(progress.state,progress.input,progress.context)
    const reopened=readAdvanceCalendar(progress.state,progress.input,progress.context)
    assert.deepEqual(reopened,preview)
    assert.deepEqual(readAdvanceCalendar(reload(retry.next),progress.input,progress.context),preview)
    assert.deepEqual(retry,first)
    const ack=schemaAdvanceCalendar(reload(retry.next),progress.input,progress.context)
    assert.equal(ack.ok,true)
    assert.deepEqual(ack.events,[])
    assert.deepEqual(ack.next,retry.next)
    assert.deepEqual(ack.receipt,retry.receipt)
  }
})

test('a calendar reader admits only the local proposal and never delivers delayed deadlines twice',async()=>{
  const worlds=records().map(row=>new World(row.seed))
  const requests=worlds.map((world,i)=>clockRequest(records()[i],world))
  const replies=requests.map(row=>({version:1,result:reload(invoke(row))}))
  for(const [i,request] of requests.entries()){
    const {state,input,context}=request
    const saved=await saveWorld(worlds[i],{progress:request})
    const read=packet=>receiveAdvanceCalendar(state,input,context,packet)
    const valid=read(replies[i])
    assert.deepEqual(valid,invoke(request))
    assert.notEqual(valid.next,replies[i].result.next)
    const changed=reload(replies[i])
    changed.result.events.pop()
    const computed=reload(replies[i])
    Object.defineProperty(computed.result.receipt,'local',{get(){return assert.fail('read a computed wire value')}})
    for(const [packet,reason,field] of [
      [{...replies[i],version:2},'unknown_version','packet.version'],
      [{...replies[i],extra:false},'invalid_packet','packet'],
      [replies[1-i],'result_mismatch','packet.result'],
      [changed,'result_mismatch','packet.result'],
      [computed,'result_mismatch','packet.result']
    ]){
      const denied=read(packet)
      assert.equal(denied.next,state)
      assert.deepEqual(denied,{ok:false,next:state,events:[],reason,receipt:{field,previous:null},recovery:true})
    }
    assert.equal(await saveWorld(worlds[i],{progress:request}),saved)
    const {progress}=await restoreWorld(saved)
    const first=receiveAdvanceCalendar(progress.state,progress.input,progress.context,reload(replies[i]))
    assert.deepEqual(first,valid)
    const after=reload(first.next)
    const stale=receiveAdvanceCalendar(after,input,context,replies[i])
    assert.equal(stale.reason,'result_mismatch')
    assert.deepEqual(stale.events,[])
    const proposal=advanceCalendar(after,input,context)
    const confirmed=receiveAdvanceCalendar(after,input,context,{version:1,result:reload(proposal)})
    assert.equal(confirmed.ok,true)
    assert.deepEqual(confirmed.next,after)
    assert.deepEqual(confirmed.events,[])
    assert.deepEqual(confirmed.receipt,first.receipt)
  }
})

test('host calendar selection filters remote, duplicate, saved and non-inspection requests before settlement',async()=>{
  const worlds=records().map(row=>new World(row.seed))
  const requests=worlds.map((world,i)=>clockRequest(records()[i],world))
  for(const [i,request] of requests.entries()){
    const {state,input,context}=request
    const inspect={...context,phase:'inspect'}
    const remote={...requests[1-i].context,phase:'inspect'}
    const alternate={...inspect,command:{...inspect.command,id:'arrive-at-platform'}}
    const second=advanceCalendar(state,input,alternate)
    const saved=await saveWorld(worlds[i],{progress:request})
    const proposed=invoke(request)
    assert.equal(second.ok,true)
    const choose=eligibleAdvanceCalendar.select
    const rows=[remote,{...inspect,authority:'guest'},context,alternate,inspect,reload(inspect),alternate]
    Object.defineProperty(rows,7,{get:()=>assert.fail('invoked a computed candidate'),enumerable:true})
    rows.push({get phase(){return assert.fail('computed an inspection phase')}})
    assert.deepEqual(choose(state,input,rows),[second.receipt,proposed.receipt])
    assert.deepEqual(choose(state,input,[inspect,alternate]),[proposed.receipt,second.receipt])
    assert.deepEqual(choose(state,input,[remote,context]),[])
    assert.deepEqual(choose(state,input,null),[])
    assert.equal(await saveWorld(worlds[i],{progress:request}),saved)
    const {progress}=await restoreWorld(saved)
    const first=eligibleAdvanceCalendar(progress.state,progress.input,progress.context)
    assert.deepEqual(first,proposed)
    const retained=reload(first.next)
    assert.deepEqual(choose(retained,input,rows),[])
    const retry=eligibleAdvanceCalendar(retained,input,context)
    assert.deepEqual(retry,{...first,next:retained,events:[]})
    assert.deepEqual(retained,first.next)
  }
})

test('evaluation isolates proposals without detaching refusal, inspection or replay from the saved checkpoint',async()=>{
  for(const sample of records()){
    const world=new World(sample.seed)
    const request=clockRequest(sample,world)
    const {state,input,context}=request
    const expected=invoke(request)
    const bytes=await saveWorld(world,{progress:request})
    const probe=evaluateAdvanceCalendar(state,input,{...context,phase:'inspect'})
    assert.equal(probe.next,state)
    assert.deepEqual(probe.events,[])
    assert.deepEqual(probe.receipt,expected.receipt)
    const proposed=evaluateAdvanceCalendar(state,input,context)
    assert.deepEqual(proposed,expected)
    assert.notEqual(proposed.next.start,state.start)
    assert.ok(!Object.isFrozen(state.start))
    const invalid=reload(state)
    Object.defineProperty(invalid,'gameMs',{get:()=>assert.fail('read a computed clock'),enumerable:true})
    const denied=evaluateAdvanceCalendar(invalid,input,context)
    assert.equal(denied.ok,false)
    assert.equal(denied.next,invalid)
    assert.deepEqual(denied.events,[])
    assert.equal(await saveWorld(world,{progress:request}),bytes)
    const restored=await restoreWorld(bytes)
    const again=evaluateAdvanceCalendar(restored.progress.state,restored.progress.input,restored.progress.context)
    assert.deepEqual(again,proposed)
    const settled=reload(again.next)
    const replay=evaluateAdvanceCalendar(settled,input,context)
    assert.equal(replay.next,settled)
    assert.deepEqual(replay.events,[])
    assert.deepEqual(replay.receipt,again.receipt)
    assert.deepEqual(settled,again.next)
  }
})
