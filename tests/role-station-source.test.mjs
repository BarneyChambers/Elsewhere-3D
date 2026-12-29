import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {saveWorld,restoreWorld} from '../Elsewhere/src/saves.js'
import {resolveRole as lookup} from '../Elsewhere/src/world-depth/resolve.js'
import {resolveRole} from '../Elsewhere/src/world-depth/id/contract.js'
import {readResolveRole} from '../Elsewhere/src/world-depth/id/owner/read.js'
import {gameFormat} from '../src/saves.js'
import {arrival,departures} from '../src/transit.js'
import {validWorldRequest,validWorldResult} from '../src/worker-contract.js'

const copy=v=>JSON.parse(JSON.stringify(v))
const options={cacheScale:.06}
const pair={game:gameFormat,atlas:GENERATOR_ID,pin:GENERATOR_ID,generator:GENERATOR_ID}

// Obtain the placement again from the loaded atlas, never from the ticket.
// The canonical stop owns the source. Its generated lift inherits it.
function connect(world,generation){
  const {seed}=world
  const line=world.cityLevels()
  const stop=line.find(f=>f.transit?.kind==='station')
  const lift=line.find(f=>f.transit?.kind==='lift'&&f.stationId===stop.id)
  assert(stop&&lift)
  const planKey=JSON.stringify([GENERATOR_ID,seed,'world',1])
  const entity=JSON.stringify([planKey,'entity',stop.id,0])
  const level=stop.stratum.level,source=stop.id
  const at=[stop.p[0][0],stop.transit.platform,stop.p[0][1]]
  const plan={seed,key:planKey,version:1,bindings:[
    {role:stop.id,slot:0,siteId:stop.id,level,at,id:entity,source},
    {role:lift.id,slot:0,aliasOf:stop.id}
  ]}
  const state={planKey,revision:7,lastReceipt:{role:'prior',revision:7}}
  const accepted=copy({state,plan})
  const sourceFor=id=>{
    assert(id===stop.id||id===lift.id)
    const input={planKey,schema:1,role:id,entity,level,slot:0}
    if(id===stop.id)input.source=source
    const context={pair,plan,resolveRole,lookup,generation,requestId:23}
    const data=readResolveRole(state,input,{...context,world})
    assert.equal(data.ok,true,data.reason)
    assert.equal(data.next,state)
    assert.equal(data.receipt.source,source)
    const reply={id:23,generation,data}
    return {featureId:id,state,input,context:{...context,reply}}
  }
  world.worldPlan=plan
  world.roleSource={read:sourceFor,prepare:id=>({request:sourceFor(id)})}
  return {stop,lift,source,unchanged:()=>assert.deepEqual({state,plan},accepted)}
}

function verifyRefusal(world,ticket){
  const reasons=[]
  const query=world.query
  const before=[...world.conurbations.map.keys()]
  let calls=0
  world.query=function(...args){calls++;return query.apply(this,args)}
  try{
    for(const [name,change] of [
      ['missing',c=>{delete c.bindings[0].source}],
      ['unmatched',c=>{c.bindings[0].source+='/other'}],
      ['crossed',c=>{c.receipt.source=c.bindings[0].source+='/other'}],
      ['alias',c=>{c.bindings[1].source='foreign'}],
      ['version',c=>{c.receipt.schema=2}]
    ]){
      const altered=copy(ticket)
      change(altered.boarding.roleClaim)
      const retained=copy(altered)
      const decline=op=>{
        let failure
        assert.throws(op,e=>{
          failure=[e.code,e.field]
          return e.code===(name==='version'?'version_conflict':name==='alias'?'duplicate_binding':'invalid_reply')
        })
        assert.equal(calls,0)
        assert.deepEqual([...world.conurbations.map.keys()],before)
        assert.deepEqual(altered,retained)
        return failure
      }
      const first=decline(()=>departures(world,altered.boarding))
      assert.deepEqual(decline(()=>departures(world,altered.boarding)),first)
      assert.deepEqual(decline(()=>arrival(world,altered)),first)
      reasons.push([name,...first])
    }
  }finally{
    delete world.query
  }
  return {calls,reasons}
}

for(const seed of ['0','00']){
  test('a sourced lift keeps its canonical station after save and restart '+seed,async t=>{
    const world=new World(seed,options)
    const {stop,lift,source,unchanged}=connect(world,1)
    const fixture={id:lift.id,p:lift.p[0].slice()}
    const board=departures(world,fixture)
    const ticket=board.trips[0]
    assert(ticket)
    const direct=departures(world,{id:stop.id,p:stop.p[0].slice()})
    assert.equal(direct.stationRole.entity,board.stationRole.entity)
    assert.notEqual(direct.stationRole.progressKey,board.stationRole.progressKey)
    assert.equal(direct.stationRole.source,source)
    assert.equal(board.stationRole.source,source)
    const progress=copy({ticket,selection:board.stationRole,direct:direct.trips[0]})
    const saved=await saveWorld(world,{progress})
    const reopened=await restoreWorld(saved,options)
    assert.deepEqual(reopened.progress,progress)
    const connected=connect(reopened.world,2)
    assert.equal(connected.source,source)
    const held=reopened.progress.ticket
    const resumed=departures(reopened.world,held.boarding)
    assert.deepEqual(resumed,board)
    const claim=held.boarding.roleClaim
    assert.equal(claim.receipt.source,source)
    assert.equal(claim.bindings[0].source,source)
    assert.equal(Object.hasOwn(claim.bindings[1],'source'),false)
    assert.deepEqual(departures(reopened.world,reopened.progress.direct.boarding),direct)
    const request={op:'departures',id:23,seed,fixture:held.boarding}
    assert(validWorldRequest(request))
    assert(validWorldResult(request,resumed))
    const location=arrival(reopened.world,held)
    assert.deepEqual(location,arrival(world,ticket))
    const refusals=verifyRefusal(reopened.world,held)
    assert.deepEqual(departures(reopened.world,held.boarding),resumed)
    assert.deepEqual(arrival(reopened.world,held),location)
    unchanged()
    connected.unchanged()
    assert.deepEqual(reopened.progress,progress)
    assert.equal(await saveWorld(reopened.world,{progress:reopened.progress}),saved)
    // A legacy unsourced station stays unsourced and still replays.
    const plain=new World(seed,options)
    const original=departures(plain,fixture)
    const plainClaim=original.trips[0].boarding.roleClaim
    assert(!Object.hasOwn(plainClaim.receipt,'source'))
    assert(!Object.hasOwn(plainClaim.bindings[0],'source'))
    assert.deepEqual(departures(plain,copy(original.trips[0].boarding)),original)
    t.diagnostic(JSON.stringify({seed,entry:lift.id,source,trip:held.id,departures:resumed.trips.length,
      progressKey:claim.receipt.progressKey,location,refusals}))
  })
}
