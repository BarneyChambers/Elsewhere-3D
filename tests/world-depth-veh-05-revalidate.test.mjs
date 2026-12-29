import test from 'node:test'

import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {GENERATOR_ID} from '../Elsewhere/src/revision.js'
import {islandsIn} from '../Elsewhere/src/isles.js'
import {arrival,departures,canTravel,finishTrip} from '../src/transit.js'
import {validWorldResult} from '../src/worker-contract.js'

function station(seed){
  const world=new World(seed,{cacheScale:.08})
  const start=world.cityLevels().find(item=>item.transit?.kind==='station')
  const fixture={id:start.id,p:start.p[0].slice()}
  const board=departures(world,fixture)
  const ticket=board.trips.find(t=>t.id===start.id.slice(0,-1)+'1')
  assert.ok(ticket)
  return {world,fixture,ticket}
}

async function workerFor(seed){
  let output
  const previous=globalThis.self
  const port={postMessage(data){output=structuredClone(data)}}
  try{
    globalThis.self=port
    await import('../src/worker.js?probe='+seed)
  }finally{
    if(previous===undefined)delete globalThis.self
    else globalThis.self=previous
  }
  let id=0
  return async params=>{
    try{
      globalThis.self=port
      const request={seed,...params,id:++id}
      output=undefined
      await port.onmessage({data:structuredClone(request)})
      assert.equal(output.id,id)
      if(!output.error)assert(validWorldResult(request,output.data))
      return output
    }finally{
      if(previous===undefined)delete globalThis.self
      else globalThis.self=previous
    }
  }
}

const copy=value=>JSON.parse(JSON.stringify(value))
const reopen=/Reopen departures/

async function crossWorld(){
  const worlds=['1','01'].map(station)
  const observations=[]
  for(const {world,fixture,ticket} of worlds){
    const seed=world.seed
    const ask=await workerFor(seed)
    const foreign=worlds.find(other=>other.world.seed!==seed).ticket
    for(const field of ['id','line','origin'])assert.equal(ticket[field],foreign[field])
    assert.notDeepEqual(ticket.p,foreign.p)
    const snapshot=copy(ticket)
    const board=await ask({op:'departures',fixture})
    const offer=board.data.trips.find(t=>t.id===ticket.id&&t.line===ticket.line)
    assert.deepEqual(offer,ticket)
    if(ticket.boarding){
      const altered=copy(ticket)
      altered.from='Foreign origin'
      altered.name='Wrong terminal'
      altered.ref='F9'
      const rejected=await ask({op:'board',nonce:0,trip:altered})
      assert.match(rejected.error,reopen)
      assert.equal(rejected.data,undefined)
    }
    const local=await ask({op:'board',nonce:0,trip:copy(offer)})
    assert.deepEqual(local.data.p,arrival(world,offer))
    const stale=await ask({op:'board',nonce:0,trip:copy(foreign)})
    if(stale.error===undefined){
      // Retain the old observed landing for the separate baseline probe.
      observations.push({seed,local:local.data.p,foreign:foreign.p,accepted:stale.data.p})
      continue
    }
    assert.match(stale.error,reopen)
    assert.equal(stale.data,undefined)
    const retry=await ask({op:'board',nonce:0,trip:copy(offer)})
    assert.deepEqual(retry.data,local.data)
    assert.deepEqual(ticket,snapshot)
    observations.push({seed,local:local.data.p,foreign:foreign.p,refused:stale.error,retried:retry.data.p})
  }
  return observations
}

