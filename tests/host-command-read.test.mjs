import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {saveWorld,restoreWorld} from '../Elsewhere/src/saves.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {resolveRole} from '../Elsewhere/src/world-depth/id/contract.js'
import {resolveRole as lookup} from '../Elsewhere/src/world-depth/resolve.js'
import {gameFormat} from '../src/saves.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {tile} from '../src/geo.js'
import {action,packAction} from '../src/server-actions.js'
import {makeFrame} from '../src/server-frame.js'
import {readApplyCommand} from '../src/world-depth/host/owner/read.js'
import examples from '../src/world-depth/host/examples.json' with {type:'json'}
const options={cacheScale:.06}
const pair={game:gameFormat,atlas:GENERATOR_ID,pin:GENERATOR_ID,generator:GENERATOR_ID}

// Keep the approved host grants and command shape, but resolve this world's
// actual camp drop. Its role and stock come from the game at spawn.
function request(game,pack,fixture){
  const {state,input,context}=structuredClone(fixture)
  const seed=game.seed,key=JSON.stringify([GENERATOR_ID,seed,'world',1])
  const role=pack.id,entity=JSON.stringify([key,'entity',role,0])
  const at=[pack.p[0],pack.y,pack.p[1]]
  const plan={key,seed,version:1,bindings:[{role,id:entity,siteId:pack.id,slot:0,level:0,at}]}
  const selection={schema:1,planKey:key,role,entity,level:0,slot:0}
  const resolved=resolveRole({planKey:key},selection,{plan,pair,lookup})
  assert.ok(resolved.ok)
  const r=resolved.receipt
  assert.deepEqual(r.at,at)
  state.world=key
  state.otherTargets=[]
  for(const grant of state.grants)grant.roles=[r.role]
  assert.equal(state.target.source,pack.id)
  Object.assign(state.target,{id:r.entity,siteId:r.siteId,role:r.role,stock:game.cache[pack.id][input.payload.cargo]})
  Object.assign(input,{world:key,target:r.entity})
  context.generator=GENERATOR_ID
  context.binding={planKey:r.planKey,schema:r.schema,role:r.role,entity:r.entity,siteId:r.siteId}
  return {state,input,context}
}

async function verify(fixture){
  const {seed}=fixture
  const world=new World(seed,options),home=world.home
  const game=new Game({seed,p:home.p,centre:home.p,town:home.name,yaw:0},{mode:'explore',testKit:false})
  game.integrate(new Land(world).generate(...home.p.map(tile),0))
  game.readyAtSpawn()
  const pack=game.drops.find(d=>d.id==='drop/camp-kit')
  assert.ok(pack)
  game.p=pack.p.slice()
  game.reveal(pack)

  const {state,input,context}=request(game,pack,fixture)
  const snapshot=JSON.stringify({state,input,context})
  const inspect=readApplyCommand(state,{...input,kind:'pack.inspect'},context)
  assert.equal(inspect.next,state)
  assert.deepEqual(inspect.events,[])
  assert.equal(inspect.record.stock,1)
  const accepted=readApplyCommand(state,input,context)
  assert.equal(accepted.ok,true)
  const {record,receipt,events,next}=accepted
  assert.ok(Object.isFrozen(record))
  assert.ok(Object.values(record).every(v=>v===null||['string','number','boolean'].includes(typeof v)))
  const actor=state.grants.find(g=>g.connection===context.connection)
  assert.deepEqual(record,{id:input.id,actor:actor.actor,world:state.world,kind:'pack.take',target:input.target,
    revision:0,tick:20,payer:actor.payer,cargo:'wall',count:1,mode:state.mode,owner:state.owner,epoch:state.epoch,
    connection:actor.connection,eligible:actor.eligible,capacity:actor.capacity,role:pack.id,siteId:pack.id,
    source:pack.id,stock:1,holder:null,targetRevision:0,worldRevision:0,hostTick:20,gameMs:context.gameMs})
  const cached=structuredClone(makeFrame(game))
  cached.pack.bag.wall=99
  assert.deepEqual(readApplyCommand(state,input,context).record,record)
  assert.equal(JSON.stringify({state,input,context}),snapshot)
  assert.equal(game.cache[pack.id].wall,1)
  assert.equal(game.bag.wall,undefined)
  assert.equal(events.length,1)
  assert.deepEqual(next.committed,[{receipt,event:events[0]}])
  assert.ok(!Object.hasOwn(next,'record'))

  // Publish only the persisted event. A retry must never feed the inventory twice.
  const checkpoint=await saveWorld(world,{progress:next})
  const {cargo,count,source}=events[0].detail
  assert.equal(source,pack.id)
  assert.ok(action(game,packAction('take',cargo,pack,false,count)))
  const restored=await restoreWorld(checkpoint,options)
  const saved=restored.progress
  assert.equal(restored.world.seed,seed)
  const grant=saved.grants.find(g=>g.actor===input.actor)
  saved.grants.reverse()
  grant.connection+='-rejoined'
  saved.epoch++
  const retry={...input,tick:26}
  const host={...context,connection:grant.connection,epoch:saved.epoch,tick:26,gameMs:2600}
  const before=JSON.stringify(saved)
  const replay=readApplyCommand(saved,retry,host)
  assert.equal(replay.next,saved)
  assert.deepEqual(replay.events,[])
  assert.deepEqual(replay.receipt,receipt)
  assert.deepEqual(replay.record,{...record,connection:host.connection,epoch:host.epoch,tick:26,hostTick:26,
    gameMs:2600,stock:0,holder:input.actor,capacity:record.capacity-1,targetRevision:1,worldRevision:1})
  assert.equal(replay.receipt.tick,20)
  assert.equal(saved.committed.length,1)

  function deny(command,ctx,reason,field){
    const rejected=readApplyCommand(saved,command,ctx)
    assert.equal(rejected.ok,false)
    assert.equal(rejected.reason,reason)
    assert.equal(rejected.receipt.field,field)
    assert.equal(rejected.next,saved)
    assert.deepEqual(rejected.events,[])
    assert.ok(!Object.hasOwn(rejected,'record'))
    return rejected.receipt
  }
  deny(retry,context,'wrong_epoch','context.epoch')
  deny(retry,{...host,connection:context.connection},'not_connected','context.connection')
  deny(retry,{...host,binding:{...host.binding,role:'unrelated'}},'role_conflict','context.binding')
  deny({...retry,payload:{...retry.payload,cargo:'bedroll'}},host,'id_conflict','input.id')
  const other=saved.grants.find(g=>g.actor!==input.actor)
  const rival={...retry,actor:other.actor,payload:{...retry.payload,payer:other.payer}}
  const guest={...host,actor:other.actor,payer:other.payer,connection:other.connection}
  assert.ok(!Object.hasOwn(deny(rival,guest,'id_conflict','input.id'),'prior'))
  const stale=deny({...retry,id:'second-take'},host,'stale_revision','input.revision')
  assert.equal(stale.recovery,'resync_target')
  assert.deepEqual(stale.resync,{world:state.world,target:input.target,revision:1,remaining:0,holder:input.actor})
  assert.equal(JSON.stringify(saved),before)
  assert.equal(game.bag.wall,1)
  assert.equal(game.cache[pack.id].wall,undefined)
}

for(const row of examples.cases){
  test('A-HOST.A02 reads camp stock before pickup and after rejoin for '+row.seed,()=>verify(row))
}
