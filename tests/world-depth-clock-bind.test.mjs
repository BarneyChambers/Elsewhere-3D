import test from 'node:test'
import assert from 'node:assert/strict'
import {GENERATOR_ID,createWorld,saveWorld,restoreWorld} from '../Elsewhere/src/index.js'
import {generateAppearance,encodeAppearance} from '../Elsewhere/characters/appearance.js'
import {equipHuman} from '../src/human/persistence.js'
import {gatherWalk} from '../src/gather-walk.js'
import {Game} from '../src/game.js'
import {tickWeather,MINUTES_PER_SECOND,setWeather,climateAt} from '../src/climate.js'
import {toggleFlight,beginFlightView} from '../src/flight.js'
import {PlayClock,input as controls} from '../src/play-clock.js'
import {advanceCalendar} from '../src/world-depth/clock/contract.js'
import {flat} from './fixture.mjs'
import examples from '../src/world-depth/clock/examples.json' with {type:'json'}

const copy=value=>JSON.parse(JSON.stringify(value))
const isolated=String.fromCharCode(112,97,105,114,45,55296,45,65)
const near=(a,b)=>assert.ok(Math.abs(a-b)<1e-8)
function gameFor(seed, mode='explore', saved){
  const g=new Game({seed,town:'Field',p:[0,0],centre:[0,0],yaw:0},{mode,saved,testKit:true})
  g.integrate(flat())
  if(!saved)g.clock=480
  return g
}
// Keep the accepted example's inert role and payer. This is a controlled
// host in the test only. No render or movement data enters its proposal.
function job(seed, sample=examples.cases[0]){
  const {state,input,context}=copy(sample)
  const planKey=JSON.stringify([GENERATOR_ID,seed,'world',1])
  const entity=JSON.stringify([planKey,'entity',JSON.parse(state.target)[2],0])
  Object.assign(state,{planKey,target:entity})
  Object.assign(context.binding,{planKey,entity})
  Object.assign(context.command,{world:planKey,target:entity,payload:copy(input)})
  return {state,input,context}
}
function frame(state,row){
  const {input,context}=row
  return {input,context,packet:{version:1,result:copy(advanceCalendar(state,input,context))}}
}
function attach(g,row){
  g.calendar=row.state
  g.calendarFrame=frame(g.calendar,row)
}
function snapshot(g){
  return {seed:g.seed,mode:g.mode,clock:g.clock,calendar:g.calendar,food:g.food,water:g.water,
    mood:g.mood,warmth:g.warmth,energy:g.energy,bag:g.bag}
}

