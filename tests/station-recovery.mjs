import assert from 'node:assert/strict'
import {once} from 'node:events'
import {MessageChannel,Worker} from 'node:worker_threads'
import {World} from '../Elsewhere/src/world.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {saveWorld,restoreWorld} from '../Elsewhere/src/saves.js'
import {arrival,departures} from '../src/transit.js'
import {validWorldRequest,validWorldReply,validWorldResult} from '../src/worker-contract.js'
import {digest,receiptOf} from './station-observer.mjs'
import {recorded,recordedSave} from './survey-replay.mjs'
import history from '../Elsewhere/tests/role-identity/observations.json' with {type:'json'}

function historicalEndpoint(seed,route){
  const consumer=route==='embedded'?'atlas':route
  const rows=history.observations.filter(item=>item.consumer===consumer&&item.seed===seed)
  assert.equal(rows.length,1)
  return rows[0]
}

import {resolveRole as lookup} from '../Elsewhere/src/world-depth/resolve.js'
import {publicResolveRole} from '../Elsewhere/src/world-depth/id/owner/index.js'
import {resolveRole} from '../Elsewhere/src/world-depth/id/contract.js'
import {gameFormat} from '../src/saves.js'
import {intentResolveRole} from '../src/world-depth/id/client/intent.js'
import {secondaryResolveRole,roleViews} from '../src/world-depth/id/client/secondary.js'
import {syncResolveRole} from '../src/world-depth/id/client/sync.js'

const copy=value=>JSON.parse(JSON.stringify(value))
const key=seed=>JSON.stringify([GENERATOR_ID,seed,'world',1])
const cases=[
  ['schema','version_conflict','reload_matching_world',({receipt})=>{receipt.schema=2}],
  ['missing','missing_required_role','reload_manifest',({bindings})=>bindings.shift()],
  ['duplicate','duplicate_binding','reload_manifest',({bindings})=>bindings.push({...bindings[0],role:'different-terminal'})],
  ['foreign','version_conflict','reload_matching_world',({receipt},other)=>{receipt.planKey=other}],
  ['moved','binding_conflict','refresh_selection',({bindings,receipt})=>{receipt.at[0]++;bindings[0].at[0]++}],
  ['progress','binding_conflict','refresh_selection',({receipt:r})=>{
    r.progressKey=JSON.stringify([r.planKey,'progress',r.canonicalRole,r.slot])
  }],
  ['cycle','alias_cycle','reload_manifest',({bindings})=>{bindings[1].aliasOf=bindings[1].role}]
]
const warm=i=>i<5?2+2*i:14+2*(i-5)
const cold=i=>[101,102,103,104,100,105,106][i]
const rejected=cases.flatMap((_,i)=>[warm(i),cold(i)])
const fields=['query','liveLru','liveWrite','knownWrite','liveWeakKey','otherQuery','lruWrite',
  'weakWrite','mapWrite','lru','worlds','caches','occupied']
const counts=row=>fields.map(k=>row[k])
const successful=row=>{
  assert(!row.refusal&&row.caches>0&&row.occupied>0)
  assert(row.query>0&&row.liveLru>0&&row.liveWrite>0,'inactive station meter')
}

