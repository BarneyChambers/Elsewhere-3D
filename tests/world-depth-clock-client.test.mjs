import test from 'node:test'
import assert from 'node:assert/strict'
import {createWorld} from '../Elsewhere/src/world.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {saveWorld,restoreWorld} from '../Elsewhere/src/saves.js'
import {planRoute,usableRoute} from '../Elsewhere/src/routing.js'
import {resolveRole as lookup} from '../Elsewhere/src/world-depth/resolve.js'
import {resolveRole} from '../Elsewhere/src/world-depth/id/contract.js'
import {PlayClock} from '../src/play-clock.js'
import {advanceCalendar} from '../src/world-depth/clock/contract.js'
import {receiveAdvanceCalendar as receive} from '../src/world-depth/clock/client/receive.js'
import {bindAdvanceCalendar as bind} from '../src/world-depth/clock/client/bind.js'
import {presentAdvanceCalendar as present} from '../src/world-depth/clock/client/present.js'
import {intentAdvanceCalendar as intent} from '../src/world-depth/clock/client/intent.js'
import {unavailableAdvanceCalendar as unavailable} from '../src/world-depth/clock/client/unavailable.js'
import {syncAdvanceCalendar as sync} from '../src/world-depth/clock/client/sync.js'
import {secondaryAdvanceCalendar as secondary} from '../src/world-depth/clock/client/secondary.js'
import {seamAdvanceCalendar} from '../src/world-depth/clock/client/index.js'
import examples from '../src/world-depth/clock/examples.json' with {type:'json'}
import B01 from './role-calendar/B01.json' with {type:'json'}
import savedB02 from './role-calendar/B02.json' with {type:'json'}
import savedB03 from './role-calendar/B03.json' with {type:'json'}
import savedB04 from './role-calendar/B04.json' with {type:'json'}
import savedB05 from './role-calendar/B05.json' with {type:'json'}
import savedB06 from './role-calendar/B06.json' with {type:'json'}
import savedB07 from './role-calendar/B07.json' with {type:'json'}

import {liveExample} from './survey-replay.mjs'

const [B02,B03,B04,B05,B06,B07]=[savedB02,savedB03,savedB04,savedB05,savedB06,savedB07].map(liveExample)
const copy=value=>JSON.parse(JSON.stringify(value))
const ids=result=>result.events.map(event=>event.subjects[1])
const phases=['startup','refresh','rejoin']
const options={cacheScale:.06}

// Include the fixture, seed and exact field in a failed comparison. Reject extra
// wire fields as well as missing ones, including changes within nested history.
function exact(actual,expected,path){
  if(expected===null||typeof expected!=='object')return assert.equal(actual,expected,path)
  assert.ok(actual!==null&&typeof actual==='object',path)
  assert.equal(Array.isArray(actual),Array.isArray(expected),path)
  if(Array.isArray(expected))assert.equal(actual.length,expected.length,path+'.length')
  assert.deepEqual(Object.keys(actual).sort(),Object.keys(expected).sort(),path+' keys')
  fields(actual,expected,path)
}
function fields(actual,expected,path){
  for(const key of Object.keys(expected))exact(actual[key],expected[key],path+'.'+key)
}
function packet(state,input,context){
  return {version:1,result:copy(advanceCalendar(state,input,context))}
}
function game(state,input,context,reply=packet(state,input,context)){
  return {calendar:state,seed:JSON.parse(state.planKey)[1],savedGenerator:GENERATOR_ID,
    mode:state.mode,minutes:state.gameMs/60000,calendarFrame:{input,context,packet:reply}}
}
function hostFor(context,input){
  return {...context,command:{...context.command,payload:input}}
}
function authFor(context,changes={}){
  const {command,...auth}=context
  return {...auth,...changes}
}
function seam(view,phase){
  const before=copy(view)
  const proposed=seamAdvanceCalendar(view,phase)
  exact(view,before,phase+'.unpublished')
  exact(proposed,unavailable(view),phase+'.binding')
  return proposed
}
function refused(view,phase,{reason,field,action}){
  const result=seam(view,phase)
  fields(result,{ok:false,events:[],reason,fresh:false,deltaMs:0},phase+'.refusal')
  assert.equal(result.next,view.calendar)
  assert.equal(result.receipt.field,field)
  fields(result.ui,{status:'refused',action,preview:null,inputLocked:false},phase+'.recovery')
  return result
}
function checkpoint(row){
  const {state,context,expected}=row
  return {...state,...expected.changes,history:[{command:context.command,receipt:expected.receipt}]}
}
function accepted(row,result,path){
  const {state,expected}=row
  exact(result.next,checkpoint(row),path+'.next')
  fields(result,{ok:true,reason:null,events:expected.events,receipt:expected.receipt},path)
  assert.equal(result.next.history.length,expected.receiptCount)
  assert.equal(result.next.gameMs-state.gameMs,expected.deltaMs)
  if('fresh' in expected){
    fields(result,{fresh:expected.fresh,deltaMs:expected.deltaMs,minutes:expected.minutes},path)
  }
  if('ui' in expected)exact(result.ui,expected.ui,path+'.ui')
}
function short(result){
  const {hour,minute}=result.receipt.local
  const {gameMs,revision,sequence,tick}=result.next
  const clock=[hour,minute].map(n=>String(n).padStart(2,'0')).join(':')
  return {clock,deltaMs:result.receipt.interval.leadingMs,gameMs,id:result.receipt.commandId,
    revision,sequence,settled:ids(result),tick}
}