for(const [seed,example] of [['0',examples.cases[0]],['00',examples.cases[1]],[isolated,examples.cases[0]]]){
  test('the existing weather step consumes the exact host delta on '+JSON.stringify(seed),async()=>{
    const row=job(seed,example)
    const g=gameFor(seed)
    attach(g,row)
    const world=createWorld(seed,{cacheScale:0.04})
    const before=await saveWorld(world,{progress:{checkpoint:g.calendar,minutes:g.clock,bag:g.bag}})
    const original=JSON.stringify(row)
    const calls=[]
    const expected=Array.from({length:600},(_,i)=>(28800100+i*100)/60000-(28800000+i*100)/60000)
    const advance=g.advance
    g.advance=function(minutes,...args){calls.push(minutes);return advance.call(this,minutes,...args)}

    const lost=frame(g.calendar,row)
    assert.equal(lost.packet.result.ok,true)
    const cold=await restoreWorld(before,{cacheScale:0.04})
    assert.equal(cold.world.seed,seed)
    assert.deepEqual(cold.progress.checkpoint,g.calendar)
    assert.deepEqual(cold.progress.bag,copy(g.bag))
    g.calendar=cold.progress.checkpoint
    const answer=tickWeather(g,1/60)
    assert.equal(answer.ok,true)
    assert.equal(answer.fresh,true)
    assert.equal(answer.deltaMs,60000)
    assert.equal(g.clock,481)
    assert.deepEqual(calls,expected)
    assert.equal(g.calendar,answer.next)
    assert.equal(g.calendar.gameMs,28860000)
    assert.equal(g.calendar.tick,600)
    assert.deepEqual(answer.receipt.local,{year:1,day:1,weekday:1,hour:8,minute:1})
    assert.deepEqual(answer.events.map(e=>e.subjects[1]),['a-depart','z-weather','boundary'])
    assert.equal(answer.events[2].tick,600)
    const control=gameFor(seed)
    for(let i=1;i<=600;i++){
      const tick=(28800000+i*100)/60000
      assert.equal(control.advance(tick-control.clock),true)
      assert.equal(control.clock,tick)
    }
    for(const k of ['clock','food','water','mood','warmth','energy','rain','snow','wet'])near(g[k],control[k])
    const accepted=JSON.stringify(snapshot(g))
    g.calendarFrame=frame(g.calendar,row)
    const replay=tickWeather(g,0.037)
    assert.equal(replay.fresh,false)
    assert.equal(replay.deltaMs,0)
    assert.deepEqual(replay.events,[])
    assert.deepEqual(calls,expected)
    assert.equal(JSON.stringify(snapshot(g)),accepted)
    g.calendarFrame=lost
    assert.equal(tickWeather(g,1/60).reason,'result_mismatch')
    assert.equal(JSON.stringify(snapshot(g)),accepted)
    assert.equal(JSON.stringify(row),original)

    // Save the explicit host checkpoint alongside the genuine local snapshot.
    // Merely deserialising a game never grants authority to issue a command.
    const saved=await saveWorld(world,{progress:{checkpoint:g.calendar,local:g.snapshot()}})
    const reopened=await restoreWorld(saved,{cacheScale:0.04})
    assert.equal(reopened.world.seed,seed)
    const next=gameFor(seed,'explore',reopened.progress.local)
    next.calendar=reopened.progress.checkpoint
    assert.equal(next.clock,481)
    assert.equal(tickWeather(next,1/60).reason,'missing_provider')
    assert.equal(next.clock,481)
    next.calendarFrame=frame(next.calendar,row)
    assert.equal(tickWeather(next,1/60).fresh,false)
    assert.equal(next.clock,481)
    assert.deepEqual(copy(next.bag),copy(g.bag))
    assert.equal(next.calendar.history.length,1)
    return {seed,session:answer.receipt.session,paused:answer.receipt.paused,delta:answer.deltaMs,
      clock:next.clock,tick:next.calendar.tick,events:answer.events.map(e=>e.subjects[1]),
      afterRetry:replay.events.length,slices:calls.length,reopened:next.calendar.revision}
  })
}

test('PlayClock suppresses an offline pause and the real Game.update projection never double advances',()=>{
  const seed='0', row=job(seed)
  const g=gameFor(seed)
  attach(g,row)
  const clock=new PlayClock()
  const app={game:g,input:controls(),playing:false,controls(){}}
  const proposed=JSON.stringify(g.calendarFrame)
  clock.frame(1000)
  clock.advance(app,1000)
  assert.equal(JSON.stringify(g.calendarFrame),proposed)
  assert.equal(g.calendar.history.length,0)
  assert.equal(g.clock,480)
  clock.reset(1000)
  app.playing=true
  clock.frame(1017)
  clock.advance(app,1017)
  assert.equal(g.clock,481)
  assert.equal(JSON.stringify(g.calendarFrame),proposed)
  g.calendarFrame=frame(g.calendar,row)
  clock.frame(1034)
  clock.advance(app,1034)
  assert.equal(g.clock,481)
  assert.equal(g.calendar.tick,600)
  assert.equal(g.calendar.history.length,1)
  return {steps:g.tick,minutes:g.clock,history:g.calendar.history.length}
})


