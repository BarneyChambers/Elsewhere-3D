import test from 'node:test'
import assert from 'node:assert/strict'
import examples from '../src/world-depth/clock/examples.json' with {type:'json'}
import * as calendar from '../src/world-depth/clock/owner/index.js'
import {pad2} from '../src/geo.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {World} from '../Elsewhere/src/world.js'
import {saveWorld,restoreWorld} from '../Elsewhere/src/saves.js'
import A01 from './role-calendar/A01.json' with {type:'json'}
import A02 from './role-calendar/A02.json' with {type:'json'}
import A03 from './role-calendar/A03.json' with {type:'json'}
import A04 from './role-calendar/A04.json' with {type:'json'}
import A05 from './role-calendar/A05.json' with {type:'json'}
import A06 from './role-calendar/A06.json' with {type:'json'}
import A07 from './role-calendar/A07.json' with {type:'json'}

const {advanceCalendar}=calendar
const copy=value=>JSON.parse(JSON.stringify(value))
const ids=result=>result.events.map(event=>event.subjects[1])
const position=({tick,gameMs,sequence,revision,cursor})=>({tick,gameMs,sequence,revision,cursor})
const order=['needs','queues','reservations','weather']
const generator='9164733cd28edb52b03b2e26ed130588cee39e4bc569d763626d146230ade7da'
const world=seed=>JSON.stringify([generator,seed,'world',1])
const display=({hour,minute})=>pad2(hour)+':'+pad2(minute)

function request(state,payload,admitted,options={}) {
  const {actor,payer,owner,epoch,role,target,planKey,revision,tick}=state
  const command={id:'calendar-'+(revision+1),actor,payer,world:planKey,kind:'advanceCalendar',target,revision,tick,payload}
  return {actor,payer,owner,epoch,authority:'host',binding:{schema:1,planKey,role,entity:target},
    phase:'commit',admitted,allowSkip:true,command,...options}
}

function checkRefusal(state,input,context,reason,field) {
  const snapshot=copy([state,input,context])
  const previous=state.history.length?state.history[state.history.length-1].receipt:null
  const result=advanceCalendar(state,input,context)
  assert.equal(result.next,state)
  assert.deepEqual(result,{ok:false,next:state,events:[],reason,receipt:{field,previous}})
  assert.deepEqual([state,input,context],snapshot)
  return result
}

function recovered(state,input,context) {
  const snapshot=JSON.stringify({state,input,context})
  const proposal=JSON.stringify(advanceCalendar(state,input,context))
  assert.equal(JSON.stringify({state,input,context}),snapshot)
  const reopened=JSON.parse(snapshot)
  const result=advanceCalendar(reopened.state,reopened.input,reopened.context)
  assert.deepEqual(result,JSON.parse(proposal))
  assert.equal(result.ok,true)
  const saved=copy(result.next)
  const retry=advanceCalendar(saved,reopened.input,reopened.context)
  assert.equal(retry.next,saved)
  assert.deepEqual(retry,{ok:true,next:result.next,events:[],reason:null,receipt:result.receipt})
  return result
}