// K02 and B01 predate the current generator. Keep the originals byte-for-byte
// equivalent as data. They are valid owner transactions on their own world.
function previous(){
  exact(examples,B03.examples,'K02')
  for(const row of examples.cases){
    const {state,input,context,expected,negative}=row
    const path='K02.'+row.seed
    const result=advanceCalendar(state,input,context)
    exact(result,{ok:true,next:{...state,...expected.changes},events:expected.events,
      reason:null,receipt:expected.receipt},path)
    assert.equal(result.next.history.length,expected.receiptCount)
    exact(receive(state,input,context,packet(state,input,context)),result,path+'.wire')
    const denied=advanceCalendar(state,negative.input,hostFor(context,negative.input))
    assert.equal(denied.next,state)
    assert.equal(denied.reason,negative.reason)
    assert.equal(denied.receipt.field,negative.field)
    exact(denied.events,negative.events,path+'.negative.events')
    assert.equal(state.history.length,negative.receiptCount)
    assert.notEqual(JSON.parse(state.planKey)[0],GENERATOR_ID)
    refused(game(state,input,context),'startup',{reason:'wrong_world',field:'game.seed',action:'open_world'})
  }
}

function outbox(state,input,auth){
  const proposal=intent(state,input,auth)
  assert.equal(proposal.ok,true,proposal.reason)
  assert.equal(proposal.send,true)
  assert.deepEqual(proposal.events,[])
  const request=copy(proposal.request)
  exact(intent(state,input,auth,request),{...proposal,send:false},'pending')
  const host={...auth,command:request}
  const wire=packet(state,input,host)
  const result=intent(state,input,auth,request,wire)
  assert.equal(result.ok,true,result.reason)
  exact(result,wire.result,'outbox.result')
  return {proposal,host,wire,result}
}

function requests(id,row){
  const {state,input,context,negative,expected,follow}=row
  const first=outbox(state,input,context)
  const denied=intent(state,negative.input,context)
  exact(denied,{...negative.result,next:state},id+'.negative')
  const saved=copy(first.result.next)
  const second=outbox(saved,follow.input,{...context,...follow.context})
  const replay=intent(second.result.next,input,context,first.proposal.request)
  assert.equal(replay.ok,true)
  assert.equal(replay.next,second.result.next)
  assert.deepEqual(replay.events,[])
  exact(replay.receipt,first.result.receipt,id+'.historical')
  if(id==='B04'){
    exact(first.proposal,expected,id+'.request')
    exact(short(first.result),row.result,id+'.result')
    exact(short(second.result),follow.result,id+'.follow')
  }else{
    exact(secondary(state,denied),negative.secondary,id+'.refusal')
    const journal=secondary(state,first.result)
    exact(journal,expected,id+'.journal')
    const {events,...resolution}=row.resolution
    fields(journal.value,resolution,id+'.resolution')
    assert.equal(first.result.events.length,events.length)
    events.forEach((event,i)=>fields(first.result.events[i],event,id+'.event.'+i))
    exact(secondary(saved,second.result),follow.expected,id+'.follow')
    exact(secondary(second.result.next,replay),follow.expected,id+'.replay')
    fields(secondary(second.result.next,first.result),row.stale,id+'.stale')
  }
}

