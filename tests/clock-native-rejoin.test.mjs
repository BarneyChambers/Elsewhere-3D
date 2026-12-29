import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {restoreWorld,saveWorld} from '../Elsewhere/src/saves.js'
import {Game} from '../src/game.js'
import {runId} from '../src/saves.js'
import {departures} from '../src/transit.js'
import {tickWeather} from '../src/climate.js'
import {commitAdvanceCalendar} from '../src/world-depth/clock/owner/commit.js'
import {seamAdvanceCalendar} from '../src/world-depth/clock/client/index.js'
import {intentAdvanceCalendar} from '../src/world-depth/clock/client/intent.js'
import {secondaryAdvanceCalendar} from '../src/world-depth/clock/client/secondary.js'
import {syncAdvanceCalendar} from '../src/world-depth/clock/client/sync.js'

const options={cacheScale:.06}
const copy=value=>JSON.parse(JSON.stringify(value))

// Discover the actual lift and station on each side of the save. Neither
// an example placement nor an owner capability comes back in the outbox.
function open(world,mode,saved){
  const lift=world.cityLevels().find(f=>f.transit?.kind==='lift')
  const p=lift.p[0].slice()
  const board=departures(world,{id:lift.id,p})
  const {schema,planKey,role,entity,siteId}=board.stationRole
  assert.equal(siteId,lift.stationId)
  assert.equal(role,lift.id)
  assert.notEqual(siteId,role)
  const seed=world.seed
  // The survivor can reconnect before its first terrain sector streams in.
  const game=new Game({seed,town:board.name,p,centre:p.slice(),yaw:0},{mode,saved})
  if(!saved)game.clock=480
  const id=runId(game)
  const authority={actor:id,payer:id,owner:id,epoch:0,binding:{schema,planKey,role,entity},
    authority:'host',phase:'commit',allowSkip:false}
  return {game,authority,destination:board.trips[0].id}
}

// The command survives a disconnect, but a frame is always obtained
// from a new owner read. Only tickWeather may publish to the live Game.
function prepare(game,authority,admitted,input,held=null){
  const context={...authority,admitted}
  if(game.calendar.policy==='retained')context.retainedMs=input.gameMs
  const offer=intentAdvanceCalendar(game.calendar,input,context,held)
  assert.equal(offer.ok,true,offer.reason)
  assert.equal(offer.send,held===null)
  if(held)assert.deepEqual(offer.request,held)
  return {...context,command:offer.request}
}
function frame(state,context,reason=null){
  const input=context.command.payload
  const result=commitAdvanceCalendar(state,input,context)
  assert.equal(result.reason,reason)
  assert.equal(result.ok,reason===null)
  return copy({input,context,packet:{version:1,result}})
}
function apply(game,phase,action){
  const prior=game.calendar
  const proposal=seamAdvanceCalendar(game,phase)
  assert.equal(game.calendar,prior)
  assert.equal(proposal.ui.action,action)
  const result=tickWeather(game,1/60)
  assert.deepEqual(result,proposal)
  assert.equal(result.next,game.calendar)
  assert.equal(game.clock,game.calendar.gameMs/60000)
  return result
}
function refuse(game,phase,reason,action='request_frame'){
  const state=game.calendar
  const before=[game.clock,game.water,game.food,state.revision,state.cursor]
  const result=apply(game,phase,action)
  assert.equal(result.reason,reason)
  assert.equal(result.ok,false)
  assert.equal(game.calendar,state)
  assert.deepEqual(result.events,[])
  assert.equal(result.ui.status,'refused')
  assert.equal(result.ui.inputLocked,false)
  assert.deepEqual([game.clock,game.water,game.food,state.revision,state.cursor],before)
}