test('A-CLOCK.A08 public advanceCalendar exports only the operation and replays both saved worlds',()=>{
  assert.deepEqual(Object.keys(calendar),['advanceCalendar'])
  assert.equal(advanceCalendar.length,3)
  assert.equal(examples.version,1)
  assert.equal(examples.contract.signature,'advanceCalendar(state, input, context)')
  const baseline=copy(examples.cases)
  const outcomes=[]
  for(const cases of [examples.cases,[...examples.cases].reverse()]) {
    for(const {seed,state,input,context,expected,negative} of cases) {
      assert.equal(JSON.parse(state.planKey)[1],seed)
      assert.equal(state.gameMs,28800000)
      assert.equal(display({hour:state.gameMs/3600000,minute:0}),'08:00')
      const result=recovered(state,input,context)
      assert.deepEqual(result,{ok:true,next:{...state,...expected.changes},events:expected.events,reason:null,receipt:expected.receipt})
      assert.equal(result.next.history.length,expected.receiptCount)
      assert.equal(result.next.tick-state.tick,600)
      assert.equal(result.next.gameMs-state.gameMs,60000)
      assert.equal(result.receipt.local.weekday,1)
      assert.equal(display(result.receipt.local),'08:01')
      assert.deepEqual(ids(result),['a-depart','z-weather','boundary'])
      assert.deepEqual(result.events.map(event=>event.tick),[200,200,600])
      assert.deepEqual(result.receipt.reconcile,order)
      const refused=checkRefusal(state,negative.input,context,negative.reason,negative.field)
      assert.deepEqual(refused.events,negative.events)
      assert.equal(refused.next.history.length,negative.receiptCount)
      outcomes.push(result)
    }
  }
  assert.deepEqual(outcomes[0],outcomes[3])
  assert.deepEqual(outcomes[1],outcomes[2])
  assert.notEqual(outcomes[0].events[0].id,outcomes[1].events[0].id)
  assert.notEqual(outcomes[0].next.target,outcomes[1].next.target)
  assert.deepEqual(examples.cases,baseline)
})

// Every entry is the complete accepted exchange. In particular A01 keeps
// its own generator. A02/A05 record a read decision plus the commit delta.
const siblings=[A01,A02,A03,A04,A05,A06,A07]
const priorGenerator='62570a974e6590a7eecf707044fb01e1ef035b21ed2b2c8888e90590851670a1'
const eventRows=result=>result.events.map(e=>[e.subjects[1],e.tick,e.detail.sequence,e.detail.reason])
const eventView=(result,rows)=>Array.isArray(rows[0])?eventRows(result):ids(result)
const targetTime=result=>({gameMs:result.next.gameMs,sequence:result.next.sequence,cursor:result.next.cursor,
  local:result.receipt.local,reconcile:result.receipt.reconcile})

function assertOriginal(vector,index) {
  const {state,input,context,expected}=vector
  const owner=index===0?priorGenerator:generator
  assert.equal(vector.ticket,'A-CLOCK.A0'+(index+1))
  assert.equal(vector.version,1)
  assert.equal(vector.revision,3)
  assert.equal(vector.contractDigest,examples.contract.moduleDigest)
  assert.deepEqual(JSON.parse(state.planKey),[owner,vector.seed,'world',1])
  assert.equal(context.binding.planKey,state.planKey)
  assert.equal(context.command.world,state.planKey)
  assert.equal(context.command.target,state.target)
  assert.equal(context.command.tick,state.tick)
  assert.deepEqual(context.command.payload,input)
  assert.equal(expected.ok,true)
  assert.equal(expected.reason,null)
  const inspection=advanceCalendar(state,input,{...context,phase:'inspect'})
  assert.equal(inspection.next,state)
  assert.deepEqual(inspection,{ok:expected.ok,next:state,events:[],reason:expected.reason,receipt:expected.receipt})
  const result=recovered(state,input,context)
  if(vector.commit) {
    // Reader successes emit nothing. Their separately recorded commit rows
    // identify the deadline, tick, sequence and reason of every public event.
    const {commit}=vector
    assert.deepEqual(expected,{ok:inspection.ok,input,events:inspection.events,
      reason:inspection.reason,receipt:inspection.receipt})
    assert.deepEqual(eventRows(result),commit.events)
    assert.deepEqual(result.events,commit.events.map(([id,tick,sequence,reason])=>({
      id:JSON.stringify([state.planKey,'calendar',id]),cause:context.command.id,owner:state.owner,
      kind:'deadline',subjects:[state.target,id],tick,gameMs:state.schedule.find(s=>s.id===id).at,
      version:1,detail:{sequence,reason}
    })))
    assert.equal(result.next.gameMs-state.gameMs,commit.deltaMs)
  } else if(expected.next) {
    assert.deepEqual(result,expected)
  } else {
    assert.deepEqual(expected.historyRow,{command:'context.command',receipt:'expected.receipt'})
    assert.deepEqual(result.events,expected.events)
    assert.equal(result.next.gameMs-state.gameMs,expected.deltaMs)
  }
  const changes=vector.commit?.position??expected.changes??position(expected.next)
  assert.deepEqual(result.next,{...state,...changes,history:[{command:context.command,receipt:expected.receipt}]})
  assert.equal(result.next.history.length,expected.receiptCount??1)
  assert.equal(result.receipt,result.next.history[0].receipt)
  assert.deepEqual(result.receipt,expected.receipt)
  assert.deepEqual(result.receipt.eventIds,input.events)
  assert.deepEqual(result.receipt.settled.map(row=>row.id),ids(result))
  assert.equal(result.next.gameMs-state.gameMs,60000)
  assert.equal(result.events.filter(event=>event.subjects[1]==='boundary').length,1)
  assert.ok(Object.isFrozen(result.next.history))
  assert.ok(Object.isFrozen(result.next.schedule))
  assert.ok(Object.isFrozen(result.events))
  assert.ok(Object.isFrozen(result.receipt.settled))
  return result
}