function literal(id,row){
  if(id==='B04'||id==='B07')return requests(id,row)
  const {state,input,context,negative,expected}=row
  const path=id+'.'+row.seed
  const run=(value,host,wire=packet(state,value,host))=>{
    if(id==='B01')return receive(state,value,host,wire)
    if(id==='B02')return bind(game(state,value,host,wire))
    if(id==='B03')return present(state,value,host,wire)
    if(id==='B05')return unavailable(game(state,value,host,wire))
    assert.equal(id,'B06')
    return sync(state,value,host,'reload')
  }
  const result=run(input,context)
  const denied=run(negative.input,negative.context??hostFor(context,negative.input))
  if(id==='B03'||id==='B06'){
    exact(result,expected,path)
    exact(denied,negative.result,path+'.negative')
    if(id==='B06'){
      exact(present(state,input,context,packet(state,input,context)),row.presentation,path+'.display')
      for(const route of row.lifecycle){
        exact(sync(state,input,context,route),expected,path+'.'+route)
        const replay=sync(result.next,input,context,route)
        assert.equal(replay.next,result.next)
        assert.deepEqual(replay.events,[])
        exact(replay.receipt,result.receipt,path+'.'+route+'.receipt')
      }
    }
    return
  }
  accepted(row,result,path)
  assert.equal(denied.next,state)
  if(id==='B01'){
    exact(denied,{...negative.result,next:state},path+'.negative')
    const wire=packet(state,input,context)
    exact(run(input,context,{...wire,version:row.unknown.version}),
      {...row.unknown.result,next:state},path+'.version')
    wire.result.next.gameMs++
    exact(run(input,context,wire),{...row.mismatch,next:state},path+'.mismatch')
  }else{
    assert.equal(denied.reason,negative.reason)
    assert.equal(denied.receipt.field,negative.field)
    if(id==='B02'){
      exact(denied.events,negative.events,path+'.negative.events')
      assert.equal(denied.next.history.length,negative.receiptCount)
    }else{
      exact(denied,{ok:negative.ok,next:state,events:[],reason:negative.reason,
        receipt:negative.receipt,ui:negative.ui,fresh:negative.fresh,deltaMs:negative.deltaMs},
        path+'.negative')
    }
  }
}

test('A-CLOCK.B08',async t=>{
  const fixtures={B01,B02,B03,B04,B05,B06,B07}
  const originals=copy({examples,...fixtures})
  previous()
  const compared=[]
  for(const [id,vector] of Object.entries(fixtures)){
    assert.equal(vector.version,1)
    for(const row of vector.cases??[vector]){
      literal(id,row)
      compared.push([id,row.seed])
    }
  }
  exact(compared,[['B01','0'],['B02','0'],['B02','00'],['B03','0'],['B04','0'],
    ['B05','0'],['B05','00'],['B06','0'],['B07','0']],'fixture order')
  const [a,b,bAgain,aAgain]=await controls()
  exact(aAgain,a,'0.reverse')
  exact(bAgain,b,'00.reverse')
  assert.notEqual(a.key,b.key)
  assert.notEqual(a.target,b.target)
  assert.notDeepEqual(a.position,b.position)
  exact({examples,...fixtures},originals,'literal inputs after reload')
  t.diagnostic(JSON.stringify({ticket:'A-CLOCK.B08',version:examples.version,compared,
    order:['0','00','00','0'],observed:[a,b]}))
})