async function observe(t,seed,route,fixture,board,saved){
  const ticket=board.trips[0],selected=copy(ticket.boarding)
  const host=route==='host',remote=host||route==='worker'
  const packet=(id,fixture)=>host?{id,op:'board',fixture,ticket:{id:ticket.id,line:ticket.line}}:
    remote?{id,op:'departures',fixture,seed}:{id,fixture}
  const audit={seed,route,fields,warm:{},cold:{}}
  let target,trace,closed
  const published=[]
  async function receive(port){
    const signal=AbortSignal.any([closed.signal,AbortSignal.timeout(50000)])
    try{return (await once(port,'message',{signal}))[0]}
    catch(error){throw signal.reason??error}
  }
  async function launch(hold,text){
    const {port1,port2}=new MessageChannel()
    trace=port1
    const lifetime=closed=new AbortController()
    target=new Worker(new URL('./station-observer.mjs',import.meta.url),{
      workerData:{stationObservation:true,seed,nonce:0,mode:'explore',route,trace:port2,
        saved:text,hold,rejected},transferList:[port2]})
    target.on('message',reply=>published.push(reply.id))
    target.on('error',error=>lifetime.abort(error))
    target.on('exit',()=>lifetime.abort(Error('Station endpoint stopped')))
    assert.deepEqual(await receive(trace),{ready:true})
  }
  async function stop(){
    try{if(target)await target.terminate()}
    finally{trace?.close();target=null}
  }
  async function ask(command){
    if(remote)assert(validWorldRequest(command,host))
    const pending=Promise.all([receive(target),receive(trace)])
    target.postMessage(command)
    const [reply,row]=await pending
    assert.equal(reply.id,command.id)
    assert.equal(row.id,command.id)
    if(remote)assert(validWorldReply(reply))
    if(!reply.error){
      assert.equal(reply.generator,GENERATOR_ID)
      if(remote)assert(validWorldResult(command,reply.data,host))
      successful(row)
    }
    return {reply,row}
  }
  async function refuse(i,fresh){
    const [kind,reason,action,mutate]=cases[i]
    const bad=copy(selected),id=fresh?cold(i):warm(i)
    mutate(bad.roleClaim,key(seed==='0'?'00':'0'))
    const held=copy(bad)
    const {reply,row}=await ask(packet(id,bad))
    assert.deepEqual(bad,held)
    assert.equal(reply.error,reason,kind)
    assert(!Object.hasOwn(reply,'data'))
    assert.deepEqual(reply.view,{preview:null,success:false,locked:false,action})
    assert(row.refusal&&row.caches>0)
    assert.equal(row.after,row.before,kind+' changed LRU order')
    assert.deepEqual(counts(row).slice(0,5),[0,0,0,0,0],kind+' changed active caches')
    if(fresh)assert.equal(row.occupied,0)
    else assert(row.occupied>0)
    if(fresh&&kind==='moved'){
      assert(row.worlds>=2&&row.otherQuery>0&&row.lru>0&&row.lruWrite>0,'missing disposable survey')
    }else if(fresh&&route==='worker'&&kind==='schema'){
      // Do not mistake empty-map initialization for a mutation on refusal.
      // Still require no queries, no known writes and no active LRU effects above.
      assert.deepEqual([row.worlds,row.displayInit,row.lru,row.lruWrite,row.mapWrite],[1,1,1,1,2])
      assert.equal(row.otherQuery+row.weakWrite,0)
      audit.initialDisplayClears=row.displayInit
    }else{
      assert.equal(row.otherQuery+row.lru+row.lruWrite+row.weakWrite,0,JSON.stringify({seed,route,kind,fresh,row}))
    }
    audit[fresh?'cold':'warm'][kind]={id,reason:reply.error,action:reply.view.action,
      stable:row.before===row.after,counts:counts(row)}
  }
  try{
    await launch(true)
    // In the browser the World is lazy. Measure schema and moved as the
    // first command on two different instances, before a successful lookup.
    if(route==='worker')await refuse(0,true)
    assert(!Object.hasOwn(fixture,'roleClaim'))
    const {reply:first,row}=await ask(packet(1,fixture))
    assert.equal(first.error,undefined)
    const held=structuredClone(first.data)
    assert.deepEqual(receiptOf(route,held),board.stationRole)
    if(host)assert.deepEqual(held.trip,ticket)
    else if(route!=='inspector')assert.deepEqual(held,board)
    audit.receipt=receiptOf(route,held)
    audit.first=counts(row)
    for(let i=0;i<cases.length;i++){
      await refuse(i,false)
      const {reply,row:again}=await ask(packet(warm(i)+1,selected))
      assert.deepEqual(reply.data,held)
      assert.deepEqual(first.data,held)
      const result=audit.warm[cases[i][0]]
      result.retry=reply.id
      result.retryWrites=again.liveWrite
    }

    const interrupted=packet(12,selected),request=digest(interrupted)
    if(remote)assert(validWorldRequest(interrupted,host))
    const prior=published.length
    const pending=receive(trace)
    target.postMessage(interrupted)
    const gate=await pending
    assert.equal(gate.id,12)
    assert.equal(gate.stage,'resolved_before_post')
    assert.equal(gate.receipt,digest(board.stationRole))
    assert.equal(gate.result,digest(held))
    successful(gate.counts)
    assert.equal(published.length,prior)
    await stop()
    const repliesBeforeRestart=published.length-prior
    assert.equal(repliesBeforeRestart,0)

    const {world,progress}=await restoreWorld(saved,{cacheScale:.06})
    const reopened=await saveWorld(world,{progress})
    assert.equal(reopened,saved)
    assert.deepEqual(progress.selection,board.stationRole)
    const retry=packet(12,progress.request)
    assert.deepEqual(retry,interrupted)
    assert.equal(digest(retry),request)
    await launch(false,reopened)
    for(const i of [4,0,1,2,3,5,6])if(i!==0||route!=='worker')await refuse(i,true)
    assert(!published.includes(12))
    const beforeRetry=published.length
    const resumed=(await ask(retry)).reply.data
    const repeated=(await ask({...retry,id:13})).reply.data
    assert.deepEqual(receiptOf(route,resumed),progress.selection)
    assert.deepEqual(resumed,held)
    assert.deepEqual(repeated,held)
    assert.equal(digest(resumed),gate.result)
    assert.equal(await saveWorld(world,{progress}),saved)
    await stop()
    assert.deepEqual(published.slice(beforeRetry),[12,13])
    audit.barrier={request,stage:gate.stage,unpublished:gate.result,receipt:gate.receipt,repliesBeforeRestart,
      saved:digest(saved),reopened:digest(reopened),resumed:digest(resumed),repeat:digest(repeated),
      published:published.slice(beforeRetry)}
    // Compare each interrupted endpoint to its own measured envelope.
    const previousResult=historicalEndpoint(seed,route)
    assert.deepEqual(recorded(audit.receipt),history.receipts[seed])
    const original={
      request:digest(recorded(interrupted)),saved:digest(recordedSave(saved)),reopened:digest(recordedSave(reopened)),
      resumed:digest(recorded(resumed)),repeat:digest(recorded(repeated)),receipt:digest(recorded(board.stationRole))
    }
    for(const field of ['request','saved','reopened','resumed','repeat','receipt']){
      assert.equal(original[field],previousResult[field],route+' '+seed+' '+field)
    }
    t.diagnostic(JSON.stringify(audit))
    return resumed
  }finally{await stop()}
}