function assertRejection(vector,bad) {
  const state=bad.state??vector.state
  const {input}=bad
  // A01/A02 supply just the payload. Later vectors also supply a complete
  // malformed envelope or a precise context delta over the signed record.
  const full=bad.context?.command
  const envelope=full?bad.context:{
    ...vector.context,...bad.context,authority:bad.authority??bad.context?.authority??vector.context.authority,
    command:{...vector.context.command,payload:input,...bad.command}
  }
  const gold=bad.result??bad.expected??bad
  const field=gold.receipt?.field??gold.field
  const refused=checkRefusal(state,input,envelope,gold.reason,field)
  if(gold.receipt)assert.deepEqual(refused.receipt,gold.receipt)
  if(gold.events)assert.deepEqual(refused.events,gold.events)
  if(gold.next)assert.deepEqual(refused.next,gold.next)
  if(gold.ok!==undefined)assert.equal(refused.ok,gold.ok)
  if(gold.receiptCount!==undefined)assert.equal(refused.next.history.length,gold.receiptCount)
  if(bad.result)assert.deepEqual(refused,bad.result)
  assert.deepEqual(checkRefusal(...copy([state,input,envelope]),gold.reason,field),refused)
}

function followUp(state,step) {
  const context=request(state,step.input,step.admitted)
  const {id,revision,tick}=context.command
  assert.deepEqual({id,revision,tick},step.command)
  return recovered(state,step.input,context)
}

for(const [index,vector] of siblings.entries()) {
  test('A-CLOCK.A08 public compatibility with '+vector.ticket,()=>{
    const snapshot=copy(vector)
    const {state,input,context,expected,follow}=vector
    const result=assertOriginal(vector,index)
    assertRejection(vector,vector.invalid)
    for(const bad of vector.refusals??[])assertRejection(vector,bad)
    if(vector.paused)checkRefusal(state,vector.paused,request(state,vector.paused,600),'paused','input.paused')
    if(vector.live) {
      const {session,input:paused,guest}=vector.live
      const live={...state,session}
      assert.equal(recovered(live,paused,request(live,paused,600)).next.gameMs,result.next.gameMs)
      if(guest)assertRejection(vector,guest)
    }
    const next=followUp(copy(result.next),follow)
    assert.deepEqual(eventView(next,follow.expected.events),follow.expected.events)
    assert.equal(next.next.sequence,result.next.sequence+1)
    assert.equal(next.next.revision,2)
    if(follow.expected.position)assert.deepEqual(position(next.next),follow.expected.position)
    else if(follow.expected.commandId)assert.deepEqual({ok:next.ok,...position(next.next),
      commandId:next.receipt.commandId,events:ids(next)},follow.expected)
    else assert.deepEqual({gameMs:next.next.gameMs,revision:next.next.revision,events:ids(next)},follow.expected)
    const restored=copy(next.next)
    const replay=advanceCalendar(restored,input,{...context,command:{...context.command,tick:800}})
    assert.equal(replay.next,restored)
    assert.deepEqual(replay,{ok:true,next:restored,events:[],reason:null,receipt:expected.receipt})
    const changed={...context.command,payload:follow.input}
    checkRefusal(restored,follow.input,{...context,command:changed},'id_conflict','context.command.id')
    assert.deepEqual(vector,snapshot)
  })
}

