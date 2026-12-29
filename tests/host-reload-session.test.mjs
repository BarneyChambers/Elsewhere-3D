import test from 'node:test'
import assert from 'node:assert/strict'
import {setTimeout as delay} from 'node:timers/promises'
import {World} from '../Elsewhere/src/world.js'
import {saveWorld,restoreWorld} from '../Elsewhere/src/saves.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {resolveRole} from '../Elsewhere/src/world-depth/id/contract.js'
import {resolveRole as lookup} from '../Elsewhere/src/world-depth/resolve.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {gameFormat,runId} from '../src/saves.js'
import {chooseSpawn} from '../src/spawn.js'
import {heading,sub,dist,tile} from '../src/geo.js'
import {SharedState,restoreState,validateGroup} from '../src/shared-state.js'
import {action,packAction} from '../src/server-actions.js'
import {withinReach} from '../src/vicinity.js'
import {transferPlan} from '../src/transfer-plan.js'
import {applyCommand} from '../src/world-depth/host/contract.js'
import {syncApplyCommand} from '../src/world-depth/host/client/sync.js'

const options={cacheScale:.06}
const source='drop/camp-kit',seats=['guest','guest2']
const pair={game:gameFormat,atlas:GENERATOR_ID,pin:GENERATOR_ID,generator:GENERATOR_ID}
function prepare(world,saved){
  const settings={seed:world.seed,mode:'explore',nonce:1}
  const shared=new SharedState(settings,saved?.shared)
  const start={...chooseSpawn(world,settings.nonce),seed:world.seed,generator:GENERATOR_ID}
  const terrain=new Land(world).generate(...start.p.map(tile),0,'explore','full',0)
  if(saved)validateGroup(settings,saved.personal,saved.shared)
  for(const role of (saved?seats.toReversed():seats)){
    const previous=saved&&restoreState(settings,saved.personal[role],saved.shared)
    const g=new Game(start,{...settings,saved:previous,outfit:'hiker'})
    shared.bind(role,g)
    g.integrate(structuredClone(terrain))
    g.readyAtSpawn(!!previous)
  }
  shared.sync()
  return shared
}
function arrival(game){
  const kit=game.drops.find(d=>d.id===source)
  const idle={w:false,s:false,a:false,d:false,run:false,jump:false}
  const from=game.p.slice()
  assert.ok(!withinReach(game,kit))
  let steps=0
  while(steps<120&&dist(game.p,kit.p)>1.35){
    game.camYaw=heading(sub(kit.p,game.p))
    game.walk({...idle,w:true},1/30)
    steps++
  }
  for(let i=0;i<12;i++)game.walk(idle,1/30)
  assert.ok(steps>0&&withinReach(game,kit))
  assert.equal(game.cache[source].wall,1)
  return {actor:game.roadSeat,from,steps,to:game.p.slice(),range:dist(game.p,kit.p),
    capacity:transferPlan(game,kit,game.cache[source],'wall').max}
}
function planOf(shared){
  const {seed}=shared.settings
  const key=JSON.stringify([GENERATOR_ID,seed,'world',1])
  const site=shared.body.drops.find(d=>d.id===source)
  const entity=JSON.stringify([key,'entity',site.id,0])
  const at=[site.p[0],site.y,site.p[1]]
  const plan={key,seed,version:1,bindings:[{role:site.id,id:entity,siteId:site.id,slot:0,level:0,at}]}
  const resolved=resolveRole({planKey:key},{schema:1,planKey:key,role:site.id,entity,level:0,slot:0},{plan,pair,lookup})
  assert.ok(resolved.ok,resolved.reason)
  assert.deepEqual(resolved.receipt.at,at)
  return plan
}

