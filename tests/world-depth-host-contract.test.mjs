import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {readFileSync} from 'node:fs'
import {Game} from '../src/game.js'
import {flat} from './fixture.mjs'
import {packAction,action} from '../src/server-actions.js'
import {applyFrame,makeFrame,encodeFrame,refreshAfterAction} from '../src/server-frame.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {World} from '../Elsewhere/src/world.js'
import {saveWorld,restoreWorld} from '../Elsewhere/src/saves.js'
import {applyCommand} from '../src/world-depth/host/contract.js'

// Immutable generator of the accepted A-ID.K02 fixture exchange.
const recordedGenerator='62570a974e6590a7eecf707044fb01e1ef035b21ed2b2c8888e90590851670a1'
const source = new URL('../src/world-depth/host/contract.js',import.meta.url)
const fixture = new URL('../src/world-depth/host/examples.json',import.meta.url)
const digest = raw => createHash('sha256').update(raw).digest('hex')
const reload = data => JSON.parse(JSON.stringify(data))


function makeGame(seed) {
  const game = new Game({seed,town:'Field',p:[0,0],centre:[0,0],yaw:0},{testKit:true,mode:'explore'})
  game.integrate(flat())
  game.readyAtSpawn()
  const source = game.drops.find(item => item.id === 'drop/camp-kit')
  assert(source)
  game.p = source.p.slice()
  game.reveal(source)
  return {game,source}
}

function gameplay(seed, publish) {
  const {game,source} = makeGame(seed)
  const peers = [makeGame(seed).game,makeGame(seed).game]
  const read = client => ({seed:client.seed,wall:client.bag.wall ?? 0,stock:client.cache[source.id]?.wall ?? 0})
  const prior = read(game)
  assert.equal(prior.stock,1)
  const tx = {}, clients = [{},{}]
  const first = reload(makeFrame(game,tx))
  for (const [i,client] of peers.entries()) {
    assert.equal(applyFrame(client,reload(first),clients[i]),true)
    assert.deepEqual(read(client),prior)
  }
  const proposed = reload(packAction('take','wall',source,false,1))
  assert.equal(action(game,{...proposed,count:0}),false)
  assert.deepEqual(read(game),prior)
  const events = publish ? publish() : null
  let message = proposed
  if (events) {
    assert.equal(events.length,1)
    const {source:id,cargo,count} = events[0].detail
    message = reload(packAction('take',cargo,{id},false,count))
    assert.deepEqual(message,proposed)
  }
  assert.equal(action(game,message),true)
  assert.equal(action(game,message),false)
  refreshAfterAction(tx,message)
  const published = JSON.parse(encodeFrame(game,tx).raw)
  const after = read(game)
  assert.equal(after.wall,prior.wall+1)
  assert.equal(after.stock,0)
  const visible = peers.map((client,i) => {
    assert.equal(applyFrame(client,reload(published),clients[i]),true)
    assert.deepEqual(read(client),after)
    assert.equal(applyFrame(client,reload(first),clients[i]),false)
    assert.equal(applyFrame(client,reload(published),clients[i]),false)
    return read(client)
  })
  assert.deepEqual(visible,[after,after])
  return {seed,prior,proposed,after,visible,sequence:[first.seq,published.seq],repeatAccepted:false}
}

function receive(row) {
  return applyCommand(row.state,row.input,row.context)
}

function refusal(row, reason, field) {
  const prior = structuredClone(row)
  const denied = receive(row)
  assert.equal(denied.ok,false)
  assert.equal(denied.next,row.state)
  assert.equal(denied.reason,reason)
  assert.equal(denied.receipt.field,field)
  assert.deepEqual(denied.events,[])
  assert.deepEqual(receive(row),denied)
  assert.deepEqual(row,prior)
  return denied
}

function guest(row,index) {
  const copy = reload(row)
  const {actor,connection,payer} = copy.state.grants[index]
  Object.assign(copy.context,{actor,connection,payer})
  copy.input.actor = actor
  copy.input.payload.payer = payer
  copy.input.id = 'competing-' + index
  return copy
}