test('A-CLOCK.A08 offline pause, private menu, guest, admission and exact world binding',()=>{
  const {state,input,context}=A06
  const paused={...input,paused:true}
  checkRefusal(state,paused,request(state,paused,600),'paused','input.paused')
  const live={...state,session:'private-host'}
  const host=request(live,paused,600)
  checkRefusal(live,paused,{...host,authority:'guest'},'guest','context.authority')
  assert.equal(recovered(live,paused,host).next.gameMs,28860000)
  checkRefusal(state,input,{...context,admitted:599},'admission_mismatch','context.admitted')
  checkRefusal(state,input,{...context,command:{...context.command,world:world('00')}},'wrong_world','context.command.world')
  checkRefusal(state,input,{...context,binding:{...context.binding,planKey:world('00')}},'wrong_role','context.binding')
  checkRefusal(state,input,{...context,command:{...context.command,revision:1}},'stale_revision','context.command.revision')
  const missing={...input,events:[]}
  checkRefusal(state,missing,request(state,missing,600),'event_mismatch','input.events')
  const excessive={...input,tick:'18446744073709551616'}
  checkRefusal(state,excessive,request(state,excessive,600),'invalid_counter','input.tick')
  const drift={...input,gameMs:28860001}
  checkRefusal(state,drift,request(state,drift,600),'clock_drift','input.gameMs')
  const skip={...input,tick:0,phase:'rest'}
  checkRefusal(state,skip,request(state,skip,0,{allowSkip:false}),'unsafe_skip','context.allowSkip')
  const changed=copy(input)
  changed.events.push('future')
  checkRefusal(state,changed,context,'payload_mismatch','context.command.payload')
})

test('A-CLOCK.A08 keeps the recorded survival and horde clocks under their original owner',()=>{
  for(const row of siblings.slice(1)) {
    const retained=row.retained
    const cases=Array.isArray(retained)?retained:retained.modes.map(mode=>({
      input:{...retained.input,mode},drift:retained.wrongMs,reason:retained.reason??retained.expected.reason,
      field:retained.field??retained.expected.receipt.field
    }))
    for(const sample of cases) {
      const input=sample.input??sample
      const state={...row.state,mode:input.mode,policy:'retained'}
      const context=request(state,input,input.tick,{retainedMs:input.gameMs})
      const result=recovered(state,input,context)
      assert.equal(result.next.gameMs,input.gameMs)
      assert.equal(result.next.tick,input.tick)
      assert.deepEqual(result.events,[])
      checkRefusal(state,input,{...context,retainedMs:sample.drift??input.gameMs+1},
        sample.reason??'clock_drift',sample.field??'context.retainedMs')
    }
  }
})

test('A-CLOCK.A08 split rest then travel and direct unload settle identical deadlines',()=>{
  for(const {state,skips,expected} of [A01,A03]) {
    const rest=recovered(state,skips.rest,request(state,skips.rest,0))
    const travel=recovered(rest.next,skips.travel,request(rest.next,skips.travel,0))
    assert.deepEqual([...rest.receipt.settled,...travel.receipt.settled],expected.receipt.settled)
    for(const input of [skips.unload,skips.continuous,skips.sleep].filter(Boolean)) {
      const direct=recovered(state,input,request(state,input,0))
      assert.deepEqual(targetTime(direct),targetTime(travel))
      assert.deepEqual(direct.receipt.settled,expected.receipt.settled)
    }
  }
})

