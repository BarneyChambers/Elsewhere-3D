import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {resolveRole} from '../Elsewhere/src/world-depth/id/contract.js'
import {schemaResolveRole} from '../Elsewhere/src/world-depth/id/owner/schema.js'
import {readResolveRole} from '../Elsewhere/src/world-depth/id/owner/read.js'
import {bindResolveRole} from '../src/world-depth/id/client/bind.js'
import {receiveResolveRole} from '../src/world-depth/id/client/receive.js'
import {Game} from '../src/game.js'
import {centerBox,tile} from '../src/geo.js'
import {chooseSpawn} from '../src/spawn.js'
import {Land} from '../src/tiles.js'
import {arrival,changeLevel,departures} from '../src/transit.js'
import {validWorldRequest,validWorldResult} from '../src/worker-contract.js'

const reopen=value=>JSON.parse(JSON.stringify(value))

// A small role table supplies only the test's alias and physical station.
// The actual atlas owner validates it and creates the answer sent to the game.
function lookup(plan,role){
  const row=plan.bindings.find(b=>b.role===role)
  if(!row)return null
  const site=plan.bindings.find(b=>b.role===(row.aliasOf??role))
  return site?{...site,role}:null
}

function requestFor(world,station,landing){
  const key=JSON.stringify([GENERATOR_ID,world.seed,'world',1])
  const pair={game:'station-test',atlas:'station-atlas',pin:'station-atlas',generator:GENERATOR_ID}
  const role=landing.id,canonical=station.id,level=landing.level
  const entity=JSON.stringify([key,'entity',canonical,0])
  const at=[station.p[0][0],station.transit.platform,station.p[0][1]]
  const plan={key,seed:world.seed,version:1,bindings:[
    {role,slot:0,aliasOf:canonical},
    {role:canonical,id:entity,slot:0,siteId:station.id,level,at}
  ]}
  const state={planKey:key,revision:7,lastReceipt:{role:'previous',revision:7}}
  const input={planKey:key,schema:1,role,entity,level,slot:0}
  const prior=reopen({state,input,plan})
  const owner={world,pair,plan,lookup}
  const reply=readResolveRole(state,input,owner)
  assert.equal(reply.ok,true)
  assert.deepEqual(reply,schemaResolveRole(state,input,owner))
  assert.equal(reply.next,state)
  assert.deepEqual(reply.events,[])
  assert.notEqual(reply.receipt.at,at)
  assert.deepEqual(reply.receipt.at,at)
  assert(Object.isFrozen(reply.receipt.at))
  const direct=readResolveRole(state,{...input,role:canonical},owner)
  assert.equal(direct.ok,true)
  assert.equal(direct.receipt.entity,reply.receipt.entity)
  assert.equal(direct.receipt.siteId,reply.receipt.siteId)
  assert.notEqual(direct.receipt.progressKey,reply.receipt.progressKey)
  const missing={...input}
  delete missing.role
  const refused=readResolveRole(state,missing,owner)
  assert.equal(refused.reason,'missing_field')
  assert.equal(refused.receipt.field,'input.role')
  assert.equal(refused.next,state)
  assert.deepEqual(refused.events,[])
  assert.deepEqual({state,input,plan},prior)
  const context={pair,plan,requestId:2,generation:3,reply:{id:2,generation:3,data:reopen(reply)}}
  assert.deepEqual(receiveResolveRole(state,input,{...context,lookup,resolveRole}),reply)
  return reopen({featureId:landing.id,state,input,context})
}

function useLift(world,station){
  const start={...chooseSpawn(world,4,station.transit.entry),seed:world.seed}
  const land=new Land(world)
  function load(saved){
    const game=new Game(start,{mode:'explore',nonce:4,saved})
    game.integrate(land.generate(...start.p.map(tile),0))
    game.readyAtSpawn(!!saved,!saved)
    return game
  }
  const game=load()
  assert.equal(game.prompt.action,'transit')
  const lift=game.prompt.item
  assert.equal(lift.level,0)
  assert(changeLevel(game,lift,1))
  const resumed=load(reopen(game.snapshot()))
  assert.equal(resumed.y,station.transit.platform)
  const panels=[]
  resumed.onPanel=(name,item)=>panels.push({name,item})
  resumed.interact()
  assert.equal(panels.length,1)
  assert.equal(panels[0].name,'departures')
  const landing=panels[0].item
  assert.equal(landing.level,1)
  assert.equal(landing.id,lift.id)
  return reopen(landing)
}