function conflict(row,state) {
  const other = {...reload(row.alternate),state}
  const denied = refusal(other,'id_conflict','input.id')
  assert.deepEqual(denied.receipt.prior,row.expected.receipt)
  const result = {reason:denied.reason,field:denied.receipt.field,events:denied.events.length,
    worldRevision:state.worldRevision,receipts:state.committed.length,
    originalStock:state.target.stock,otherStock:state.otherTargets[0].stock}
  assert.deepEqual(result,row.expected.crossTarget)
  return result
}

function targetControl(row,first) {
  // Both grants are valid independently. Only one world snapshot can publish
  // request-01. The other proposal must be re-evaluated against that snapshot.
  const second = {...reload(row.alternate),state:reload(row.state)}
  const reverse = receive(second)
  assert.equal(reverse.ok,true)
  assert.notEqual(second.input.target,row.input.target)
  assert.equal(reverse.next.otherTargets[0].stock,0)
  assert.deepEqual(reverse.next.target,row.state.target)
  assert.equal(reverse.events[0].id,first.events[0].id)
  const reversed = {...reload(row),state:reload(reverse.next)}
  const rejected = refusal(reversed,'id_conflict','input.id')
  assert.deepEqual(rejected.receipt.prior,reverse.receipt)
  const before = conflict(row,first.next)
  const after = conflict(row,reload(first.next))
  assert.deepEqual(before,after)
  second.state = reload(first.next)
  second.input.id = 'request-02'
  const both = receive(second)
  assert.equal(both.ok,true)
  assert.equal(both.next.worldRevision,2)
  assert.equal(both.next.otherTargets[0].stock,0)
  assert.deepEqual(both.next.target,first.next.target)
  assert.equal(both.events.length,1)
  const events = both.next.committed.map(x => x.event.id)
  assert.equal(new Set(events).size,2)
  for (const [sample,result] of [[row,first],[second,both]]) {
    const replay = {...reload(sample),state:reload(both.next)}
    assert.deepEqual(receive(replay),{...result,next:both.next,events:[]})
  }
  // A forged history that is internally consistent for each pack separately
  // still cannot reuse a request or reorder global receipt positions.
  const duplicate = {...reload(row),state:reload(both.next)}
  const event = duplicate.state.committed[1]
  event.receipt.id = event.event.cause = row.input.id
  event.event.id = first.events[0].id
  refusal(duplicate,'invalid_history','state.committed')
  const shuffled = {...reload(row),state:reload(both.next)}
  shuffled.state.committed.reverse()
  refusal(shuffled,'invalid_history','state.committed')
  return {before,after,reverse:rejected.reason,distinctEvents:events.length,
    freshRequest:both.receipt.id,other:second.input.target}
}