test('600 separate admitted ticks keep a single boundary across the receipt window',()=>{
  const seed='00'
  const g=gameFor(seed)
  const initial=job(seed)
  const archive=new Map()
  const events=[]
  let first
  g.calendar=initial.state
  for(let n=1;n<=600;n++){
    const state=g.calendar
    const row=copy(initial)
    row.input.tick=n
    row.input.gameMs=28800000+100*n
    row.input.events=state.schedule.filter(e=>e.at===row.input.gameMs).map(e=>e.id)
    row.context.admitted=1
    Object.assign(row.context.command,{id:'calendar-'+n,tick:n-1,revision:n-1,payload:copy(row.input)})
    if(n===1)first=row
    if(state.history.length===8){
      const {command,receipt}=state.history[0]
      archive.set(command.id,copy({start:state.start,command,receipt}))
    }
    g.calendarFrame=frame(state,row)
    const advanced=tickWeather(g,1/60)
    assert.equal(advanced.ok,true)
    assert.equal(advanced.deltaMs,100)
    assert.equal(g.clock,row.input.gameMs/60000)
    events.push(...advanced.events.map(event=>[event.subjects[1],event.tick]))
  }
  assert.deepEqual(events,[['a-depart',200],['z-weather',200],['boundary',600]])
  assert.equal(g.calendar.history.length,8)
  assert.equal(g.calendar.tick,600)
  assert.equal(g.clock,481)
  const before=JSON.stringify(snapshot(g))
  g.calendarFrame=frame(g.calendar,first)
  assert.equal(tickWeather(g,1/60).reason,'archive_required')
  const archived=archive.get(first.context.command.id)
  // Only the host constructing the packet has an archival lookup. The
  // weather consumer receives the matching plain row and no service.
  const proof=frame(g.calendar,{...first,context:{...first.context,receiptFor:()=>archived}})
  const approved={input:first.input,context:first.context,packet:proof.packet,archive:archived}
  g.calendarFrame=copy(approved)
  g.calendarFrame.archive.command.world='foreign'
  assert.equal(tickWeather(g,1/60).reason,'invalid_archive')
  assert.equal(JSON.stringify(snapshot(g)),before)
  g.calendarFrame=copy(approved)
  g.calendarFrame.archive.receipt.gameMs++
  assert.equal(tickWeather(g,1/60).reason,'result_mismatch')
  assert.equal(JSON.stringify(snapshot(g)),before)
  g.calendarFrame=copy(approved)
  const old=tickWeather(g,1/60)
  assert.equal(old.ok,true)
  assert.equal(old.fresh,false)
  assert.equal(old.receipt.gameMs,28800100)
  assert.equal(old.minutes,481)
  assert.deepEqual(old.events,[])
  assert.equal(JSON.stringify(snapshot(g)),before)
  return {events,history:g.calendar.history.length,archived:archive.size,
    tick:g.calendar.tick,minutes:g.clock,oldReceipt:old.receipt.gameMs,replay:old.events.length}
})

test('negative, foreign, guest and invalid owner steps cannot spend a minute of prior play',()=>{
  const cases=[]
  function deny(change,reason,corrupt){
    const g=gameFor('0')
    const row=job(g.seed)
    attach(g,row)
    change(g,row)
    row.context.command.payload=copy(row.input)
    g.calendarFrame=frame(row.state,row)
    corrupt?.(g)
    const before=JSON.stringify(snapshot(g))
    const answer=tickWeather(g,1/60)
    assert.equal(answer.ok,false)
    assert.equal(answer.reason,reason)
    assert.equal(answer.next,g.calendar)
    assert.deepEqual(answer.events,[])
    assert.equal(JSON.stringify(snapshot(g)),before)
    cases.push(reason)
  }
  deny((_,r)=>{r.input.tick=-1},'negative_delta')
  deny((_,r)=>{r.input.paused=true},'paused')
  deny((_,r)=>{r.context.authority='guest'},'guest')
  deny((_,r)=>{r.context.phase='inspect'},'uncommitted')
  deny(g=>{g.serverReplica=true},'guest')
  deny(g=>{g.calendar=job('00').state},'wrong_world')
  deny(g=>{g.savedGenerator='previous'},'wrong_world')
  deny(g=>{g.clock+=1},'clock_drift')
  deny(()=>{},'missing_provider',g=>{g.calendarFrame=null})
  deny(g=>{delete g.calendar},'missing_checkpoint')
  deny(()=>{},'unknown_version',g=>{g.calendarFrame.packet.version=2})
  deny(()=>{},'result_mismatch',g=>{g.calendarFrame.packet.result.next.gameMs++})
  let calls=0
  const trap=()=>{calls++;throw Error('Unexpected calendar capability')}
  deny(()=>{},'missing_provider',g=>{delete g.calendarFrame;g.calendarSource={read:trap}})
  deny(()=>{},'missing_provider',g=>{Object.defineProperty(g,'calendarFrame',{get:trap})})
  deny(()=>{},'invalid_frame',g=>{g.calendarFrame.context.receiptFor=trap})
  deny(()=>{},'invalid_frame',g=>{g.calendarFrame.input.events[0]=trap})
  deny(()=>{},'invalid_frame',g=>{Object.defineProperty(g.calendarFrame.packet,'result',{get:trap})})
  deny(()=>{},'invalid_frame',g=>{g.calendarFrame.context.actor=g.calendarFrame})
  deny(()=>{},'invalid_frame',g=>{g.calendarFrame.context.command.payload.toJSON=trap})
  deny(()=>{},'invalid_frame',g=>{Object.defineProperty(g.calendarFrame,'rogue',{value:trap})})
  deny(()=>{},'inactive',g=>{g.health=0})
  assert.equal(calls,0)
  deny((_,r)=>{
    r.input.tick=2000
    r.input.gameMs=29000000
    r.input.events.push('future')
    r.context.admitted=2000
  },'catch_up_required')
  return {cases,calls}
})