test('A-CLOCK.A08 every page reopens with its signed cursor, order and final reconciliation',()=>{
  for(const vector of [A02,A04,A05,A06,A07]) {
    const pages=vector.catchUp??vector.pages??vector
    const records=pages===vector&&vector!==A07?vector.skips:pages
    const limit=records.limit??records.pageLimit
    const state={...vector.state,limit,schedule:records.schedule??vector.state.schedule}
    const inputs=records.inputs??records.skips??records.phases.map(phase=>({...records.input,phase}))
    const first=records.first??records.firstPage
    const last=records.last??records.lastPage
    let settled
    if(records.continuous) {
      let cursor=state
      settled=[]
      for(const entry of records.continuous) {
        const payload=entry.input??entry
        const result=entry.command?followUp(cursor,entry):recovered(cursor,payload,request(cursor,payload,payload.tick-cursor.tick))
        settled.push(...result.receipt.settled)
        cursor=result.next
        if(payload.tick===600)assert.deepEqual(targetTime(result),records.terminal)
      }
      assert.equal(cursor.gameMs,28860000)
    }
    for(const input of inputs) {
      const page=recovered(state,input,request(state,input,0))
      assert.deepEqual(eventView(page,first),first)
      assert.equal(page.next.gameMs,state.gameMs)
      assert.equal(page.next.tick,state.tick)
      assert.deepEqual(page.receipt.reconcile,[])
      assert.deepEqual(page.receipt.interval,{leadingMs:0,fullDays:0,trailingMs:0})
      const {resume}=page.receipt
      assert.deepEqual(resume,{admitted:0,id:'calendar-2',revision:1,input:{...input,events:idsFrom(last)}})
      const saved=copy(page.next)
      const shifted={...resume.input,gameMs:28860001}
      checkRefusal(saved,shifted,request(saved,shifted,0),'pending_target','input')
      const end=recovered(saved,resume.input,request(saved,resume.input,resume.admitted))
      assert.deepEqual(eventView(end,last),last)
      assert.equal(end.next.tick,0)
      assert.equal(Object.hasOwn(end.next,'pending'),false)
      assert.deepEqual(end.receipt.interval,{leadingMs:60000,fullDays:0,trailingMs:0})
      assert.deepEqual(end.receipt.reconcile,order)
      const combined=[...page.receipt.settled,...end.receipt.settled]
      if(settled) {
        assert.deepEqual(targetTime(end),records.terminal)
        assert.deepEqual(combined,settled)
      } else if(records.terminal) {
        const {tick,gameMs,cursor,sequence}=end.next
        assert.deepEqual({tick,gameMs,cursor,sequence,settled:combined},records.terminal)
      } else assert.deepEqual(position(end.next),records.position)
    }
  }
  function idsFrom(rows) {
    return rows.map(row=>Array.isArray(row)?row[0]:row)
  }
})

test('A-CLOCK.A08 an evicted original receipt must prove its command and predecessor',()=>{
  const {state,input,context,foreign,cold}=A06
  const changed={...context,command:{...context.command,world:world(A06.neighbour)}}
  checkRefusal(state,input,changed,foreign.reason,foreign.field)
  const original=recovered(state,input,context)
  const archived=copy({start:state.start,...original.next.history[0]})
  let current=followUp(original.next,A06.follow).next
  for(const step of A06.rollover)current=followUp(copy(current),step).next
  assert.equal(current.history.length,examples.recovery.retainedRows)
  assert.equal(current.history[0].command.id,A06.follow.command.id)
  checkRefusal(current,input,context,cold.reason,cold.field)
  const replay=advanceCalendar(current,input,{...context,receiptFor:()=>archived})
  assert.equal(replay.next,current)
  assert.deepEqual(replay,{ok:true,next:current,events:[],reason:null,receipt:A06.expected.receipt})
  const corrupt=copy(archived)
  corrupt.receipt.settled[0].at++
  const refused=advanceCalendar(current,input,{...context,receiptFor:()=>corrupt})
  assert.equal(refused.next,current)
  assert.equal(refused.reason,'invalid_archive')
  assert.equal(refused.receipt.field,'context.receiptFor')
  assert.deepEqual(refused.events,[])
})