// Compare the actual restarted endpoint with the atlas owner's public lookup.
// The owner also returns its private index. It never crosses the game wire.
function compareOwner(t,world,route,claim,observed){
  const consumer=route==='embedded'?'atlas':route
  const {schema,role,planKey,entity,slot,level}=claim.receipt
  const input={schema,role,planKey,entity,slot,level}
  const state={planKey,revision:7,lastReceipt:{role:'prior'}}
  const plan={seed:world.seed,version:1,key:planKey,bindings:copy(claim.bindings)}
  const pair={game:gameFormat,atlas:GENERATOR_ID,pin:GENERATOR_ID,generator:GENERATOR_ID}
  const env={world,plan,pair,lookup,resolveRole}
  const before=copy({state,input,plan})
  const answer=publicResolveRole(state,input,env)
  assert(answer.ok,answer.reason)
  assert.equal(answer.next,state)
  assert.deepEqual(answer.events,[])
  const {index,...receipt}=answer.receipt
  assert.equal(index[role],index[receipt.canonicalRole])
  assert.deepEqual(receipt,observed)
  const featureId=receipt.siteId
  const entry={id:featureId,worldRole:role}
  const context={...env,requestId:52,generation:3,entry,featureId,consumer}
  const pending=intentResolveRole(state,input,context)
  assert.equal(pending.receipt.phase,'pending')
  const data=copy({...answer,receipt:observed})
  const reply={id:52,generation:3,data}
  const next=secondaryResolveRole(state,input,{...context,previous:pending.receipt,reply})
  assert(next.ok,next.reason)
  const views=roleViews(undefined,next,{resolveRole,lookup})
  const source=views.roleSource
  assert.deepEqual(views.host,receipt)
  assert.equal(source.prepare(featureId).request,source.read(featureId))
  const active=Object.assign(Object.create(world),{worldPlan:copy(plan),roleSource:source})
  const checkpoint={revision:7,requestId:52,generation:3,input,receipt:copy(receipt)}
  const synced=syncResolveRole(state,input,{...context,world:active,checkpoint,reply})
  assert(synced.ok,synced.reason)
  assert.deepEqual(synced.receipt,receipt)
  assert.deepEqual(synced.events,[])
  const prior=copy(views)
  const failures=[]
  for(const reason of ['missing_required_role','duplicate_binding']){
    const bad=copy(plan)
    if(reason==='missing_required_role')bad.bindings.shift()
    else bad.bindings.push({...bad.bindings[0],role:'duplicate'})
    const denied=publicResolveRole(state,input,{...env,plan:bad})
    assert.equal(denied.reason,reason)
    assert.equal(denied.next,state)
    assert.deepEqual(denied.events,[])
    assert.equal(roleViews(views,denied,{resolveRole,lookup}),views)
    assert.deepEqual(copy(views),prior)
    assert.equal(source.prepare(featureId).request,source.read(featureId))
    failures.push([reason,denied.receipt.field,digest(recorded(views.host))])
  }
  assert.deepEqual({state,input,plan},before)
  const saved=historicalEndpoint(world.seed,route)
  assert.deepEqual(recorded(receipt),history.receipts[world.seed])
  assert.equal(digest(recorded(observed)),saved.receipt)
  assert.equal(digest(recorded(synced.receipt)),saved.replay)
  assert.deepEqual(failures,saved.failures)
  t.diagnostic(JSON.stringify({consumer,seed:world.seed,owner:digest(receipt),observed:digest(observed),
    replay:digest(synced.receipt),placement:receipt.at,progress:receipt.progressKey,failures}))
}