test('legacy play, flight, manual acceleration, Survival and Horde retain their own clocks',()=>{
  const checks=[]
  for(const [mode,flight,rate] of [['explore',false,1],['explore',false,6],['explore',false,0],
    ['explore',true,1],['survival',true,1],['survival',false,1],['horde',false,1]]){
    const g=gameFor('0',mode)
    if(mode==='explore')g.climateControl={rate}
    g.flight=flight
    // Retained games have no owner checkpoint and keep their existing rates.
    let advances=0
    const advance=g.advance
    g.advance=function(...args){advances++;return advance.apply(this,args)}
    const before=g.clock,food=g.food
    assert.equal(tickWeather(g,1/60),undefined)
    const elapsed=MINUTES_PER_SECOND/60*(mode==='explore'?rate:flight?0:1)
    near(g.clock,before+elapsed)
    assert.equal(advances,flight||mode==='explore'&&rate!==1?0:1)
    if(!advances)assert.equal(g.food,food)
    checks.push({mode,flight,rate,advances,minutes:g.clock-before})
  }
  return {checks}
})


test('an opted-in retained mode follows its own committed rate and rejects a different rate',()=>{
  const checks=[]
  for(const mode of ['explore','survival','horde']){
    const g=gameFor('0',mode)
    const row=job(g.seed)
    Object.assign(row.state,{mode,policy:'retained',schedule:[]})
    Object.assign(row.input,{mode,events:[],tick:60,gameMs:28871400})
    row.context.admitted=60
    row.context.retainedMs=row.input.gameMs
    row.context.command.payload=copy(row.input)
    attach(g,row)
    const before=JSON.stringify(snapshot(g))
    const wrong=copy(row)
    wrong.context.retainedMs++
    g.calendarFrame=frame(g.calendar,wrong)
    const denied=tickWeather(g,1/60)
    assert.equal(denied.reason,'clock_drift')
    assert.equal(JSON.stringify(snapshot(g)),before)
    g.calendarFrame=frame(g.calendar,row)
    const answer=tickWeather(g,1/60)
    assert.equal(answer.ok,true)
    assert.equal(answer.deltaMs,71400)
    assert.equal(g.clock,481.19)
    assert.equal(g.calendar.gameMs,row.input.gameMs)
    checks.push({mode,minutes:g.clock,delta:answer.deltaMs,refusal:denied.reason})
  }
  return {checks}
})

// Compare durable and simulated effects, not transport envelope IDs. A
// one-frame catch-up and 600 live frames have different request histories.
function effects(g){
  const result={}
  for(const key of ['clock','food','water','mood','warmth','health','energy','bag','perishable',
    'wellbeing','rain','snow','wet','packSnow','weatherFlow','weatherMotion','torch','charge','navVersion']){
    result[key]=g[key]
  }
  return copy(result)
}
function target(state,example,tick){
  const row=copy(example)
  const gameMs=state.gameMs+(tick-state.tick)*100
  const events=state.schedule.filter(e=>state.gameMs<e.at&&e.at<=gameMs).map(e=>e.id)
  Object.assign(row.input,{tick,gameMs,events})
  row.context.admitted=tick-state.tick
  Object.assign(row.context.command,{tick:state.tick,id:'calendar-'+(state.revision+1),
    revision:state.revision,payload:copy(row.input)})
  return row
}
function compareRun(seed,example,ends,rate,flight){
  const g=gameFor(seed)
  g.readyAtSpawn()
  g.clock=480
  g.climateControl={rate}
  if(flight)toggleFlight(g)
  assert.equal(!!g.flight,flight)
  g.calendar=copy(example.state)
  const deadlines=[]
  for(const end of ends){
    const prior=g.calendar
    const row=target(prior,example,end)
    const dt=(end-prior.tick)/60
    g.calendarFrame=frame(prior,row)
    const accepted=tickWeather(g,dt)
    assert.equal(accepted.ok,true,accepted.reason)
    assert.equal(accepted.next,g.calendar)
    assert.equal(g.clock,row.input.gameMs/60000)
    assert.equal(g.calendar.tick,end)
    for(const event of accepted.events){
      assert(prior.gameMs<event.gameMs&&event.gameMs<=g.calendar.gameMs)
      deadlines.push([event.subjects[1],event.tick,event.gameMs,event.detail.sequence])
    }
  }
  const {tick,gameMs,cursor,sequence}=g.calendar
  return {tick,gameMs,cursor,sequence,deadlines,effects:effects(g)}
}