// Regenerate the public stop and its lift before granting a calendar command.
// Only the result of the current ID owner supplies a role to the host.
function survey(world,row){
  const {seed}=row
  assert.equal(world.seed,seed)
  assert.equal(world.generatorId,GENERATOR_ID)
  assert.equal(world.generatorId,B05.source.generator)
  const key=JSON.stringify([world.generatorId,world.seed,'world',1])
  const all=world.cityLevels()
  const stops=all.filter(f=>f.transit?.kind==='station')
  const stop=stops[0]
  const lift=all.find(f=>f.transit?.kind==='lift'&&f.stationId===stop.id)
  assert.equal(lift.transit.station,stop.id)
  const [x,z]=stop.p[0]
  const at=[x,stop.transit.platform,z]
  const role=lift.id,level=stop.stratum.level,siteId=stop.id,slot=0
  const entity=JSON.stringify([key,'entity',siteId,slot])
  const plan={version:1,key,seed,bindings:[
    {role:siteId,id:entity,siteId,level,slot,at},{role,slot,aliasOf:siteId}]}
  const prior={planKey:key,revision:0}
  const request={schema:1,planKey:key,role,entity,level,slot}
  const answer=resolveRole(prior,request,{pair:B05.origin.release,plan,lookup})
  assert.equal(answer.ok,true,answer.reason)
  assert.equal(answer.next,prior)
  assert.deepEqual(answer.events,[])
  const {receipt}=answer
  const route=planRoute(world,lift.p[0],[receipt.at[0],receipt.at[2]],
    {mode:'walk',floors:{startLevel:0,endLevel:receipt.level}})
  assert.ok(usableRoute(route))
  const transfer=route.legs.find(leg=>leg.role==='lift')
  assert.equal(transfer.from.level,0)
  assert.equal(transfer.to.level,level)
  assert.equal(transfer.to.y,receipt.at[1])
  assert.ok(route.seconds>0&&route.metres>0&&route.snap.every(distance=>distance<4))
  const observed={seed,station:stop.transit.name,stops:stops.length,receipt,
    access:{entry:lift.p[0],transfer:transfer.id,street:transfer.from,platform:transfer.to,
      metres:route.metres,seconds:route.seconds,snap:route.snap,points:route.p}}
  exact(observed,row.survey,'B05.'+seed+'.survey')
  const binding={schema:1,planKey:receipt.planKey,role:receipt.role,entity:receipt.entity}
  exact(binding,row.context.binding,'B05.'+seed+'.binding')
  return {binding,observed}
}

function provider(view,phase){
  const missing={...view,calendarFrame:null}
  const absent=refused(missing,phase,
    {reason:'missing_provider',field:'game.calendarFrame',action:'request_frame'})
  assert.equal(absent.recovery,true)
  const changed=copy(view)
  changed.calendarFrame.packet.result.next.gameMs++
  refused(changed,phase,{reason:'result_mismatch',field:'packet.result',action:'request_frame'})
  const wrong=copy(view)
  wrong.calendarFrame.packet.version=B01.unknown.version
  refused(wrong,phase,{reason:'unknown_version',field:'packet.version',action:'request_frame'})
  const incomplete=copy(view)
  delete incomplete.calendarFrame.packet
  refused(incomplete,phase,{reason:'invalid_frame',field:'game.calendarFrame',action:'request_frame'})
  const denied=refused({...view,seed:view.seed==='0'?'00':'0'},phase,
    {reason:'wrong_world',field:'game.seed',action:'open_world'})
  assert.equal(denied.recovery,true)
  const granted=seam(view,phase)
  assert.equal(granted.ok,true,granted.reason)
  return granted
}