export async function verifyStations(t,routes){
  const keys=[]
  for(const seed of ['0','00']){
    const world=new World(seed,{cacheScale:.06})
    const levels=world.cityLevels()
    const stop=levels.find(f=>f.transit?.kind==='station')
    const lift=levels.find(f=>f.transit?.kind==='lift'&&f.stationId===stop.id)
    const fixture={id:lift.id,p:lift.p[0].slice()}
    const board=departures(world,fixture)
    const receipt=board.stationRole,ticket=board.trips[0]
    assert.equal(receipt.planKey,key(seed))
    assert.deepEqual(ticket.boarding.roleClaim.receipt,receipt)
    assert.equal(receipt.role,lift.id)
    assert.equal(receipt.siteId,stop.id)
    assert.equal(receipt.canonicalRole,stop.id)
    assert.equal(receipt.level,stop.stratum.level)
    assert.deepEqual(receipt.at,[stop.p[0][0],stop.transit.platform,stop.p[0][1]])
    if(routes.includes('embedded')){
      const terminal=departures(world,{id:stop.id,p:stop.p[0]}).stationRole
      assert.equal(receipt.entity,terminal.entity)
      assert.deepEqual(receipt.at,terminal.at)
      assert.notEqual(receipt.progressKey,terminal.progressKey)
      const replaced=copy(ticket)
      replaced.boarding.id='missing'
      assert.throws(()=>arrival(world,replaced),/Reopen departures/)
      // Also keep the original game-shaped ticket round trip. A caller may
      // restore a full trip before issuing its narrower station selection.
      const progress={ticket:copy(ticket),selection:copy(receipt)}
      const text=await saveWorld(world,{progress})
      const resumed=await restoreWorld(text,{cacheScale:.06})
      assert.deepEqual(resumed.progress,progress)
      assert.equal(await saveWorld(resumed.world,{progress:resumed.progress}),text)
    }
    const progress={selection:copy(receipt),request:copy(ticket.boarding)}
    const saved=await saveWorld(world,{progress})
    for(const route of routes){
      const data=await observe(t,seed,route,fixture,board,saved)
      compareOwner(t,world,route,ticket.boarding.roleClaim,receiptOf(route,data))
      if(route==='host')assert.deepEqual(data.p,arrival(world,ticket))
      if(route==='worker')assert.equal(data.trips.length,board.trips.length)
    }
    assert.equal(await saveWorld(world,{progress}),saved)
    keys.push(receipt.planKey)
  }
  assert.notEqual(keys[0],keys[1])
}
