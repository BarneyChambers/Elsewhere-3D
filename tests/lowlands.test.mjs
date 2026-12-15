import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {structureAt} from '../Elsewhere/src/grade.js'
import {Space} from '../src/space.js'
import {Land} from '../src/tiles.js'
import {Game} from '../src/game.js'
import {panorama} from '../src/panorama.js'
import {inspect} from '../src/inspection.js'
import {chooseSpawn} from '../src/spawn.js'
import {waterbusLine,waterbusPose,waterbusSchedule,waterbusHull} from '../src/waterbus.js'
import {trainPosition} from '../src/monorail.js'
import {startTrainTrip,advanceTrainTrip,leaveTrainTrip} from '../src/train-trip.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {departures,arrival,finishTrip} from '../src/transit.js'
import {basis,centroid,tile,dist,lerp,add,normal,dot,sub} from '../src/geo.js'

const world=new World('Halcyon'),s=world.lowlands(),land=new Land(world),space=new Space()
const line=waterbusLine(s),clock=waterbusSchedule(line)
function load(p){
  if(!space.get(p))space.add(land.generate(...p.map(tile),0))
  return space.get(p)
}
const close=(x,y,r=.005)=>assert.ok(Math.abs(x-y)<r,x+' differs from '+y)

test('the polder floor, main drain, mill, pump and fish market keep their distinct elevations and interiors',()=>{
  const crop=s.plots[0],p=centroid(crop.p)
  load(p)
  assert.equal(space.water(p),false)
  close(space.ground(p),s.field)
  const info=inspect(world,p).polder
  assert.equal(info.crop,crop.polder.crop)
  close(info.lift,-s.sump)
  assert.equal(info.ditch,world.drainageRoute(crop.id).sections[0].tags.name)
  const drain=lerp(...s.reach.p,.5)
  load(drain)
  assert.equal(space.water(drain),true)
  close(space.ground(drain),s.sump)
  for(const [f,hall,kind,count] of [[s.pump,'pumps','pump',2],[s.market,'fishmarket','fishstall',8]]){
    const centre=f.polder.centre
    load(centre)
    const room=space.room(centre)
    assert.equal(room.hall,hall)
    assert.equal(room.y,f.structure.start)
    assert.equal(room.stairs.levels,2)
    close(dist(room.door,f.polder.door),0)
    assert.ok(room.fittings.filter(q=>q.type===kind).length>=count)
    if(hall==='pumps')for(const q of room.fittings.filter(q=>q.type===kind)){
      assert.ok(dot(sub(q.p,centre),s.u)<0)
      close(Math.abs(dot(sub(q.p,centre),s.v)),3.43)
    }
    assert.ok(!space.level(room,1).fittings.some(q=>q.type===kind))
  }
  for(const f of [s.mill,s.pump,s.market,s.beacon,s.houseboats[0]]){
    const d=load(f.polder.centre||f.p[0])
    assert.ok(d.base.data.every(Number.isFinite))
    assert.ok(d.near.data.every(Number.isFinite))
  }
})

test('walkers and cars take both ramps while the water and the towpaths underneath remain independent',()=>{
  for(const f of s.bridges)for(const p of f.p)load(p)
  for(const f of s.bridges){
    const {centre:p,u,span,clearance}=f.polder
    const drive=f.tags.highway!=='footway'
    for(const dir of [f.p,f.p.slice().reverse()]){
      let prev=s.quay
      for(let i=1;i<dir.length;i++){
        const n=Math.ceil(dist(dir[i-1],dir[i])/.53)
        for(let k=0;k<=n;k++){
          const pt=lerp(dir[i-1],dir[i],k/n)
          load(pt)
          const h=structureAt(f.structure,pt)
          const y=drive?space.height(pt,prev):space.ground(pt,prev)
          close(y,h)
          assert.ok(!space.water(pt,prev),f.id)
          assert.ok(!space.solid(pt,y,drive?1.31:.35,drive?3.42:1.78),f.id)
          prev=y
        }
      }
    }
    assert.equal(space.water(p,0),true)
    close(space.ground(p,0),0)
    close(space.ground(p),clearance+.63)
    for(const d of [-1,1]){
      const q=add(p,u,d*(span-5))
      close(space.ground(q,s.quay),s.quay)
      assert.ok(!space.solid(q,s.quay,.37,1.78),f.id)
    }
  }
  const reading=inspect(world,s.breakwater.polder.centre)
  close(reading.polder.clearance,s.breakwater.polder.clearance)
})