test('A-CLOCK.A08 original permutations and UTF-16 ties preserve independent command identity',()=>{
  for(const variation of A07.permutations) {
    const state={...A07.state,schedule:variation.schedule.map(index=>A07.state.schedule[index])}
    const input={...A07.input,events:variation.events}
    const result=recovered(state,input,request(state,input,600))
    assert.deepEqual(result.events,A07.expected.events)
    assert.deepEqual(result.receipt.settled,A07.expected.receipt.settled)
    assert.deepEqual(result.receipt.eventIds,variation.events)
    const different={...input,events:[...input.events].reverse()}
    checkRefusal(result.next,different,request(state,different,600),'id_conflict','context.command.id')
  }
  const {units,at,limit,reasons,order:indices}=A07.utf16
  const schedule=units.map((row,index)=>({id:String.fromCharCode(...row),at,reason:reasons[index]}))
  const state={...A07.state,schedule,limit}
  const input={...A07.input,events:schedule.map(item=>item.id)}
  const result=recovered(state,input,request(state,input,600))
  assert.deepEqual(ids(result),indices.map(index=>schedule[index].id))
  assert.deepEqual(result.events.map(event=>event.detail.sequence),[1,2,3,4,5])
})

test('A-CLOCK.A08 a real world save resumes a partial calendar and recomputes from the original checkpoint',async()=>{
  // Keep the seven exchanges fixed. This additional live-pin read uses a
  // clock target scoped by the actual World, as in the A06 host request.
  const {pages,seed,neighbour}=A06
  const outcomes=[]
  for(const exact of [seed,neighbour,neighbour,seed]) {
    const live=new World(exact)
    assert.equal(live.seed,exact)
    assert.equal(live.generatorId,GENERATOR_ID)
    const planKey=JSON.stringify([live.generatorId,live.seed,'world',1])
    const initial={...A06.state,planKey,schedule:pages.schedule,limit:pages.limit}
    const input=pages.inputs.find(row=>row.phase==='unload')
    const context=request(initial,input,0)
    const original=await saveWorld(live,{progress:{initial,input,context}})
    const first=advanceCalendar(initial,input,context)
    assert.equal(first.ok,true)
    assert.deepEqual(ids(first),pages.first)
    assert.equal(first.next.gameMs,initial.gameMs)
    const payload=first.receipt.resume.input
    const resume=request(first.next,payload,first.receipt.resume.admitted)
    const direct=advanceCalendar(first.next,payload,resume)
    assert.equal(direct.ok,true)
    assert.deepEqual(ids(direct),pages.last)
    const interrupted=await saveWorld(live,{progress:{clock:first.next,payload,resume}})
    const opened=await restoreWorld(interrupted)
    assert.equal(opened.world.seed,exact)
    assert.equal(opened.world.generatorId,GENERATOR_ID)
    assert.equal(await saveWorld(opened.world,opened),interrupted)
    const saved=opened.progress
    const pending=advanceCalendar(saved.clock,input,context)
    assert.equal(pending.next,saved.clock)
    assert.deepEqual(pending,{ok:true,next:first.next,events:[],reason:null,receipt:first.receipt})
    const invalid={...saved.resume,command:{...saved.resume.command,world:A01.state.planKey}}
    checkRefusal(saved.clock,saved.payload,invalid,'wrong_world','context.command.world')
    const resumed=advanceCalendar(saved.clock,saved.payload,saved.resume)
    assert.deepEqual(resumed,direct)
    const fresh=(await restoreWorld(original)).progress
    const recalculated=advanceCalendar(fresh.initial,fresh.input,fresh.context)
    assert.deepEqual(recalculated,first)
    const next=recalculated.receipt.resume
    assert.deepEqual(advanceCalendar(recalculated.next,next.input,request(recalculated.next,next.input,next.admitted)),resumed)
    assert.deepEqual([...first.receipt.settled,...resumed.receipt.settled],pages.terminal.settled)
    assert.deepEqual(resumed.receipt.reconcile,order)
    const final=await saveWorld(opened.world,{progress:{clock:resumed.next}})
    const checkpoint=(await restoreWorld(final)).progress.clock
    const retry=advanceCalendar(checkpoint,payload,resume)
    assert.equal(retry.next,checkpoint)
    assert.deepEqual(retry,{ok:true,next:resumed.next,events:[],reason:null,receipt:resumed.receipt})
    assert.equal(await saveWorld(live,{progress:{initial,input,context}}),original)
    outcomes.push(resumed)
  }
  assert.deepEqual(outcomes[0],outcomes[3])
  assert.deepEqual(outcomes[1],outcomes[2])
  assert.notEqual(outcomes[0].events[0].id,outcomes[1].events[0].id)
})

