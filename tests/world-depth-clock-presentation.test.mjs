import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import examples from '../src/world-depth/clock/examples.json' with {type:'json'}
import {World} from '../Elsewhere/src/world.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {resolveRole} from '../Elsewhere/src/world-depth/resolve.js'
import {readResolveRole} from '../Elsewhere/src/world-depth/id/owner/read.js'
import {saveWorld,restoreWorld} from '../Elsewhere/src/saves.js'
import {advanceCalendar} from '../src/world-depth/clock/contract.js'
import {receiveAdvanceCalendar} from '../src/world-depth/clock/client/receive.js'
import {presentAdvanceCalendar} from '../src/world-depth/clock/client/present.js'
import {Game} from '../src/game.js'
import {PlayClock} from '../src/play-clock.js'
import {MINUTES_PER_SECOND,celestial,horizon,tickWeather} from '../src/climate.js'
import {pad2,tile,tileKey} from '../src/geo.js'
import {Sound} from '../src/audio.js'
import {departures,arrival} from '../src/transit.js'

const copy=x=>JSON.parse(JSON.stringify(x))
const digest=x=>createHash('sha256').update(typeof x==='string'?x:JSON.stringify(x)).digest('hex')

// Read the station and its accessible lift before requesting a clock grant.
function place(seed,pair){
  const world=new World(seed,{cacheScale:.06})
  assert.equal(world.generatorId,pair.generator)
  assert.equal(world.seed,seed)
  const features=world.cityLevels()
  const site=features.find(f=>f.transit?.kind==='station')
  const lift=features.find(f=>f.transit?.kind==='lift'&&f.stationId===site.id)
  const level=site.stratum.level,code=lift.transit.code
  const access=features.find(f=>f.id===site.id+'/access/'+code)
  const transfer=features.find(f=>f.id===lift.id+'/'+level)
  const exit=lift.transit.levels.find(x=>x.level===level)
  assert.equal(lift.tags.wheelchair,'yes')
  assert.equal(transfer.tags.foot,'yes')
  assert.equal(transfer.tags.wheelchair,'yes')
  assert.deepEqual(access.p.at(-1),lift.p[0])
  assert.deepEqual(transfer.p[0],lift.p[0])
  assert.deepEqual(transfer.p.at(-1),exit.p)
  assert.equal(exit.y,site.transit.platform)
  const key=JSON.stringify([pair.generator,seed,'world',1])
  const entity=JSON.stringify([key,'entity',site.id,0])
  const at=[site.p[0][0],exit.y,site.p[0][1]]
  const plan={key,version:1,seed,bindings:[
    {role:site.id,siteId:site.id,id:entity,slot:0,level,at},
    {role:lift.id,slot:0,aliasOf:site.id}
  ]}
  function read(role){
    const result=readResolveRole({planKey:key,revision:0},
      {role,planKey:key,schema:1,entity,slot:0,level},
      {world,pair,plan,lookup:resolveRole})
    assert.equal(result.ok,true)
    assert.equal(result.receipt.role,role)
    assert.equal(result.receipt.entity,entity)
    assert.deepEqual(result.receipt.at,at)
    return result.receipt
  }
  const alias=read(lift.id),canonical=read(site.id)
  assert.equal(alias.canonicalRole,canonical.role)
  assert.notEqual(alias.progressKey,canonical.progressKey)
  return {world,identity:{alias,canonicalProgress:canonical.progressKey,
    publicRoute:[access.id,lift.id,transfer.id,site.id],street:lift.p[0],exit:exit.p}}
}

function bind(example,identity){
  const {state,input,context}=copy(example)
  const {role,entity,planKey}=identity.alias
  Object.assign(state,{role,target:entity,planKey})
  Object.assign(context.binding,{role,entity,planKey})
  Object.assign(context.command,{target:entity,world:planKey})
  return {state,input,context}
}

function present({state,input,context}){
  const result=advanceCalendar(state,input,context)
  const packet=copy({version:1,result})
  const read=receiveAdvanceCalendar(state,input,context,packet)
  assert.deepEqual(read,result)
  const view=presentAdvanceCalendar(state,input,context,packet)
  assert.deepEqual(view.events,[])
  return {result,view}
}

function legacy(world,identity){
  const {street}=identity
  const start={seed:world.seed,town:world.home.name,p:street,centre:world.home.p,yaw:0}
  const frame=new PlayClock()
  assert.equal(frame.frame(1000),.082)
  assert.equal(frame.frame(1000),0)
  const audio=new Sound({mute:true})
  const game=new Game(start,{mode:'survival',testKit:false})
  const initial=game.clock
  audio.active(false)
  frame.frame(1020)
  frame.advance({game,playing:false},1020)
  assert.equal(audio.live,false)
  assert.equal(game.clock,initial)
  audio.active(true)
  assert.equal(audio.live,true)
  assert.equal(game.clock,initial)
  const observed={}
  for(const mode of ['explore','survival','horde']){
    const g=new Game(start,{mode,testKit:false})
    const before=g.clock
    frame.reset(0)
    for(let i=1;i<=60;i++)tickWeather(g,frame.frame(i*1000/60))
    const deltaMs=Math.round((g.clock-before)*60000)
    assert.equal(deltaMs,Math.round(MINUTES_PER_SECOND*60000))
    const args=bind(examples.cases[0],identity)
    Object.assign(args.state,{mode,policy:'retained',schedule:[]})
    Object.assign(args.input,{mode,tick:60,gameMs:args.state.gameMs+deltaMs,events:[]})
    Object.assign(args.context,{admitted:60,retainedMs:args.input.gameMs})
    args.context.command.payload=copy(args.input)
    const {view}=present(args)
    assert.equal(view.ok,true)
    assert.equal(view.deltaMs,deltaMs)
    assert.equal(view.receipt.mode,mode)
    observed[mode]=[before,g.clock,deltaMs,view.text]
  }
  return {observed,pausedClock:game.clock,muted:audio.opts.mute,ready:audio.live}
}

