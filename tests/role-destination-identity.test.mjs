import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {saveWorld,restoreWorld} from '../Elsewhere/src/saves.js'
import {departures,arrival} from '../src/transit.js'

// Start from a live lift ticket. A serialised or copied ticket would already
// be detached and could hide an alias to the route's destination coordinates.
async function checkDestination(seed) {
  const world=new World(seed,{cacheScale:.06})
  const line=world.cityLevels()
  const lift=line.find(f=>f.transit?.kind==='lift')
  assert(lift)
  const fixture={id:lift.id,p:lift.p[0].slice()}
  const board=departures(world,fixture)
  const ticket=board.trips[0]
  assert(ticket)
  const origin=ticket.boarding.roleClaim.receipt
  assert.equal(origin.role,lift.id)
  assert.equal(origin.siteId,lift.stationId)
  assert.notEqual(ticket.id,origin.siteId)
  const destination=line.find(f=>f.id===ticket.id&&f.transit?.kind==='station')
  const guide=line.find(f=>f.id===ticket.line&&f.transit?.kind==='guideway')
  const stop=guide.transit.stops.find(item=>item.id===ticket.id)
  assert(destination&&stop)
  assert.equal(destination.transit.route,ticket.line)
  const location=destination.p[0].slice()
  const entrance=destination.transit.entry.slice()
  assert.deepEqual(ticket.p,location)
  assert.deepEqual(stop.p,location)
  assert.deepEqual(stop.entry,entrance)
  const original=structuredClone(ticket)
  const text=await saveWorld(world,{progress:{ticket:original}})
  assert.deepEqual(arrival(world,original),entrance)

  // A postMessage clone preserves internal references. A bad saved claim
  // on one trip cannot invalidate the board or the remaining destinations.
  const wire=structuredClone(board)
  const [bad,other]=wire.trips
  assert(other)
  const sibling=line.find(f=>f.id===other.id&&f.transit?.kind==='station')
  const at=origin.at[0]+4096
  bad.boarding.roleClaim.bindings[0].at[0]=at
  bad.boarding.roleClaim.receipt.at[0]=at
  assert.throws(()=>arrival(world,bad),{code:'binding_conflict',field:'reply.data.receipt.at'})
  assert.deepEqual(wire.stationRole,origin)
  assert.deepEqual(other,board.trips[1])
  assert.deepEqual(arrival(world,other),sibling.transit.entry)

  // Moving an in-memory ticket must never move a stop in the atlas. An
  // unchanged ticket must remain usable in this session and after restart.
  ticket.p[0]+=4096
  const moved=structuredClone(ticket)
  assert.throws(()=>arrival(world,ticket),/Reopen departures/)
  assert.deepEqual(ticket,moved)
  assert.deepEqual(stop.p,location)
  assert.deepEqual(destination.p[0],location)
  assert.deepEqual(destination.transit.entry,entrance)
  assert.deepEqual(arrival(world,original),entrance)
  const refreshed=departures(world,original.boarding)
  assert.deepEqual(refreshed.trips.find(t=>t.id===ticket.id&&t.line===ticket.line),original)
  const opened=await restoreWorld(text,{cacheScale:.06})
  assert.equal(opened.world.seed,seed)
  assert.throws(()=>arrival(opened.world,moved),/Reopen departures/)
  assert.deepEqual(arrival(opened.world,opened.progress.ticket),entrance)
  assert.deepEqual(opened.progress.ticket,original)
  assert.equal(await saveWorld(opened.world,{progress:opened.progress}),text)
}

for(const seed of ['0','00']){
  test('a moved live ticket cannot relocate a station or invalidate the saved departure on '+seed,
    async()=>checkDestination(seed))
}