function exercise(row) {
  const {state,input,context,expected} = row
  const snapshot = JSON.stringify(row)
  const discarded = receive(row)
  assert.equal(JSON.stringify(row),snapshot)
  const recovered = JSON.parse(snapshot)
  const first = receive(recovered)
  assert.deepEqual(first,discarded)
  assert.deepEqual(first,{ok:true,next:{...state,...expected.changes},reason:null,
    events:expected.events,receipt:expected.receipt})
  assert(Object.isFrozen(first.next) && Object.isFrozen(first.receipt) && Object.isFrozen(first.events[0]))
  assert.equal(first.receipt,first.next.committed[0].receipt)
  assert.equal(first.events[0],first.next.committed[0].event)
  const crossTarget = targetControl(row,first)
  const checkpoint = JSON.stringify(first.next)
  const retry = reload(row)
  retry.state = JSON.parse(checkpoint)
  retry.input.tick = retry.context.tick = expected.retryTick
  retry.context.gameMs = expected.retryTick * 100
  retry.input.payload = Object.fromEntries(Object.entries(input.payload).reverse())
  const again = receive(retry)
  assert.deepEqual(again,{...first,events:[]})
  assert.equal(again.next,retry.state)
  assert.equal(again.next.committed.length,expected.receiptCount)
  assert.equal(again.next.target.revision,1)
  assert.equal(again.receipt.tick,20)
  const rejoin = reload(retry)
  rejoin.state.epoch = rejoin.context.epoch = 4
  rejoin.state.grants[0].connection = rejoin.context.connection = 'rejoined'
  const restored = receive(rejoin)
  assert.equal(restored.next,rejoin.state)
  assert.deepEqual(restored.receipt,first.receipt)
  assert.deepEqual(restored.events,[])
  const oldSeat = reload(rejoin)
  oldSeat.context.epoch--
  refusal(oldSeat,'wrong_epoch','context.epoch')
  const reject = []
  for (const mutation of expected.mutations) {
    const bad = reload(retry)
    const at = mutation.path.slice(0,-1).reduce((value,k) => value[k],bad)
    at[mutation.path.at(-1)] = mutation.value
    const result = refusal(bad,mutation.reason,mutation.field)
    if (result.reason === 'id_conflict') assert.deepEqual(result.receipt.prior,first.receipt)
    if (result.reason === 'stale_revision') assert.deepEqual(result.receipt.resync,expected.resync)
    reject.push([result.reason,result.receipt.field])
  }
  // Both requests were computed at the same revision. 250 ms at 60 Hz
  // delays acknowledgement by 15 ticks. This is a logical trace, not a socket.
  const rival = guest(row,1)
  const rivalFirst = receive(rival)
  assert(rivalFirst.ok)
  assert.equal(rivalFirst.next.target.holder,rival.input.actor)
  const late = {...reload(rival),state:JSON.parse(checkpoint)}
  late.context.tick += 15
  late.context.gameMs += 1500
  const resync = refusal(late,'stale_revision','input.revision')
  assert.deepEqual(resync.receipt.resync,expected.resync)
  const otherOrder = {...reload(row),state:reload(rivalFirst.next)}
  refusal(otherOrder,'stale_revision','input.revision')
  for (const accepted of [first,rivalFirst]) {
    assert.equal(accepted.next.committed.length,1)
    assert.equal(accepted.next.target.stock,0)
    assert.equal(accepted.receipt.actor,accepted.next.target.holder)
  }
  const solo = reload(row)
  solo.state.mode = solo.context.mode = 'solo'
  solo.state.grants.length = 1
  const local = receive(solo)
  assert.deepEqual(local.receipt,first.receipt)
  assert.deepEqual(local.events,first.events)
  const inspect = reload(row)
  inspect.input.kind = 'pack.inspect'
  const read = receive(inspect)
  assert(read.ok && read.next === inspect.state && !read.events.length)
  assert.equal(read.receipt.version,0)
  const cases = [
    [a => { a.input.actor = 'other' }, 'wrong_actor','input.actor'],
    [a => { a.input.payload.payer = 'other' }, 'wrong_payer','input.payload.payer'],
    [a => { a.context.connection = 'retired' }, 'not_connected','context.connection'],
    [a => { a.context.owner = 'peer' }, 'wrong_owner','context.owner'],
    [a => { a.context.epoch++ }, 'wrong_epoch','context.epoch'],
    [a => { a.context.binding.entity = 'other' }, 'role_conflict','context.binding'],
    [a => { a.state.grants[0].roles = ['other'] }, 'role_conflict','state.grants.roles'],
    [a => { a.state.grants[0].eligible = false }, 'not_eligible','state.grants.eligible'],
    [a => { a.state.grants[0].capacity = 0 }, 'capacity','state.grants.capacity'],
    [a => { a.input.world += ' ' }, 'world_conflict','input.world'],
    [a => { a.input.target = 'other' }, 'wrong_target','input.target'],
    [a => { a.input.kind = 'grant' }, 'unknown_kind','input.kind'],
    [a => { a.input.payload.cargo = 'rag' }, 'wrong_cargo','input.payload.cargo'],
    [a => { a.input.payload.count = 0 }, 'invalid_payload','input.payload.count'],
    [a => { a.input.payload.count = Infinity }, 'invalid_payload','input.payload.count'],
    [a => { a.input.payload.count = 2 }, 'insufficient_stock','input.payload.count'],
    [a => { a.input.payload.count = NaN }, 'invalid_payload','input.payload.count'],
    [a => { a.input.revision = 4294967296 }, 'invalid_revision','input.revision'],
    [a => { a.input.tick = '18446744073709551616' }, 'invalid_tick','input.tick'],
    [a => { a.input.tick = 9007199254740992 }, 'invalid_tick','input.tick'],
    [a => { a.input.tick = '020' }, 'invalid_tick','input.tick'],
    [a => { a.input.tick = 21 }, 'stale_tick','input.tick'],
    [a => { a.context.gameMs = -1 }, 'invalid_clock','context.gameMs'],
    [a => { a.input.payload.reward = 5000 }, 'invalid_payload','input.payload'],
    [a => { delete a.input.id }, 'invalid_command','input']
  ]
  for (const [mutate,reason,field] of cases) {
    const bad = reload(row)
    mutate(bad)
    const result = refusal(bad,reason,field)
    reject.push([result.reason,result.receipt.field])
  }
  const high = reload(row)
  high.input.tick = high.context.tick = '18446744073709551615'
  assert.equal(receive(high).receipt.tick,high.input.tick)
  const forged = reload(retry)
  forged.state.committed[0].event.detail.count = 2
  refusal(forged,'invalid_history','state.committed')
  assert.equal(JSON.stringify(retry.state),checkpoint)
  assert.deepEqual(receive(retry),again)
  assert.equal(JSON.stringify(row),snapshot)
  return {seed:row.seed,first,reject,observed:{crossTarget,tick:input.tick,retryTick:retry.input.tick,
    receipts:again.next.committed.length,retryEvents:again.events.length,version:again.next.target.revision,
    holder:first.next.target.holder,stale:resync.receipt,restored:true,rejoined:true,
    contest:{issuedAt:context.tick,receivedAt:late.context.tick,modelledRttMs:250,liveNetwork:false}}}
}