async function contest(seed){
  const world=new World(seed,options)
  const shared=prepare(world)
  const plan=planOf(shared)
  const paths=seats.map(role=>arrival(shared.games.get(role)))
  const {key}=plan,[site]=plan.bindings
  const owner=runId(shared.settings)
  const mode='trusted-host',epoch=1
  const target={id:site.id,role:source,siteId:site.siteId,kind:'pack',source,stock:1,
    cargo:'wall',revision:0,holder:null}
  const grants=paths.map(({actor,capacity})=>({connection:actor,actor,payer:actor,roles:[source],eligible:true,capacity}))
  const state={schema:1,world:key,owner,epoch,mode,target,otherTargets:[],grants,worldRevision:0,committed:[]}
  const binding={schema:1,planKey:key,entity:site.id,role:source,siteId:source}
  const commands=seats.map(actor=>({
    input:{id:JSON.stringify([owner,actor,site.id]),actor,world:key,kind:'pack.take',target:site.id,revision:0,
      tick:20,payload:{payer:actor,cargo:'wall',count:1}},
    authority:{mode,epoch,owner,actor,connection:actor,payer:actor,generator:GENERATOR_ID,binding,tick:20,gameMs:2000}
  }))
  const ask=(store,{input,authority},generation=1)=>{
    const pending={connection:input.actor,invite:'shared',generation}
    return syncApplyCommand(store,input,{authority,pending,session:{...pending}})
  }
  for(const request of commands)assert.equal(ask(state,request).reason,'not_committed')
  // A timed local 250 ms round trip. Both sends precede host delivery.
  // Drop the acknowledgment, recover from bytes and retry at the next tick.
  const [winner,loser]=seed==='0'?commands:commands.toReversed()
  await delay(125)
  const committed=applyCommand(state,winner.input,winner.authority)
  assert.ok(committed.ok,committed.reason)
  const actor=shared.games.get(winner.input.actor)
  const kit=actor.drops.find(d=>d.id===source)
  assert.ok(action(actor,packAction('take','wall',kit,false,1)))
  shared.sync()
  const stale=applyCommand(committed.next,loser.input,loser.authority)
  assert.equal(stale.reason,'stale_revision')
  assert.equal(stale.next,committed.next)
  assert.deepEqual(stale.events,[])
  const before=shared.checkpointGroup()
  const bytes=await saveWorld(world,{progress:{...before,host:committed.next}})
  await delay(125)
  const {world:later,progress}=await restoreWorld(bytes,options)
  const reopened=prepare(later,progress)
  assert.deepEqual(planOf(reopened),plan)
  assert.deepEqual(progress.host,committed.next)
  const retry=commands.map(({input,authority})=>({input:{...input,tick:26},
    authority:{...authority,tick:26,gameMs:2600}}))
  const views=retry.map(request=>ask(progress.host,request,2))
  for(const [i,view] of views.entries()){
    const game=reopened.games.get(seats[i])
    const won=seats[i]===winner.input.actor
    assert.equal(game.bag.wall??0,Number(won))
    assert.equal(game.cache[source].wall??0,0)
    assert.equal(view.ok,won)
    assert.equal(view.pending,false)
    assert.deepEqual(view.events,[])
    assert.equal(view.pack.remaining,0)
    assert.equal(view.pack.holder,winner.input.actor)
    if(won)assert.deepEqual(view.receipt,committed.receipt)
    else assert.equal(view.reason,'stale_revision')
  }
  const after=reopened.checkpointGroup()
  for(const role of seats)assert.deepEqual(after.personal[role].bag,before.personal[role].bag)
  assert.equal(progress.host.committed.length,1)
  const changed=structuredClone(retry.find(c=>c.input.actor===winner.input.actor))
  changed.input.payload.cargo='wood'
  assert.equal(ask(progress.host,changed,2).reason,'id_conflict')
  assert.deepEqual(progress.host,committed.next)
  return {seed,plan,paths,state,commands,receipt:committed.receipt,views,
    late:stale.reason,revision:progress.host.worldRevision,events:committed.events.length}
}

test('both guests recover the one saved native pickup after losing the 250 ms reply',async t=>{
  const results=new Map()
  for(const seed of ['0','00','00','0']){
    const result=await contest(seed)
    if(results.has(seed))assert.deepEqual(result,results.get(seed))
    else results.set(seed,result)
  }
  assert.notDeepEqual(results.get('0').plan.bindings[0].at,results.get('00').plan.bindings[0].at)
  t.diagnostic('RECOVERED_SEATS '+JSON.stringify([...results.values()]))
})
