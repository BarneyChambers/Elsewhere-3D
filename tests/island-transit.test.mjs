import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {islandsIn} from '../Elsewhere/src/isles.js'
import {dist,add,tile} from '../src/geo.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {chooseSpawn} from '../src/spawn.js'
import {arrival,departures,finishTrip} from '../src/transit.js'
import {monorailSchedule,carriagePose,trainPosition} from '../src/monorail.js'
import {islandCar,serviceMotion} from '../src/isle-carriages.js'
import {startTrainTrip,advanceTrainTrip,leaveTrainTrip} from '../src/train-trip.js'

const world=new World('Halcyon'),land=new Land(world)
const lines=islandsIn(world,world.earth.isles.box).flatMap(s=>s.features.filter(f=>f.isle.role==='service'))
const near=(a,b)=>assert(Math.abs(a-b)<.001,a+' vs '+b)
function stream(g,p){
  const [i,j]=p.map(tile)
  if(!g.space.get(p))g.integrate(land.generate(i,j,0))
}
function disembark(g,stop){
  const data=chooseSpawn(world,1,arrival(world,stop))
  g.relocate({...data,landing:stop.y})
  stream(g,stop.p)
  g.readyAtSpawn(false,true)
  near(dist(g.p,stop.p),0)
  near(g.y,stop.y)
  assert.equal(g.prompt?.action,'transit')
  assert.equal(g.prompt.item.id,stop.id)
  assert(!g.swimming&&!g.space.solid(g.p,g.y,.33))
}
function checkSaved(g,stop){
  const saved=JSON.parse(JSON.stringify(g.snapshot()))
  near(saved.floor.y,stop.y)
  const h=new Game(chooseSpawn(world,1,stop.p),{mode:'explore',saved})
  stream(h,stop.p)
  h.readyAtSpawn(true)
  near(h.y,stop.y)
  near(dist(h.p,stop.p),0)
  assert.equal(h.prompt?.item?.id,stop.id)
}

test('the five services include all through destinations with matching return fares in time and distance',()=>{
  assert.equal(lines.length,5)
  for(const f of lines){
    const {stops,service}=f.isle
    const mesh=islandCar(service)
    assert(mesh.data.every(Number.isFinite)&&mesh.data.length>2000)
    assert(mesh.indices.every(i=>i<mesh.data.length/10))
    const schedule=monorailSchedule({transit:f.isle})
    const route={...f,transit:f.isle}
    for(const station of stops){
      const board=departures(world,station)
      assert.equal(board.kind,service)
      assert.equal(board.trips.length,stops.length-1)
      for(const trip of board.trips){
        assert(trip.ride&&trip.metres>0&&trip.minutes>=1)
        const reverse=departures(world,trip).trips.find(v=>v.id===station.id)
        assert.equal(reverse.metres,trip.metres)
        assert.equal(reverse.minutes,trip.minutes)
        assert.equal(reverse.line,f.id)
      }
      const a=carriagePose(route,station.at)
      near(a.y,station.y)
      near(dist(a.p,station.p),4.7)
      assert.equal(a.pitch,0)
    }
    for(const leg of schedule.legs){
      const waiting=trainPosition(schedule,leg.start+schedule.dwell*.5)
      assert.equal(waiting.stopped,true)
      near(waiting.at,leg.from.at)
      const justBefore=trainPosition(schedule,leg.end-.001)
      near(justBefore.at,leg.to.at)
      assert(leg.velocity<=serviceMotion[service].cruise)
    }
  }
})

for(const f of lines)test(f.tags.ref+' · board, wait for unstreamed track, ride through intermediate stops and resume above the right platform',()=>{
  const {stops}=f.isle,a=stops[0],b=stops.at(-1)
  const start=chooseSpawn(world,1,a.p)
  const g=new Game(start,{mode:'explore'})
  for(const [from,to] of [[a,b],[b,a]]){
    disembark(g,from)
    checkSaved(g,from)
    const ticket=departures(world,g.prompt.item).trips.find(t=>t.id===to.id)
    assert.equal(ticket.stops,stops.length-1)
    assert(startTrainTrip(g,from.id,ticket))
    const r=g.trainTrip
    assert.equal(g.snapshot(),r.checkpoint)
    const phase=r.phase
    assert(!advanceTrainTrip(g,r.end-r.phase))
    assert(r.waiting)
    assert.equal(r.phase,phase)
    for(let k=0;k<600;k++){
      const state=trainPosition(r.schedule,Math.min(r.phase+1.3,r.end))
      const pose=carriagePose(r.route,state.at)
      stream(g,add(pose.p,pose.u,18*r.sign))
      r.view=k%2
      const finish=advanceTrainTrip(g,1.3)
      assert(!r.waiting)
      assert([r.camera.y,...r.camera.p,g.y,g.pitch,g.camYaw].every(Number.isFinite))
      near(g.y,pose.y)
      if(finish)break
    }
    near(r.phase,r.end)
    near(g.y,to.y)
    const before=g.stats.journeys||0
    assert.equal(leaveTrainTrip(g),ticket)
    near(g.y,from.y)
    assert.equal(g.trainTrip,null)
    assert(finishTrip(g,ticket))
    assert.equal(g.stats.journeys,before+1)
  }
  disembark(g,a)
  assert.equal(g.stats.journeys,2)
})