test('at ticks 20 and 26 a guest commits exactly once across a discarded calculation and rejoin',() => {
  const raw = readFileSync(fixture)
  const saved = JSON.parse(raw)
  const signature = 'applyCommand(state, input, context)'
  assert.deepEqual(saved.contract,{ticket:'A-HOST.K01',signature,signatureDigest:digest(signature),
    moduleDigest:digest(readFileSync(source))})
  assert.equal(saved.version,1)
  const cases = saved.cases
  assert.deepEqual(cases.map(r => r.seed),['0','00'])
  const initial = cases.map(row => exercise(row))
  assert.notEqual(initial[0].first.receipt.world,initial[1].first.receipt.world)
  assert.notEqual(initial[0].first.receipt.target,initial[1].first.receipt.target)
  const reopened = JSON.parse(readFileSync(fixture))
  assert.deepEqual(reopened.cases.reverse().map(row => exercise(row)),initial.reverse())
  for (const row of cases) {
    assert.equal(row.input.world,JSON.stringify([recordedGenerator,row.seed,'world',1]))
    assert.equal(row.input.revision,0)
    assert.equal(row.input.tick,20)
    assert.equal(row.context.tick,20)
    assert.equal(row.expected.retryTick,26)
    assert.equal(row.expected.changes.target.stock,0)
    assert.equal(Object.hasOwn(row.input,'reward'),false)
    assert.deepEqual(reload(row),row)
  }
  assert.deepEqual(readFileSync(fixture),raw)
})

test('the existing pack action moves one wall, and two independent frame consumers reject an older correction',() => {
  const original = readFileSync(fixture)
  for (const row of JSON.parse(original).cases) {
    const host = receive(row)
    const output = gameplay(row.seed,() => host.events)
    assert.deepEqual(output.after,{seed:row.seed,wall:1,stock:host.next.target.stock})
    const retry = {...row,state:reload(host.next),input:{...row.input,tick:26},
      context:{...row.context,tick:26,gameMs:2600}}
    assert.deepEqual(receive(retry).events,[])
  }
  assert.deepEqual(readFileSync(fixture),original)
})

test('one changed cargo keeps the prior receipt and a fresh stale ID returns the exact resync snapshot',() => {
  for (const row of JSON.parse(readFileSync(fixture)).cases) {
    const host = receive(row)
    const conflict = {...reload(row),state:reload(host.next)}
    conflict.input.payload.cargo = 'rag'
    const result = refusal(conflict,'id_conflict','input.id')
    assert.deepEqual(result.receipt.prior,host.receipt)
    const late = {...reload(row),state:reload(host.next)}
    late.input.id = 'late-request'
    assert.deepEqual(refusal(late,'stale_revision','input.revision').receipt.resync,row.expected.resync)
    const foreign = {...reload(row),state:reload(host.next)}
    foreign.input.payload.payer = 'foreign'
    refusal(foreign,'wrong_payer','input.payload.payer')
  }
})