async function observe(example){
  const seed=example.seed
  const pair={generator:GENERATOR_ID,game:'elsewhere3d/2',atlas:GENERATOR_ID,pin:GENERATOR_ID}
  const {world,identity}=place(seed,pair)
  const {alias,street}=identity
  const board=departures(world,{id:alias.role,p:street.slice()})
  assert.equal(board.id,alias.siteId)
  assert(board.trips.length>0)
  const trip=board.trips[0],destination=arrival(world,trip)
  assert(destination.every(Number.isFinite))
  const original=copy(example)
  const historical=present(example)
  assert.deepEqual(historical.view.receipt,example.expected.receipt)
  assert.deepEqual(historical.result.events,example.expected.events)
  assert.deepEqual(example,original)
  const args=bind(example,identity)
  const {result:first,view}=present(args)
  assert.equal(first.ok,true)
  assert.equal(view.status,example.input.paused?'live_menu':'committed')
  assert.equal(view.receipt.grant.role,alias.role)
  assert.equal(view.receipt.grant.target,alias.entity)
  assert.equal(view.receipt.planKey,alias.planKey)
  assert.equal(view.deltaMs,60000)
  assert.deepEqual(view.receipt.settled,historical.view.receipt.settled)
  assert.equal(first.events.filter(e=>e.subjects[1]==='boundary').length,1)
  const label=pad2(view.receipt.local.hour)+':'+pad2(view.receipt.local.minute)
  assert.equal(label,'08:01')
  assert(view.text.endsWith(label))
  const sky=celestial(world.s,view.receipt.gameMs/60000,street[1])
  const dawn=horizon(world.s,0,street[1],false)
  assert(Math.abs(celestial(world.s,dawn,street[1]).sun[1])<1e-12)
  assert.notEqual(sky.sun[1],celestial(world.s,args.state.gameMs/60000,street[1]).sun[1])
  const oldBinding=copy(args)
  oldBinding.context.binding=original.context.binding
  assert.equal(present(oldBinding).view.reason,'wrong_role')

  // Save an already accepted receipt and the next uncommitted request.
  const next=copy(args)
  next.state=copy(first.next)
  Object.assign(next.input,{gameMs:28880000,tick:800,events:['future']})
  next.context.admitted=200
  Object.assign(next.context.command,{id:'calendar-2',revision:1,tick:600,payload:copy(next.input)})
  const saved=await saveWorld(world,{progress:next})
  const discarded=advanceCalendar(next.state,next.input,next.context)
  assert.equal(discarded.ok,true)
  assert.equal(discarded.next.revision,2)
  assert.equal(next.state.history.length,1)
  assert.deepEqual(next.state.history[0].receipt,first.receipt)
  assert.equal(await saveWorld(world,{progress:next}),saved)
  const {world:reloaded,progress}=await restoreWorld(saved,{cacheScale:.06})
  assert.equal(reloaded.seed,seed)
  assert.deepEqual(progress,next)
  assert.equal(await saveWorld(reloaded,{progress}),saved)
  const recovered=present(progress)
  assert.deepEqual(recovered.result,discarded)
  const published=await saveWorld(reloaded,{progress:{...progress,state:recovered.result.next}})
  const reopened=await restoreWorld(published,{cacheScale:.06})
  const again=present(reopened.progress)
  assert.deepEqual(again.view,recovered.view)
  assert.equal(again.result.next,reopened.progress.state)
  assert.deepEqual(again.result.events,[])
  assert.equal(await saveWorld(reopened.world,{progress:reopened.progress}),published)
  assert.deepEqual([...first.events,...recovered.result.events,...again.result.events].map(e=>e.subjects[1]),
    ['a-depart','z-weather','boundary','future'])
  const delayed=present({...args,state:reopened.progress.state})
  assert.deepEqual(delayed.view.receipt,recovered.view.receipt)
  assert.deepEqual(delayed.view.acknowledgement,view.receipt)
  return {seed,identity,legacy:legacy(world,identity),label,solar:{numericSeed:world.s,
    south:street[1],dawn,sunrise:sky.sunrise,height:sky.sun[1],tile:tileKey(tile(street[0]),tile(street[1]))},
    travel:{station:board.id,trips:board.trips.length,id:trip.id,line:trip.line,destination},
    clock:{status:view.status,text:view.text,tick:view.receipt.tick,gameMs:view.receipt.gameMs,
      sequence:view.receipt.sequence,events:first.events.map(e=>e.subjects[1])},
    cut:{saved:digest(saved),published:digest(published),calculated:digest(discarded),
      recovered:digest(recovered.result),before:first.receipt.commandId,after:again.view.receipt.commandId,
      history:again.result.next.history.length,retryEvents:again.result.events.length}}
}

test('generated accessible stops keep the committed calendar through a lost calculation and retry',async()=>{
  const rows=[]
  for(const example of examples.cases)rows.push(await observe(example))
  assert.deepEqual(rows.map(r=>r.seed),['0','00'])
  assert.notDeepEqual(rows[0].identity.street,rows[1].identity.street)
  assert.notEqual(rows[0].identity.alias.progressKey,rows[1].identity.alias.progressKey)
})