test('each W1 pontoon has a dry connection, a clear passenger spawn and three clockwise departures',()=>{
  for(const {index,stop,access,berth,metres} of s.stops){
    const p=stop.p[0],d=load(p)
    const fixture=d.fixtures.find(f=>f.id===stop.id)
    assert.equal(fixture.service,'Waterbus')
    assert.equal(d.lines[0].id,line.id)
    close(dist(waterbusPose(line,metres).p,berth),0)
    assert.ok(space.water(berth))
    for(let i=1;i<access.p.length;i++)for(let j=0;j<=36;j++){
      const q=lerp(access.p[i-1],access.p[i],j/36)
      load(q)
      const y=structureAt(access.structure,q)
      close(space.ground(q),y)
      assert.ok(!space.solid(q,y,.36))
      assert.equal(space.water(q),false)
    }
    close(dist(space.safeSpot(p,.86,true,9),p),0)
    const dep=departures(world,fixture)
    assert.equal(dep.trips.length,3)
    let t=0
    for(const [i,trip] of dep.trips.entries()){
      const to=s.stops[(index+i+1)%4]
      assert.equal(trip.kind,'Waterbus')
      assert.equal(trip.id,to.stop.id)
      assert.equal(trip.ref,'W1')
      assert.equal(trip.stops,i+1)
      assert.ok(trip.minutes>t)
      t=trip.minutes
      const metres=(to.metres-s.stops[index].metres+s.waterbus.polder.metres)%s.waterbus.polder.metres
      close(trip.metres,metres,.501)
      assert.deepEqual(arrival(world,trip),to.stop.p[0])
    }
  }
})

test('the timed loop stays in navigable water with the same pose over the seam and a clear bow',()=>{
  assert.equal(clock.legs.length,4)
  assert.ok(waterbusHull().data.every(Number.isFinite))
  const circuit=s.waterbus.polder.metres
  close(dist(waterbusPose(line,-.001).p,waterbusPose(line,.001).p),.002)
  for(let t=0;t<clock.period;t+=.39){
    const state=trainPosition(clock,t),{p,u}=waterbusPose(line,state.at)
    const next=trainPosition(clock,t+clock.period)
    close(dist(p,waterbusPose(line,next.at).p),0)
    assert.ok(state.speed>=0&&state.speed<=5.701)
    for(const x of [-5.18,0,5.18]){
      const q=add(p,u,x)
      load(q)
      assert.ok(space.water(q,0))
      assert.ok(!space.solid(q,0,1.68,3.76))
    }
    for(const d of [-1,1])assert.equal(world.terrainAt(...add(p,normal(u),d*1.71)).water,'canal')
    close(dist(waterbusPose(line,state.at+circuit).p,p),0)
  }
})

test('an onboard journey can wrap at West Gate, preserve the checkpoint and apply one ticket on arrival',()=>{
  const {stop}=s.stops[2]
  const start={...chooseSpawn(world,4,stop.p[0]),seed:world.seed}
  const g=new Game(start,{mode:'explore',nonce:4})
  g.integrate(land.generate(...start.p.map(tile),0))
  g.readyAtSpawn(false,true)
  g.updateContext()
  const fixture=g.prompt.item,from=g.p.slice()
  assert.equal(fixture.id,stop.id)
  const ticket=departures(world,fixture).trips.at(-1)
  assert.equal(ticket.id,s.stops[1].stop.id)
  const boardingY=g.y
  assert.ok(startTrainTrip(g,stop.id,ticket))
  g.space.get=p=>load(p)
  g.trainTrip.rate=6
  const seen=new Set()
  let arrived=false
  for(let k=0;k<2100&&!arrived;k++){
    g.trainTrip.view=k%2
    arrived=advanceTrainTrip(g,.05)
    const {camera,state}=g.trainTrip
    assert.ok([...camera.p,camera.y,g.yaw,g.pitch].every(Number.isFinite))
    assert.ok(camera.y<s.bridges[1].polder.clearance)
    if(state.stopped)seen.add(state.from.id)
  }
  assert.ok(arrived)
  assert.ok(seen.has(s.stops[0].stop.id))
  close(dist(g.p,s.stops[1].berth),0)
  assert.deepEqual(validateSurvivor(g.snapshot(),g.seed).p,from)
  g.space.get=()=>undefined
  assert.equal(leaveTrainTrip(g),ticket)
  assert.deepEqual(g.p,from)
  assert.equal(g.y,boardingY)
  assert.equal(finishTrip(g,ticket),true)
  assert.equal(g.stats.transit,ticket.metres)
  assert.equal(g.stats.journeys,1)
})

test('the distant mill, quays and bridge silhouette survive both horizon resolutions',()=>{
  const q=basis(s.c,s.u)
  for(const res of [0,1024]){
    const scene=panorama(land,q(-250,0),res)
    assert.ok(scene.position.every(Number.isFinite))
    assert.ok(scene.indices.every(i=>i<scene.position.length/3))
    let mill=false
    for(let k=0;k<scene.position.length;k+=3){
      if(scene.position[k+1]>s.crest+21&&scene.position[k]<-900)mill=true
    }
    assert.ok(mill)
  }
})