function stationScene(seed){
  const world=new World(seed,{cacheScale:.08})
  const stations=world.cityLevels().filter(f=>f.transit?.kind==='station')
  const station=stations[0]
  const landing=useLift(world,station)
  const query={id:1,op:'departures',fixture:landing}
  assert(validWorldRequest(query))
  const board=departures(world,landing)
  assert(validWorldResult(query,board))
  assert.equal(board.id,station.id)
  assert.equal(board.kind,'Monorail')
  assert.equal(board.trips.length,stations.length-1)
  assert(board.trips.length>0)
  for(const trip of board.trips){
    assert.equal(trip.origin,station.id)
    assert.equal(trip.from,board.name)
    assert(validWorldRequest({id:2,op:'board',nonce:4,trip}))
    const stop=stations.find(f=>f.id===trip.id)
    assert.deepEqual(arrival(world,trip),stop.transit.entry)
  }
  const entry=world.query(centerBox(landing.p,192),19).find(f=>f.id===landing.id)
  assert.equal(entry.stationId,station.id)
  assert.deepEqual(bindResolveRole(world,entry),{id:station.id,legacy:true})
  const packet=requestFor(world,station,landing)
  return {world,station,landing,entry,query,board,packet}
}

function worker(scene,packet,worldPlan){
  const {world,landing}=scene
  return {
    generatorId:world.generatorId,seed:world.seed,worldPlan,
    // Only the obsolete station hint is changed. The station geometry, lifts,
    // guideway and ordered stops all come from the same generated world.
    query:(...args)=>world.query(...args).map(f=>f.id===landing.id?{...f,stationId:'retired-stop'}:f),
    roleSource:{read(id){
      assert.equal(id,landing.id)
      return {...packet,context:{...packet.context,lookup,resolveRole}}
    }}
  }
}

test('station roles survive a lift save and refuse a different world or a stale station',()=>{
  const scenes=['0','00'].map(stationScene)
  assert.notEqual(scenes[0].packet.state.planKey,scenes[1].packet.state.planKey)
  assert.notDeepEqual(scenes[0].station.p,scenes[1].station.p)
  for(const [i,scene] of scenes.entries()){
    const {world,entry,landing,board,query,packet}=scene
    const before=reopen(packet)
    const plan=reopen(packet.context.plan)
    const active=worker(scene,packet,plan)
    const site=bindResolveRole(active,entry)
    assert.equal(site.legacy,false)
    assert.deepEqual(site.receipt,packet.context.reply.data.receipt)
    assert.equal(site.id,board.id)
    const recovered=departures(active,landing)
    assert(validWorldResult(query,recovered))
    assert.deepEqual(recovered,board)
    const saved=reopen(packet)
    const reordered=reopen(plan)
    reordered.bindings.reverse()
    assert.deepEqual(departures(worker(scene,saved,reordered),landing),board)

    const reject=(source,code,field)=>{
      assert.throws(()=>departures(source,landing),{code,field})
      assert.deepEqual(packet,before)
    }
    const foreign=scenes[1-i].packet
    // A local feature ID can recur in both worlds. Correlation by ID alone
    // must not authorise a different seed's otherwise valid atlas answer.
    reject(worker(scene,{...foreign,featureId:landing.id},plan),'version_conflict','world.planKey')
    const otherRole=reopen(saved)
    otherRole.context.reply.data.receipt.role=entry.stationId
    reject(worker(scene,otherRole,plan),'binding_conflict','reply.data.receipt.role')
    const late=reopen(saved)
    late.context.reply.generation--
    reject(worker(scene,late,plan),'stale_reply','reply.generation')
    reject({...active,roleSource:null},'missing_provider','world.roleSource')
    const moved=reopen(plan)
    moved.bindings[1].at[0]++
    reject(worker(scene,saved,moved),'binding_conflict','reply.data.receipt.at')
    const missing=reopen(plan)
    missing.bindings[0].aliasOf='retired-stop'
    reject(worker(scene,saved,missing),'missing_required_role',
      'context.plan.bindings.'+packet.input.role+'.aliasOf')
    reject(worker(scene,saved,{...plan,version:2}),'version_conflict','context.plan.version')
    assert.deepEqual(saved,before)
    assert.deepEqual(departures(worker(scene,reopen(saved),plan),landing),board)
    assert.deepEqual(departures(world,landing),board)
  }
})