function policies(row,context){
  const {state,input,negative}=row
  const denied=game(state,negative.input,hostFor(context,negative.input))
  const first=refused(denied,'startup',negative)
  exact(refused(copy(denied),'refresh',negative),first,'negative.retry')
  exact(first.ui,negative.ui,'negative.recovery')
  const paused=B05.paused.input
  const menu=hostFor(context,paused)
  const solo=refused(game(state,paused,menu),'refresh',B05.paused)
  const guest=refused(game(state,input,{...context,authority:B05.guest.authority}),'refresh',B05.guest)
  refused({...game(state,input,context),serverReplica:true},'rejoin',B05.replica)
  const badRole={...context,binding:{...context.binding,role:row.survey.receipt.canonicalRole}}
  refused(game(state,input,badRole),'refresh',
    {reason:'wrong_role',field:'context.binding',action:'open_world'})
  refused(game(state,input,{...context,admitted:context.admitted-1}),'refresh',
    {reason:'admission_mismatch',field:'context.admitted',action:'request_step'})
  const live={...state,session:'private-host'}
  const result=seam(game(live,paused,menu),'refresh')
  assert.equal(result.ok,true,result.reason)
  assert.equal(result.next.gameMs,B06.live.gameMs)
  assert.deepEqual(ids(result),['boundary'])
  assert.equal(present(live,paused,menu,packet(live,paused,menu)).status,B06.live.status)

  const modes=[]
  for(const test of B05.retained){
    const {session,input,admitted,retainedMs}=test
    const retained={...state,policy:'retained',mode:input.mode,session}
    const host={...hostFor(context,input),admitted,retainedMs}
    const actual=seam(game(retained,input,host),'refresh')
    assert.equal(actual.ok,true,actual.reason)
    assert.equal(actual.deltaMs,test.deltaMs)
    assert.equal(actual.next.gameMs,retainedMs)
    assert.equal(actual.next.tick,input.tick)
    assert.deepEqual(ids(actual),['boundary'])
    const drift={...host,retainedMs:test.invalidRetainedMs}
    refused(game(retained,input,drift),'refresh',test.negative)
    modes.push([input.mode,session,actual.deltaMs])
  }
  return {negative:first.reason,solo:solo.reason,guest:guest.reason,live:result.deltaMs,modes}
}

function duplicate(state,input,context,receipt,phase='rejoin'){
  const result=seam(game(state,input,context),phase)
  assert.equal(result.next,state)
  fields(result,{ok:true,receipt,events:[],fresh:false,deltaMs:0,ui:B05.replayUI},phase+'.duplicate')
  return result
}

// Cut after the host calculates the second proposal and before publication.
// Carry the committed clock and pending command only. Restore authority and
// role binding from the current host, never from the saved command.
async function resume(world,row,context,first){
  const clock=copy(first.next)
  const {input,admitted,command}=B05.follow
  const queued=outbox(clock,input,authFor(context,{admitted}))
  fields(queued.proposal.request,command,'follow.request')
  const before=game(clock,input,queued.host,queued.wire)
  const preview=provider(before,'refresh')
  assert.equal(preview.next.gameMs,input.gameMs)
  assert.equal(preview.deltaMs,20000)
  exact(preview.next,queued.result.next,'follow.proposal')
  assert.equal(clock.revision,1)
  const progress={clock,last:copy(first.receipt),pending:copy(queued.proposal.request)}
  const saved=await saveWorld(world,{progress})
  const cold=await restoreWorld(saved,options)
  exact(cold.progress,progress,'restore.saved')
  const {clock:prior,last,pending}=cold.progress
  exact(prior.history.at(-1).receipt,last,'restore.last')
  const {binding}=survey(cold.world,row)
  const auth=authFor(context,{admitted,binding})
  const waiting=intent(prior,pending.payload,auth,pending)
  exact(waiting,{...queued.proposal,send:false},'restore.outbox')
  const host={...auth,command:pending}
  const reopened=game(prior,pending.payload,host)
  const resumed=provider(reopened,'rejoin')
  exact(resumed,preview,'restore.calculated')
  const reconciled=sync(prior,pending.payload,host,'reconnect')
  exact(reconciled.next,resumed.next,'restore.host.next')
  exact(reconciled.receipt,resumed.receipt,'restore.host.receipt')
  exact(reconciled.events,resumed.events,'restore.host.events')
  exact(cold.progress,progress,'restore.unpublished')
  const committed=copy(resumed.next)
  assert.equal(committed.revision,2)
  assert.equal(committed.sequence,1)
  assert.equal(committed.history.length,2)
  assert.deepEqual(resumed.events,[])
  duplicate(committed,input,host,resumed.receipt)
  const initialHost={...context,binding}
  const historical=duplicate(committed,row.input,initialHost,last)
  const display=present(committed,row.input,initialHost,packet(committed,row.input,initialHost))
  exact(display.receipt,resumed.receipt,'restore.visible')
  exact(display.acknowledgement,last,'restore.previous')
  assert.equal(secondary(committed,historical).value.revision,2)
  exact((await restoreWorld(saved,options)).progress,progress,'restore.original')
  return {revision:committed.revision,settlements:committed.sequence,gameMs:committed.gameMs}
}