for(const [seed,sample] of [['0',examples.cases[0]],['00',examples.cases[1]]]){
  test('same authoritative weather, vitals and deadlines on every admitted path '+seed,()=>{
    const row=job(seed,sample)
    const perTick=compareRun(seed,row,Array.from({length:600},(_,i)=>i+1),1,false)
    assert.deepEqual(perTick.deadlines,[['a-depart',200,28820000,1],['z-weather',200,28820000,2],
      ['boundary',600,28860000,3]])
    assert.equal(perTick.effects.clock,481)
    const outcomes=[]
    for(const [rate,flight] of [[0,false],[60,false],[1,true],[60,true]]){
      const single=compareRun(seed,row,[600],rate,flight)
      const edges=compareRun(seed,row,[199,200,201,599,600],rate,flight)
      assert.deepEqual(single,perTick)
      assert.deepEqual(edges,perTick)
      outcomes.push([rate,flight,edges.tick,edges.gameMs,edges.cursor])
    }
    // Interval start is exclusive and the next future deadline is included once.
    const follow=compareRun(seed,row,[600,799,800],60,true)
    assert.deepEqual(follow.deadlines,[...perTick.deadlines,['future',800,28880000,4]])
    return {seed,session:row.state.session,paused:row.input.paused,perTick,outcomes,future:follow.deadlines.at(-1)}
  })
}

test('a held accelerated frame survives a rejected delivery and an interruption during settlement',async()=>{
  const results=[]
  for(const [seed,sample] of [['0',examples.cases[0]],['00',examples.cases[1]]]){
    const row=job(seed,sample),g=gameFor(seed)
    g.climateControl={rate:60}
    row.state.limit=2
    row.input.events=['z-weather','a-depart']
    row.context.command.payload=copy(row.input)
    attach(g,row)
    const held=copy(g.calendarFrame)
    const before=effects(g)
    const checkpoint=copy(g.calendar)
    g.calendarFrame.packet.result.next.cursor++
    assert.equal(tickWeather(g,1/60).reason,'result_mismatch')
    assert.deepEqual(g.calendar,checkpoint)
    assert.deepEqual(effects(g),before)
    g.calendarFrame=held
    assert.equal(setWeather(g,{minute:950,rate:40}),false)
    assert.equal(g.climateControl.rate,60)
    assert.deepEqual(effects(g),before)
    const partial=tickWeather(g,1/60)
    assert(partial.ok&&partial.fresh)
    assert.equal(partial.deltaMs,0)
    assert.equal(partial.next.pending.gameMs,28860000)
    assert.deepEqual(partial.events.map(e=>e.subjects[1]),['a-depart','z-weather'])
    assert.deepEqual(effects(g),before)
    const resume=partial.receipt.resume
    const continuation=copy(row)
    continuation.input=resume.input
    continuation.context.admitted=resume.admitted
    Object.assign(continuation.context.command,{id:resume.id,revision:resume.revision,payload:copy(resume.input)})
    const pending=frame(g.calendar,continuation)
    assert.equal(pending.packet.result.ok,true)
    const saved=await saveWorld(createWorld(seed,{cacheScale:.04}),{progress:{
      calendar:g.calendar,local:g.snapshot(),pending}})
    const opened=await restoreWorld(saved,{cacheScale:.04})
    const next=gameFor(seed,'explore',opened.progress.local)
    next.calendar=opened.progress.calendar
    next.climateControl={rate:60}
    const still=effects(next)
    assert.equal(tickWeather(next,1/60).reason,'missing_provider')
    assert.deepEqual(effects(next),still)
    assert.deepEqual(next.calendar,g.calendar)
    next.calendarFrame=opened.progress.pending
    const settled=tickWeather(next,10)
    assert.equal(settled.ok,true,settled.reason)
    assert.equal(settled.deltaMs,60000)
    assert.equal(next.clock,481)
    assert.equal(next.calendar.tick,600)
    assert.deepEqual(settled.events.map(e=>e.subjects[1]),['boundary'])
    const done=effects(next)
    const accepted=copy(next.calendar)
    assert.equal(tickWeather(next,10).reason,'result_mismatch')
    next.calendarFrame=frame(next.calendar,continuation)
    const again=tickWeather(next,10)
    assert.equal(again.fresh,false)
    assert.deepEqual(again.events,[])
    assert.deepEqual(effects(next),done)
    assert.deepEqual(next.calendar,accepted)
    results.push({seed,partial:partial.events.length,recovered:settled.events.length,
      delta:settled.deltaMs,tick:accepted.tick,history:accepted.history.length,retry:again.events.length})
  }
  return results
})