async function rejoin(seed,mode,session){
  const world=new World(seed,options)
  const {game,authority,destination}=open(world,mode)
  const {schema,planKey,role,entity:target}=authority.binding
  const {actor,payer,owner,epoch}=authority
  const start={tick:0,gameMs:28800000,sequence:0,revision:0}
  const schedule=[{id:'boundary',at:28860000,reason:'expiry'},
    {id:'weather',at:28820000,reason:'weather'},
    {id:destination,at:28820000,reason:'departure'}]
  const policy=mode==='explore'?'exploration':'retained'
  game.calendar={schema,planKey,role,target,actor,payer,owner,epoch,mode,session,policy,
    limit:1,start,schedule,history:[],cursor:0,...start}
  refuse(game,'startup','missing_provider')
  const input={tick:600,gameMs:28860000,phase:'step',mode,events:[destination],
    paused:session==='private-host'}
  const first=prepare(game,authority,600,input)
  const negative={...first,command:{...first.command,payload:{...input,tick:-1}}}
  game.calendarFrame=frame(game.calendar,negative,'negative_delta')
  refuse(game,'startup','negative_delta','request_step')
  if(session==='offline'){
    const paused={...first,command:{...first.command,payload:{...input,paused:true}}}
    game.calendarFrame=frame(game.calendar,paused,'paused')
    refuse(game,'startup','paused','resume')
  }
  const delayed=frame(game.calendar,first)
  game.calendarFrame=delayed
  const page=apply(game,'startup','resume_page')
  assert.equal(page.fresh,true)
  const next=page.receipt.resume
  const second=prepare(game,authority,next.admitted,next.input)
  game.calendarFrame=frame(game.calendar,second)
  const middle=apply(game,'refresh','resume_page')
  assert.equal(middle.fresh,true)
  assert.deepEqual([game.calendar.revision,game.calendar.cursor,game.calendar.tick,game.clock],[2,2,0,480])

  const resume=middle.receipt.resume
  const final=prepare(game,authority,resume.admitted,resume.input)
  const progress={local:game.snapshot(),clock:game.calendar,pending:final.command}
  const saved=await saveWorld(world,{progress})
  const lost=frame(game.calendar,final)
  const cold=await restoreWorld(saved,options)
  const {clock,local,pending}=cold.progress
  const {game:joined,authority:host}=open(cold.world,mode,local)
  assert.deepEqual(host.binding,authority.binding)
  assert.deepEqual(clock,game.calendar)
  assert.deepEqual(pending,final.command)
  joined.calendar=clock
  refuse(joined,'rejoin','missing_provider')

  // A delayed packet carries an obsolete next state. A verified replay
  // acknowledges the same old command but cannot restart its second page.
  joined.calendarFrame=delayed
  refuse(joined,'rejoin','result_mismatch')
  const retry={...host,admitted:600,command:first.command}
  if(policy==='retained')retry.retainedMs=input.gameMs
  joined.calendarFrame=frame(clock,retry)
  const stale=apply(joined,'rejoin','refresh_revision')
  assert.equal(stale.fresh,false)
  assert.deepEqual(stale.events,[])
  assert.equal(stale.next,clock)
  assert.deepEqual(stale.receipt,page.receipt)
  const journal=secondaryAdvanceCalendar(clock,stale)
  assert.equal(journal.ok,true)
  assert.equal(journal.value.commandId,second.command.id)
  const current=syncAdvanceCalendar(clock,input,retry,'reconnect')
  assert.deepEqual(current.resume,resume)
  assert.equal(current.display.status,'settling')

  const granted=prepare(joined,host,0,pending.payload,pending)
  joined.calendarFrame=frame(clock,{...granted,authority:'guest'},'guest')
  refuse(joined,'rejoin','guest','sync_host')
  joined.calendarFrame=frame(clock,granted)
  assert.deepEqual(joined.calendarFrame,lost)
  const done=apply(joined,'rejoin',null)
  assert.equal(done.fresh,true)
  assert.equal(done.deltaMs,60000)
  const events=[...page.events,...middle.events,...done.events]
  assert.deepEqual(events.map(e=>[e.subjects[1],e.detail.sequence,e.gameMs]),
    [[destination,1,28820000],['weather',2,28820000],['boundary',3,28860000]])
  assert.equal(new Set(events.map(e=>e.id)).size,3)
  assert.deepEqual([joined.calendar.tick,joined.clock,joined.calendar.revision],[600,481,3])
  const before=copy([joined.clock,joined.water,joined.food,joined.calendar])
  for(const context of [retry,granted]){
    joined.calendarFrame=frame(joined.calendar,context)
    const ack=apply(joined,'refresh',null)
    assert.equal(ack.fresh,false)
    assert.equal(ack.ui.status,'replayed')
    assert.deepEqual(ack.events,[])
    const synced=syncAdvanceCalendar(joined.calendar,context.command.payload,context,'reload')
    assert.equal(synced.resume,null)
    assert.equal(synced.display.revision,3)
    assert.equal(synced.display.status,input.paused?'live_menu':'committed')
    assert.deepEqual(copy([joined.clock,joined.water,joined.food,joined.calendar]),before)
  }
  return {seed,mode,session,role,target,destination,admitted:[first.admitted,second.admitted,granted.admitted],
    events:events.map(e=>e.subjects[1]),minute:joined.clock,revision:joined.calendar.revision,
    staleAction:stale.ui.action,rejoined:done.receipt.local,deltaMs:done.deltaMs}
}

const sessions=[
  ['0','explore','offline'],
  ['00','explore','private-host'],
  ['0','survival','offline'],
  ['00','horde','private-host']
]

for(const [seed,mode,session] of sessions){
  test('calendar rejoins the pending host page at the actual lift on '+seed+' '+mode+' '+session,async t=>{
    t.diagnostic(JSON.stringify(await rejoin(seed,mode,session)))
  })
}