test('one world receipt survives a cross-target retry on reload in both target orders',() => {
  for (const row of JSON.parse(readFileSync(fixture)).cases) {
    const result = targetControl(row,receive(row))
    assert.deepEqual(result.before,row.expected.crossTarget)
    assert.deepEqual(result.after,result.before)
    assert.equal(result.reverse,'id_conflict')
    assert.equal(result.distinctEvents,2)
  }
})

// Create a request for the selected generator. Never migrate retained commands,
// checksummed world saves or the canonical expected receipts in place.
function hostRequest(row,world){
  const {state,input,context,alternate}=reload(row)
  const old=JSON.stringify([recordedGenerator,row.seed,'world',1])
  assert.equal(state.world,old)
  assert.equal(state.committed.length,0)
  assert.equal(state.worldRevision,0)
  assert.equal(world.seed,row.seed)
  assert.equal(world.generatorId,GENERATOR_ID)
  state.world=JSON.stringify([world.generatorId,world.seed,'world',1])
  for(const [sample,pack,role,slot] of [[{input,context},state.target,'T011-0001',0],
    [alternate,state.otherTargets[0],'test-second-role',1]]){
    assert.equal(pack.id,JSON.stringify([old,'entity',role,slot]))
    assert.equal(sample.context.binding.siteId,pack.siteId)
    assert.equal(sample.context.binding.role,pack.role)
    assert.equal(sample.context.binding.entity,pack.id)
    sample.context.generator=world.generatorId
    sample.input.world=sample.context.binding.planKey=state.world
    pack.id=sample.input.target=sample.context.binding.entity=JSON.stringify([state.world,'entity',role,slot])
  }
  return {state,input,context,alternate}
}

test('current host and archive have independent saved requests and refuse a mixed generator on retry',async()=>{
  const original=readFileSync(fixture)
  for(const row of JSON.parse(original).cases){
    const snapshot=reload(row)
    const historical=receive(row)
    assert.deepEqual(historical.receipt,row.expected.receipt)
    const world=new World(row.seed)
    const current=hostRequest(row,world)
    const first=receive(current)
    assert.equal(first.ok,true,first.reason)
    assert.deepEqual(first,receive(reload(current)))
    assert.equal(first.receipt.world,current.state.world)
    assert.equal(first.receipt.target,current.state.target.id)
    assert.equal(first.receipt.remaining,0)
    assert.equal(first.events.length,1)
    assert.equal(first.events[0].id,JSON.stringify([current.state.world,'pack.taken',current.input.id]))
    assert.deepEqual(first.events[0].subjects,[current.input.actor,current.input.target])
    const text=await saveWorld(world,{progress:{host:first.next}})
    const opened=await restoreWorld(text)
    assert.equal(opened.world.seed,row.seed)
    assert.equal(opened.world.generatorId,GENERATOR_ID)
    assert.deepEqual(opened.progress.host,first.next)
    const retry={...reload(current),state:opened.progress.host}
    const again=receive(retry)
    assert.deepEqual(again,{...first,events:[]})
    assert.equal(again.next,retry.state)
    const competing={...reload(current.alternate),state:reload(again.next)}
    assert.deepEqual(refusal(competing,'id_conflict','input.id').receipt.prior,first.receipt)
    assert.equal(await saveWorld(opened.world,opened),text)
    const previous={...reload(row),state:reload(historical.next)}
    assert.deepEqual(receive(previous),{...historical,events:[]})
    if(recordedGenerator!==GENERATOR_ID){
      assert.notEqual(first.events[0].id,historical.events[0].id)
      for(const [a,b] of [[previous,retry],[retry,previous]]){
        const owner=reload(a)
        owner.context.generator=b.context.generator
        assert.equal(refusal(owner,'world_conflict','input.world').receipt.recovery,'reload_matching_world')
        const foreign=reload(a)
        foreign.input.world=b.input.world
        refusal(foreign,'world_conflict','input.world')
        const role=reload(a)
        role.context.binding=reload(b.context.binding)
        refusal(role,'role_conflict','context.binding')
      }
    }
    assert.deepEqual(row,snapshot)
  }
  assert.deepEqual(readFileSync(fixture),original)
})