test('a refusal cannot spend a partial interval, including fast flight, oversized pages and fatal steps',()=>{
  const failures=[]
  function denied(g,reason){
    const snapshot=()=>JSON.stringify([effects(g),g.calendar,g.calendarFrame,g.climateControl,
      g.structures,g.localWeather?.sample,g.dead,g.stats])
    const held=snapshot(),state=g.calendar
    for(let i=0;i<2;i++){
      const answer=tickWeather(g,10)
      assert.equal(answer.reason,reason)
      assert.equal(answer.ok,false)
      assert.deepEqual(answer.events,[])
      assert.equal(answer.next,state)
      assert.equal(snapshot(),held)
    }
    failures.push(reason)
  }
  for(const paging of [false,true]){
    const g=gameFor('0')
    const row=job(g.seed)
    if(paging)row.state.limit=1
    const oversized=target(row.state,row,1801)
    if(paging){
      oversized.input.events=['a-depart']
      oversized.context.command.payload=copy(oversized.input)
    }
    attach(g,oversized)
    assert.equal(g.calendarFrame.packet.result.ok,true)
    assert.equal(!!g.calendarFrame.packet.result.next.pending,paging)
    denied(g,'catch_up_required')
  }
  const g=gameFor('0')
  g.readyAtSpawn()
  g.clock=480
  toggleFlight(g)
  assert(g.flight)
  g.climateControl={rate:60}
  const row=job(g.seed)
  attach(g,row)
  const pending=g.calendarFrame
  g.calendarFrame=null
  denied(g,'missing_provider')
  g.calendarFrame=pending
  delete g.calendar
  denied(g,'missing_checkpoint')
  g.calendar=row.state
  g.serverReplica=true
  denied(g,'guest')
  g.serverReplica=false
  Object.defineProperty(g,'calendar',{value:g.calendar,writable:false})
  denied(g,'read_only')
  for(const mode of ['survival','horde']){
    const dying=gameFor('0',mode)
    const r=job('0')
    Object.assign(r.state,{mode,policy:'retained',schedule:[]})
    Object.assign(r.input,{mode,events:[],tick:60,gameMs:28871400})
    Object.assign(r.context,{admitted:60,retainedMs:r.input.gameMs})
    r.context.command.payload=copy(r.input)
    attach(dying,r)
    dying.health=.01
    dying.bleed=4
    denied(dying,'inactive')
  }
  const max=gameFor('0')
  const limit=target(row.state,row,1800)
  attach(max,limit)
  assert.equal(tickWeather(max,30).deltaMs,180000)
  assert.equal(max.clock,483)
  return {failures,maximum:max.clock}
})

test('flight view links cannot reset an installed calendar or a held frame',()=>{
  const results=[]
  for(const kind of ['legacy','checkpoint','frame','both']){
    const g=gameFor('00')
    g.readyAtSpawn()
    g.clock=480
    const row=job(g.seed)
    if(kind!=='legacy')attach(g,row)
    if(kind==='frame')delete g.calendar
    if(kind==='checkpoint')delete g.calendarFrame
    const before=g.clock
    assert(beginFlightView(g,g.p.slice(),{yaw:70,alt:900,clock:643}))
    assert.equal(g.clock,kind==='legacy'?643:before)
    if(kind==='both'){
      g.update(1/60,controls())
      assert.equal(g.clock,481)
      assert.equal(g.calendar.tick,600)
      g.update(1/60,controls())
      assert.equal(g.clock,481)
    }
    results.push([kind,g.clock])
  }
  return results
})