function changedTrip(){
  const observations=[]
  for(const seed of ['1','01']){
    const {world,ticket,fixture}=station(seed)
    const before=copy(ticket)
    assert.equal(ticket.boarding.planKey,JSON.stringify([GENERATOR_ID,seed,'world',1]))
    assert.deepEqual(ticket.boarding.p,fixture.p)
    const cases=[
      t=>{delete t.boarding},
      t=>{t.boarding.schema=2},
      t=>{t.boarding.planKey=JSON.stringify(['changed',seed,'world',1])},
      t=>{t.boarding.planKey=JSON.stringify([GENERATOR_ID,seed,'world',2])},
      t=>{t.boarding.id='missing'},
      t=>{t.boarding.p=[]},
      t=>{t.boarding.p[0]+=11},
      t=>{t.via='Unserved line'},
      t=>{t.direction='Reversed'},
      t=>{t.ref='F9'},
      t=>{t.from='Foreign origin'},
      t=>{t.name='Wrong terminal'},
      t=>{t.p[0]+=50},
      t=>{t.id='absent'},
      t=>{t.line='wrong-line'},
      t=>{t.origin='wrong-station'},
      t=>{t.ride=true},
      t=>{t.minutes++},
      t=>{t.metres=1}
    ]
    for(const mutate of cases){
      const altered=copy(ticket)
      mutate(altered)
      const prior=copy(altered)
      assert.throws(()=>arrival(world,altered),reopen)
      assert.deepEqual(altered,prior)
    }
    if(ticket.boarding.roleClaim){
      const shifted=copy(ticket)
      shifted.boarding.p[0]+=11
      assert.throws(()=>arrival(world,shifted),error=>{
        assert.match(error.message,reopen)
        assert.equal(error.code,'binding_conflict')
        assert.equal(error.field,'station.entry')
        assert.equal(error.view.action,'refresh_selection')
        assert.equal(error.cause.code,error.code)
        return true
      })
      assert.deepEqual(ticket,before)
    }
    const changed={seed,generatorId:'changed',query(){assert.fail('queried a retired world')}}
    assert.throws(()=>arrival(changed,ticket),reopen)
    const next={...changed,generatorId:GENERATOR_ID,worldPlan:{version:2,key:ticket.boarding.planKey,seed}}
    assert.throws(()=>arrival(next,ticket),reopen)
    const game={seed:seed==='1'?'01':'1',clock:124,food:99,stats:{},mode:'explore',health:100,
      advance(){assert.fail('debited an invalid trip')}}
    const snapshot=structuredClone({clock:game.clock,food:game.food,stats:game.stats})
    assert.match(canTravel(game,ticket),reopen)
    assert.equal(finishTrip(game,ticket),false)
    assert.deepEqual({clock:game.clock,food:game.food,stats:game.stats},snapshot)
    game.seed=world.seed
    assert.equal(canTravel(game,ticket),'')
    const advances=[]
    Object.assign(game,{p:fixture.p.slice(),stamina:40,staminaLimit:100,log(){},message(){},
      advance(minutes,kind){advances.push([minutes,kind]);this.clock+=minutes;return true}})
    assert.equal(finishTrip(game,copy(ticket)),true)
    assert.deepEqual(advances,[[ticket.minutes,'travel']])
    assert.equal(game.clock,snapshot.clock+ticket.minutes)
    assert.equal(game.stats.journeys,1)
    assert.equal(game.stats.transit,ticket.metres)
    assert.equal(game.tickets.length,1)
    assert.deepEqual(ticket,before)
    observations.push({seed,refused:cases.length,unchanged:true})
  }
  return observations
}

function retained(){
  const world=new World('Halcyon',{cacheScale:.08})
  const line=islandsIn(world,world.earth.isles.box).flatMap(island=>island.features)
    .find(f=>f.isle?.role==='service')
  const stop=line.isle.stops[0]
  assert.deepEqual(arrival(world,copy(stop)),stop.p)
  assert.throws(()=>arrival(world,{...stop,y:stop.y+1}),reopen)
  const island=departures(world,stop).trips[0]
  const other=line.isle.stops.find(item=>item.id===island.id)
  assert.deepEqual(arrival(world,copy(island)),other.p)
  const reverse=departures(world,other).trips.find(trip=>trip.id===stop.id)
  assert.deepEqual(arrival(world,copy(reverse)),stop.p)
  const piers=world.lowlands().stops
  const first=piers[0].stop
  const water=departures(world,{id:first.id,p:first.p[0]}).trips.at(-1)
  assert.equal(water.kind,'Waterbus')
  assert.deepEqual(arrival(world,copy(water)),piers.find(p=>p.stop.id===water.id).stop.p[0])
  const stationId='p0/0/0/metro/transit0.0/stop6'
  const fs=world.query([5228,-24164,5719,-23673],19)
  const station=fs.find(feature=>feature.id===stationId)
  const pad=fs.find(feature=>feature.id===station.railStop.platforms[0].id)
  const train=departures(world,{id:pad.id,p:pad.p[0]}).trips[0]
  assert.ok(train.sign)
  assert.throws(()=>arrival(world,{...train,sign:-train.sign}),reopen)
  const p=arrival(world,copy(train))
  assert.ok(p.every(Number.isFinite))
  const ferryWorld=new World('Ember-Field',{cacheScale:.08})
  const dock=ferryWorld.query([212400,-146390,212560,-146223],19)
    .find(feature=>feature.tags.amenity==='ferry_terminal')
  const ferry=departures(ferryWorld,{id:dock.id,p:dock.p[0]}).trips[0]
  assert.equal(ferry.kind,'Ferry')
  assert.equal(ferry.minutes,105)
  assert.ok(arrival(ferryWorld,copy(ferry)).every(Number.isFinite))
  return [island.kind,water.kind,train.kind,ferry.kind]
}

test('a restored foreign service cannot land even when both station IDs and the line match',async()=>{
  const rows=await crossWorld()
  assert.equal(rows.length,2)
  for(const row of rows){
    assert.match(row.refused,reopen)
    assert.deepEqual(row.local,row.retried)
  }
})

test('a changed generator, version, boarding point, destination label, route or cost invalidates only the stale selection',()=>{
  assert.equal(changedTrip().length,2)
})

test('island platform restores, returns, waterbus, directional rail and ferry trips retain their landings',()=>{
  assert.equal(retained().length,4)
})