function pageView(result){
  const {cursor,gameMs,revision,sequence,tick}=result.next
  return {action:result.ui.action,deltaMs:result.deltaMs,events:ids(result),fresh:result.fresh,
    cursor,gameMs,revision,sequence,tick}
}

function pages(row,context){
  for(const example of [B05.page,B05.interleaving]){
    const state={...row.state,schedule:example.schedule,limit:B05.page.limit}
    const firstHost=hostFor(context,example.input)
    const first=seam(game(state,example.input,firstHost),'refresh')
    assert.equal(first.ok,true,first.reason)
    exact(first.ui,B05.page.ui,'page.recovery')
    const pending=copy(first.next)
    const replay=seam(game(pending,example.input,firstHost),'rejoin')
    assert.equal(replay.next,pending)
    fields(pageView(replay),B05.page.duplicate,'page.duplicate')
    if(example===B05.page)exact(first.receipt.resume,example.resume,'page.continuation')
    const ordered=ids(first)
    let current=first
    for(let index=1;index<example.ids.length;index++){
      const next=current.receipt.resume
      assert.equal(next.admitted,0)
      const saved=copy(current.next)
      const auth=authFor(context,{admitted:next.admitted})
      const admitted=outbox(saved,next.input,auth)
      assert.equal(admitted.host.command.id,next.id)
      current=seam(game(saved,next.input,admitted.host,admitted.wire),'rejoin')
      assert.equal(current.ok,true,current.reason)
      assert.equal(current.events.length,1)
      ordered.push(...ids(current))
      if(current.next.pending){
        const outdated=seam(game(current.next,example.input,firstHost),'refresh')
        assert.equal(outdated.next,current.next)
        assert.deepEqual(outdated.events,[])
        exact(outdated.ui,example.outdatedUI,'page.outdated')
      }
    }
    exact(ordered,example.ids,'page.chronological')
    assert.equal(current.receipt.resume,undefined)
    assert.equal(current.next.pending,undefined)
    if(example===B05.page)fields(pageView(current),example.completion,'page.complete')
    const done=duplicate(current.next,example.input,firstHost,first.receipt)
    fields(pageView(done),B05.page.completedReplay,'page.historical')
  }
}

function terminal(result){
  const {gameMs,cursor,sequence}=result.next
  const {local,settled,reconcile}=result.receipt
  return {gameMs,cursor,sequence,local,settled,reconcile}
}

// A skip belongs to its own owner. The step seam must refuse the same verified
// response while sync reconciles it without spending any extra active ticks.
async function journeys(world,row,context,first){
  const {state}=row
  const finish=terminal(first)
  const advance=(clock,example,route)=>{
    const {input}=example
    const {host,result}=outbox(clock,input,authFor(context,example.context))
    const through=sync(clock,input,host,route)
    exact(through.next,result.next,route+'.next')
    exact(through.events,result.events,route+'.events')
    const frame=game(clock,input,host)
    if(input.phase==='step'){
      const actual=seam(frame,'refresh')
      exact(actual.next,result.next,route+'.step')
    }else{
      assert.equal(result.next.tick,clock.tick)
      refused(frame,'refresh',B05.nonStep)
    }
    return result
  }
  const middle=advance(state,B07.split,'reload')
  assert.equal(middle.next.gameMs,28830000)
  assert.deepEqual(middle.events,[])
  const end=advance(middle.next,{input:row.input,context:B07.split.context},'reconnect')
  exact(terminal(end),finish,'continuous')
  assert.equal(end.next.tick,600)
  const sleeping=advance(state,B04.sleep,'unload')
  assert.deepEqual(sleeping.events,[])
  const copyOfSleep={clock:sleeping.next,last:sleeping.receipt}
  const saved=await saveWorld(world,{progress:copyOfSleep})
  const cold=await restoreWorld(saved,options)
  exact(cold.progress,copyOfSleep,'rest.interruption')
  exact(survey(cold.world,row).binding,context.binding,'rest.binding')
  const awake=advance(cold.progress.clock,B04.wake,'reconnect')
  const trips=[awake,advance(state,B04.travel,'reload'),advance(state,B04.unload,'unload')]
  exact(trips.map(trip=>trip.receipt.phase),B07.skips.phases,'skip.phases')
  for(const trip of trips){
    exact(terminal(trip),finish,trip.receipt.phase+'.terminal')
    assert.deepEqual(ids(trip),['boundary'])
    assert.equal(trip.next.tick,0)
  }
}