test('A-CLOCK.A08 bounded same-time pages survive eviction and archived receipt recovery',()=>{
  const {sameTimestamp,pageLimit,retainedRows,steps,largeGroup}=examples.recovery
  for(const [count,limit] of [[sameTimestamp,pageLimit],[largeGroup,64]]) {
    const base=A06
    const schedule=Array.from({length:count},(_,index)=>({id:'due-'+String(index).padStart(3,'0'),at:28860000,reason:'expiry'}))
    const initial={...base.state,limit,schedule:[...schedule].reverse()}
    let state=initial
    const input={...base.input,phase:'unload',tick:0,events:schedule.slice(0,limit).map(item=>item.id)}
    const original=request(initial,input,0)
    let payload=input
    const emitted=[]
    const sizes=[]
    const archive=[]
    for(let page=0;page<Math.ceil(count/limit);page++) {
      const context=request(state,payload,0)
      const result=recovered(state,payload,context)
      if(state.history.length===retainedRows)archive.push(copy({start:state.start,...state.history[0]}))
      sizes.push(result.events.length)
      emitted.push(...ids(result))
      assert.ok(result.events.length<=limit)
      assert.equal(result.next.sequence,emitted.length)
      assert.equal(result.next.cursor,emitted.length)
      assert.equal(result.next.history.length,Math.min(page+1,retainedRows))
      state=copy(result.next)
      if(emitted.length<count) {
        assert.equal(state.gameMs,initial.gameMs)
        assert.deepEqual(result.receipt.reconcile,[])
        assert.equal(result.receipt.resume.admitted,0)
        payload=result.receipt.resume.input
      } else {
        assert.equal(state.gameMs,28860000)
        assert.deepEqual(result.receipt.reconcile,order)
        assert.equal(Object.hasOwn(result.receipt,'resume'),false)
      }
    }
    assert.deepEqual(emitted,schedule.map(item=>item.id))
    assert.deepEqual(sizes,count===sameTimestamp?steps:[64,9])
    if(archive.length) {
      checkRefusal(state,input,original,'archive_required','context.receiptFor')
      const receiptFor=(id,key,target)=>{
        assert.equal(key,state.planKey)
        assert.equal(target,state.target)
        return archive.find(row=>row.command.id===id)??null
      }
      const replay=advanceCalendar(state,input,{...original,receiptFor})
      assert.equal(replay.next,state)
      assert.deepEqual(replay,{ok:true,next:state,events:[],reason:null,receipt:archive[0].receipt})
      const damaged=copy(archive[0])
      damaged.receipt.sequence=0
      const refused=advanceCalendar(state,input,{...original,receiptFor:()=>damaged})
      assert.equal(refused.next,state)
      assert.equal(refused.reason,'invalid_archive')
      assert.equal(refused.receipt.field,'context.receiptFor')
      assert.deepEqual(refused.events,[])
    }
  }
})