// A callback may synchronously write or retire the run. No fatal world
// changes can run before the complete reservation has been admitted.
function retained(seed,mode,paged=false){
  const g=gameFor(seed,mode)
  const row=job(seed)
  Object.assign(row.state,{mode,policy:'retained'})
  row.input.mode=mode
  if(paged){
    row.state.limit=2
    row.input.events=['a-depart','z-weather']
  }
  row.context.retainedMs=28860000
  row.context.command.payload=copy(row.input)
  attach(g,row)
  assert.equal(g.calendarFrame.packet.result.ok,true)
  const deaths=[]
  g.onDead=()=>{deaths.push([g.clock,g.calendar.gameMs,g.calendar.revision])}
  return {g,row,deaths}
}
function noDeathOrCommit(g,deaths){
  const read=()=>JSON.stringify([effects(g),g.calendar,g.calendarFrame,g.structures,
    g.stats,g.dead,g.localWeather?.sample,g.localWeather?.env])
  const before=read(),checkpoint=g.calendar
  for(let n=0;n<2;n++){
    const result=tickWeather(g,1/60)
    assert.deepEqual(deaths,[])
    assert.equal(result.ok,false)
    assert.equal(result.reason,'inactive')
    assert.equal(result.receipt.field,'game.health')
    assert.equal(result.next,checkpoint)
    assert.deepEqual(result.events,[])
    assert.equal(read(),before)
  }
}
for(const mode of ['survival','horde']){
  test(mode+' checks the lethal endpoint before delivering a calendar page',()=>{
    for(const seed of ['0','00'])for(const paging of [false,true]){
      const {g,deaths}=retained(seed,mode,paging)
      g.bleed=1
      g.health=.47999
      noDeathOrCommit(g,deaths)
      g.health=.48
      noDeathOrCommit(g,deaths)
      g.health=.48001
      const ok=tickWeather(g,1/60)
      assert.equal(ok.ok,true)
      assert.deepEqual(deaths,[])
      assert.equal(g.clock,paging?480:481)
      assert.equal(ok.events.length,paging?2:3)
      assert(g.health>0)
    }
  })
  test(mode+' cannot commit a fatal continuation after a page was saved',()=>{
    const {g,row,deaths}=retained('0',mode,true)
    const accepted=tickWeather(g,1/60)
    assert.equal(accepted.ok,true)
    assert.equal(accepted.deltaMs,0)
    const resume=copy(accepted.receipt.resume)
    g.calendar=copy(g.calendar)
    row.input=resume.input
    row.context.admitted=resume.admitted
    Object.assign(row.context.command,{id:resume.id,revision:resume.revision,payload:copy(row.input)})
    g.calendarFrame=frame(g.calendar,row)
    assert.equal(g.calendarFrame.packet.result.ok,true)
    g.health=.48
    g.bleed=1
    noDeathOrCommit(g,deaths)
    g.health=1
    const done=tickWeather(g,1/60)
    assert.equal(done.ok,true)
    assert.deepEqual(done.events.map(e=>e.subjects[1]),['boundary'])
    assert.equal(g.clock,481)
    assert.equal(g.calendar.gameMs,28860000)
    assert.deepEqual(deaths,[])
  })
  test(mode+' still uses the last measured cold biome while a cell is unloaded',()=>{
    const {g,deaths}=retained('0',mode)
    g.space.get(g.p).env={temperature:0,moisture:.5,elevation:2200,biome:'glacier'}
    g.localWeather=null
    climateAt(g)
    g.p=[100000,100000]
    g.health=.1
    g.warmth=0
    g.rain=g.snow=0
    assert.equal(climateAt(g).env.biome,'glacier')
    noDeathOrCommit(g,deaths)
  })
}
test('the exact admitted tick settles perishables before the matching receipt',()=>{
  for(const ends of [[19],[18,19],Array.from({length:19},(_,i)=>i+1)]){
    const g=gameFor('0')
    const row=job('0')
    g.calendar=copy(row.state)
    g.bag.berries=1
    g.perishable.berries=28801900/60000
    for(const end of ends){
      const batch=target(g.calendar,row,end)
      g.calendarFrame=frame(g.calendar,batch)
      const answer=tickWeather(g,(end-g.calendar.tick)/60)
      assert.equal(answer.ok,true)
      assert.equal(g.clock,g.calendar.gameMs/60000)
      assert.equal(g.bag.berries??0,end===19?0:1)
    }
  }
})

test('a synchronous interruption at the shelter alert observes a committed clock and cannot reapply it',()=>{
  const {g,row,deaths}=retained('0','survival')
  g.shelter=[{id:'home',name:'Site',camp:true,p:g.p.slice(),y:g.y,
    sites:[{p:g.p.slice(),lift:0},{p:g.p.slice(),lift:.18}],walls:[],
    wear:8,condition:28,stage:0,next:480.5}]
  const reports=[]
  const alert=function(kind){
    reports.push([kind,this===g,g.clock,g.calendar.gameMs,g.calendar.revision])
    throw Error('interrupted sound')
  }
  g.sound=alert
  assert.throws(()=>tickWeather(g,1/60),/interrupted sound/)
  assert.deepEqual(reports,[['clock',true,481,28860000,1]])
  assert.equal(g.sound,alert)
  assert.deepEqual(deaths,[])
  const after=JSON.stringify([g.shelter,g.stats,effects(g),g.calendar])
  g.calendarFrame=frame(g.calendar,row)
  const replay=tickWeather(g,1/60)
  assert.equal(replay.ok,true)
  assert.equal(replay.fresh,false)
  assert.deepEqual(replay.events,[])
  assert.equal(reports.length,1)
  assert.equal(JSON.stringify([g.shelter,g.stats,effects(g),g.calendar]),after)
})