import {commitApplyCommand} from '../src/world-depth/host/owner/commit.js'
import {refuseApplyCommand} from '../src/world-depth/host/owner/refuse.js'

test('the published room answers its winning command once and refuses a competing guest after restart',()=>{
  for(const fixtureRow of JSON.parse(readFileSync(fixture)).cases){
    const current=hostRequest(fixtureRow,new World(fixtureRow.seed))
    const {state,input,context}=current
    const before=reload(current)
    const first=commitApplyCommand(state,input,context)
    assert.equal(first.ok,true,first.reason)
    assert.deepEqual(current,before)
    assert.deepEqual(first,receive(current))
    assert.equal(first.receipt,first.next.committed[0].receipt)
    assert.equal(first.events[0],first.next.committed[0].event)
    const published=reload(first.next)
    const rival=guest(current,1)
    const denied=refuseApplyCommand(published,rival.input,rival.context)
    assert.equal(denied.reason,'stale_revision')
    assert.equal(denied.next,published)
    assert.deepEqual(denied.events,[])
    assert.deepEqual(denied.receipt,applyCommand(published,rival.input,rival.context).receipt)
    const conflict=refuseApplyCommand(published,current.alternate.input,current.alternate.context)
    assert.equal(conflict.reason,'id_conflict')
    assert.deepEqual(conflict.receipt.prior,first.receipt)
    assert.equal(conflict.next,published)
    const retry=commitApplyCommand(published,{...input,tick:26},{...context,tick:26})
    assert.equal(retry.ok,true,retry.reason)
    assert.equal(retry.next,published)
    assert.deepEqual(retry.events,[])
    assert.deepEqual(retry.receipt,first.receipt)
    assert.deepEqual(published,first.next)
  }
})

test('reopening an old host journal preserves the winner without another pickup or notification',async()=>{
  const {migrateApplyCommand:migrate}=await import('../src/world-depth/host/owner/migrate.js')
  for(const row of JSON.parse(readFileSync(fixture)).cases){
    const world=new World(row.seed)
    const current=hostRequest(row,world)
    const {state,input,context}=current
    const old=reload(state)
    old.schema=0
    delete old.worldRevision
    const first=migrate(old,input,context)
    assert.deepEqual(first,receive(current))
    const saved=reload(first.next)
    saved.schema=0
    delete saved.worldRevision
    const encoded=await saveWorld(world,{progress:{host:saved}})
    const opened=await restoreWorld(encoded)
    const journal=opened.progress.host
    const retry=migrate(journal,input,context)
    assert.equal(retry.ok,true,retry.reason)
    assert.deepEqual(retry.events,[])
    assert.deepEqual(retry.receipt,first.receipt)
    assert.deepEqual(retry.next,first.next)
    assert.equal(retry.next.worldRevision,1)
    assert.equal(retry.next.committed.length,1)
    assert.equal(retry.next.target.stock,0)
    assert.notEqual(retry.next.committed[0].event,journal.committed[0].event)
    assert(Object.isFrozen(retry.next.committed[0].event))
    assert.equal(Object.isFrozen(journal.committed[0].event),false)
    const rival=guest(current,1)
    const checked=migrate(retry.next,rival.input,rival.context)
    assert.equal(checked.ok,false)
    assert.equal(checked.next,retry.next)
    assert.deepEqual(checked.events,[])
    for(const bad of [{...journal,schema:2},{...journal,worldRevision:0},{...journal,grants:null}]){
      const denied=migrate(bad,input,context)
      assert.equal(denied.ok,false)
      assert.equal(denied.next,bad)
      assert.deepEqual(denied.events,[])
    }
    assert.deepEqual(journal,saved)
    assert.equal(await saveWorld(opened.world,opened),encoded)
  }
})