async function control(seed){
  const row=B05.cases.find(item=>item.seed===seed)
  const world=createWorld(seed,options)
  const {binding,observed}=survey(world,row)
  const {state,input}=row
  fields(state,{tick:0,gameMs:28800000,sequence:0,revision:0,history:[],
    planKey:binding.planKey,role:binding.role,target:binding.entity},seed+'.start')
  const auth=authFor(row.context,{binding})
  const {host,wire,result}=outbox(state,input,auth)
  exact(host,row.context,seed+'.request')
  assert.equal(host.admitted,600)
  assert.equal(input.tick,600)
  const view=game(state,input,host,wire)
  const first=provider(view,'startup')
  exact(seamAdvanceCalendar(view),first,'implicit refresh')
  accepted(row,first,seed+'.startup')
  exact(first.next,result.next,seed+'.owner')
  exact(first.receipt.local,{year:1,day:1,weekday:1,hour:8,minute:1},'Monday 08:01')
  assert.equal(first.deltaMs,host.admitted*100)
  assert.equal(first.next.gameMs,28860000)
  assert.equal(first.next.tick,600)
  assert.equal(first.next.sequence,1)
  assert.equal(first.events.length,1)
  fields(first.events[0],{tick:600,gameMs:28860000,kind:'deadline',subjects:[binding.entity,'boundary'],
    detail:{reason:'expiry',sequence:1}},seed+'.deadline')
  assert.deepEqual(first.receipt.reconcile,['needs','queues','reservations','weather'])
  assert.equal(view.calendar,state)
  assert.equal(state.history.length,0)
  const projected=present(state,input,host,wire)
  assert.equal(projected.text,B06.expected.display.text)
  exact(projected.units,B06.expected.display.units,'units')
  assert.equal(projected.deltaMs,60000)
  assert.equal(projected.version,wire.version)
  const journal=secondary(state,first)
  exact(journal,B07.expected,seed+'.journal')
  const published=copy(first.next)
  const again=duplicate(published,input,host,first.receipt,'refresh')
  exact(secondary(published,again),journal,'journal.duplicate')
  refused(game(published,input,host,wire),'rejoin',
    {reason:'result_mismatch',field:'packet.result',action:'request_frame'})

  const policiesSeen=policies(row,host)
  pages(row,host)
  const restored=await resume(world,row,host,first)
  await journeys(world,row,host,first)
  return {seed,key:binding.planKey,target:binding.entity,station:observed.station,
    position:observed.receipt.at,metres:observed.access.metres,input,version:wire.version,
    deltaMs:first.deltaMs,clock:projected.text,deadline:first.events[0].id,policiesSeen,restored}
}

async function controls(){
  // Traverse in both orders without concurrent worlds sharing a mutable provider.
  const observations=[]
  for(const seed of ['0','00','00','0'])observations.push(await control(seed))
  return observations
}

test('A-CLOCK.B08 refuses a missing checkpoint and an unknown phase before reading any reply',()=>{
  const {state,input,context}=B05.cases[0]
  const view=game(state,input,context)
  delete view.calendar
  for(const phase of phases){
    refused(view,phase,{reason:'missing_checkpoint',field:'game.calendar',action:'restore_checkpoint'})
  }
  const candidate={calendar:state,get calendarFrame(){return assert.fail('read during invalid phase')}}
  const denied=seamAdvanceCalendar(candidate,'other')
  fields(denied,{ok:false,reason:'invalid_phase',events:[],deltaMs:0,fresh:false},'phase')
  assert.equal(denied.next,state)
  assert.equal(denied.receipt.field,'phase')
})

test('A-CLOCK.B08 keeps the play-clock cap without banking rejected wall time',()=>{
  const clock=new PlayClock()
  clock.reset(0)
  assert.equal(clock.frame(1000),.082)
  assert.equal(clock.steps,3)
  assert.equal(clock.frame(1000),0)
  assert.equal(clock.steps,0)
  assert.equal(clock.frame(1010),.01)
  assert.equal(clock.steps,1)
})