for(const seed of ['0','00']){
  test('appearance ages once per committed interval across weather controls and retries '+seed,()=>{
    const person=generateAppearance(199,'Athlete')
    person.style.stubble=.12
    for(const rate of [0,1,60]){
      const g=gameFor(seed)
      g.readyAtSpawn()
      g.clock=480
      equipHuman(g,encodeAppearance(person))
      Object.assign(g.humanState,{bruising:.9,wetness:.4})
      assert(setWeather(g,{sky:'Clear',rate}))
      const row=job(seed)
      attach(g,row)
      g.update(1/60,controls())
      assert.equal(g.clock,481)
      const s=g.humanState
      near(s.beardGrowth*10080,1)
      near((.9-s.bruising)*2160,1)
      const {sun,wetness}=s
      near(sun*2160,2/60)
      g.calendarFrame=frame(g.calendar,row)
      g.update(1/60,controls())
      delete g.calendarFrame
      g.update(1/60,controls())
      near(s.beardGrowth*10080,1)
      near((.9-s.bruising)*2160,1)
      assert.equal(s.sun,sun)
      assert(s.wetness<wetness)
    }
  })
}
for(const [start,duration,flight] of [[121,71000,false],[4900,71400,true],[Number.MAX_SAFE_INTEGER-1,1,false]]){
  test('retained time settles the exact absolute expiry or declines an indistinguishable endpoint '+start,()=>{
    const g=gameFor('0')
    g.readyAtSpawn()
    if(flight)assert(beginFlightView(g,g.p.slice(),{alt:108,yaw:88,clock:start/60000}))
    else g.clock=start/60000
    const end=start+duration
    g.bag.berries=1
    g.perishable.berries=end/60000
    const row=job(g.seed)
    Object.assign(row.state,{policy:'retained',gameMs:start,schedule:[{id:'expiry',at:end,reason:'expiry'}]})
    row.state.start.gameMs=start
    Object.assign(row.input,{tick:60,events:['expiry'],gameMs:end})
    Object.assign(row.context,{admitted:60,retainedMs:end})
    row.context.command.payload=copy(row.input)
    attach(g,row)
    const before=JSON.stringify(snapshot(g))
    const result=tickWeather(g,1/60)
    if(start/60000===end/60000){
      assert.equal(result.reason,'clock_drift')
      assert.deepEqual(result.events,[])
      assert.equal(JSON.stringify(snapshot(g)),before)
      return
    }
    assert.equal(result.ok,true)
    assert.equal(g.clock,end/60000)
    assert(!g.bag.berries)
    g.calendarFrame=frame(g.calendar,row)
    const retry=tickWeather(g,1/60)
    assert.equal(retry.ok,true)
    assert.equal(retry.fresh,false)
    assert.deepEqual(retry.events,[])
  })
}

for(const policy of ['exploration','retained']){
  test('fieldwork plans keep the '+policy+' pace across old weather rates',()=>{
    for(const seed of ['0','00']){
      const paths=[]
      for(const rate of [0,1,60]){
        const g=gameFor(seed)
        g.readyAtSpawn()
        g.clock=480
        const start=g.space.get(g.p),right=flat(1,0)
        start.fieldwork={centre:start.origin,materials:{gravel:2,clay:1,sand:2,rush:2}}
        right.fieldwork={centre:right.origin,materials:{gravel:1,clay:1,sand:2,rush:2}}
        g.integrate(right)
        Object.assign(g,{p:[15,0],y:0,bag:{},equip:{},enemies:[],climateControl:{sky:'',rate}})
        const row=job(seed)
        if(policy==='retained'){
          const end=1435*60000,start=end-71400
          g.clock=start/60000
          Object.assign(row.state,{policy,gameMs:start,schedule:[]})
          row.state.start.gameMs=start
          Object.assign(row.input,{tick:60,gameMs:end,events:[]})
          Object.assign(row.context,{admitted:60,retainedMs:end})
          row.context.command.payload=copy(row.input)
        }
        attach(g,row)
        assert.equal(tickWeather(g,1/60).ok,true)
        g.tradeskills={day:g.day,squares:['0:0'],known:[]}
        const plan=gatherWalk(g,'gravel')
        if(policy==='retained'){
          assert.match(plan.reason,/Tomorrow/)
          continue
        }
        assert(!plan.reason,plan.reason)
        assert(plan.legs.length>0)
        paths.push(plan.legs.map(leg=>leg.path.seconds))
      }
      if(policy==='retained')continue
      assert.deepEqual(paths[0],paths[1])
      assert.deepEqual(paths[0],paths[2])
    }
  })
}
