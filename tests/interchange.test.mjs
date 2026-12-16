import assert from 'node:assert/strict'
import test from 'node:test'
import {World} from '../Elsewhere/src/world.js'
import {structureAt} from '../Elsewhere/src/grade.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {Game} from '../src/game.js'
import {chooseSpawn} from '../src/spawn.js'
import {departures,arrival,changeLevel} from '../src/transit.js'
import {monorailSchedule,trainPosition,carriagePose,monorailCar} from '../src/monorail.js'
import {startTrainTrip,advanceTrainTrip,leaveTrainTrip} from '../src/train-trip.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {cars} from '../src/car-models.js'
import {moveCar} from '../src/car-impact.js'
import {tile,add,sub,basis,normal,along,length,dist} from '../src/geo.js'

const world=new World('Halcyon'),fs=world.cityLevels(),land=new Land(world)
const stations=fs.filter(f=>f.transit.kind==='station')
const route=fs.find(f=>f.transit.kind==='guideway')

test('the single suspended shuttle stops at every platform in both directions without teleporting',()=>{
  const timetable=monorailSchedule(route)
  assert.equal(timetable.legs.length,2*(stations.length-1))
  assert.ok(monorailCar().data.every(Number.isFinite))
  for(const leg of timetable.legs){
    const start=trainPosition(timetable,leg.start+1)
    assert.equal(start.speed,0)
    assert.ok(start.stopped)
    assert.ok(Math.abs(start.at-leg.from.at)<1e-6)
    const arrival=trainPosition(timetable,leg.end-.00001)
    assert.ok(arrival.speed<.001&&Math.abs(arrival.at-leg.to.at)<.001)
    const station=stations.find(s=>s.id===leg.from.id)
    for(const offset of [-5,5]){
      const pose=carriagePose(route,start.at+offset)
      assert.ok(Math.abs(pose.y-station.transit.platform-3.85)<1e-6)
      assert.ok(Math.abs(pose.pitch)<.001)
    }
  }
  let last=carriagePose(route,route.transit.stops[0].at)
  for(let t=0;t<timetable.period;t+=.25){
    const a=trainPosition(timetable,t),b=trainPosition(timetable,t+timetable.period)
    assert.ok(Math.abs(a.at-b.at)<1e-6)
    const q=carriagePose(route,a.at)
    assert.ok(dist(q.p,last.p)<3.85&&Math.abs(q.pitch)<.12)
    last=q
  }
})

test('passages, cross streets and platforms have real floors and accessible lift lobbies',()=>{
  const space=new Space()
  const load=p=>{
    if(space.get(p))return
    const d=land.generate(...p.map(tile),0)
    for(const l of d.labels)if(l.style&&typeof l.style==='object')assert.ok(Number.isFinite(l.style.ink),l.text)
    space.add(d)
  }
  for(const f of stations){
    const {u,side,platform,concourse,half}=f.transit,q=basis(f.p[0],u)
    const lifts=fs.filter(g=>g.stationId===f.id)
    for(const l of lifts){
      load(l.p[0])
      for(const floor of l.transit.levels)load(floor.p)
    }
    const doors=space.nearby(f.p[0],'fixtures',75).filter(g=>g.levels&&g.id.startsWith(f.id+'/'))
    assert.equal(doors.length,9)
    for(const door of doors){
      const y=door.y-1.29
      assert.ok(Math.abs(space.ground(door.p,y)-y)<.03)
      assert.ok(!space.solid(door.p,y,.37))
    }
    const walk=(a,b,y)=>{
      let p=a
      for(let d=0;d<=dist(a,b);d+=.25){
        const next=along([a,b],d)
        load(next)
        p=space.move(p,sub(next,p),y,.33,1.72)
        assert.ok(dist(next,p)<.01)
        assert.ok(Math.abs(space.ground(p,y)-y)<.02)
        assert.ok(Math.abs(space.height(p)-y)>4.1)
      }
    }
    walk(q(-14,side*3.9),q(14,side*3.9),platform)
    walk(q(-half,side*3.9),q(half,side*3.9),concourse)
    walk(q(0,side*3.9),q(0,-side*3.9),concourse)
    const p=q(0,side*3.9)
    assert.equal(space.ground(p),space.height(p))
    assert.equal(space.ground(p,platform+.6),platform)
    assert.ok(space.solid(q(0,side*1.48),platform))
    assert.ok(space.solid(q(0,-side*7.1),concourse))
  }
})

test('lift entrances stay clear of kerb furniture and parked cars, including across sector edges',()=>{
  for(const [seed,stops] of [['barney',['0C','4B']],['Ember-Field',['0D','1B']],['Sea',['3D']]]){
    const w=new World(seed),land=new Land(w),space=new Space()
    for(const stop of stops){
      const lift=w.cityLevels().find(f=>f.id.endsWith('/stop/'+stop[0]+'/lift/'+stop[1]))
      const door=lift.transit.levels.find(l=>!l.level)
      for(const p of [lift.p[0],...lift.transit.levels.map(l=>l.p)]){
        if(!space.get(p))space.add(land.generate(...p.map(tile),0))
      }
      const lobbies=space.nearby(door.p,'fixtures',4).filter(f=>f.id===lift.id)
      assert.equal(lobbies.length,lift.transit.levels.length)
      const apron=lobbies.find(f=>!f.level)
      assert.deepEqual(apron.p,door.p)
      assert.ok(!space.solid(apron.p,space.height(apron.p),.4))
      const pavement=space.height(apron.p)
      assert.equal(apron.y,pavement+1.29)
      assert.equal(apron.levels.find(l=>!l.level).y,pavement)
      assert(space.get(apron.p).fixtures.includes(apron))
    }
  }
})

test('a real player can use the lift, save below the road and board a direct train to the far terminus',()=>{
  const first=stations[0],start={...chooseSpawn(world,4,first.transit.entry),seed:world.seed}
  const load=saved=>{
    const g=new Game(start,{mode:'explore',nonce:4,saved})
    g.integrate(land.generate(...start.p.map(tile),0))
    g.readyAtSpawn(!!saved,!saved)
    return g
  }
  const g=load()
  const door=g.prompt.item
  assert.equal(door.level,0)
  assert.equal(door.code,'A')
  assert.ok(changeLevel(g,door,-1))
  assert.equal(g.y,first.transit.concourse)
  assert.ok(!changeLevel(g,door,1))
  const resumed=load(g.snapshot())
  assert.equal(resumed.y,g.y)
  assert.equal(resumed.prompt.item.level,-1)
  assert.ok(changeLevel(resumed,resumed.prompt.item,1))
  assert.equal(resumed.y,first.transit.platform)
  resumed.updateContext()
  const landing=resumed.prompt.item
  assert.equal(landing.level,1)
  const {trips,kind}=departures(world,landing)
  assert.equal(kind,'Monorail')
  assert.equal(trips.length,stations.length-1)
  for(const trip of trips){
    const to=stations.find(f=>f.id===trip.id)
    assert.equal(trip.kind,'Monorail')
    assert.equal(trip.ref,'S1')
    assert.ok(trip.minutes>0&&trip.metres>300)
    assert.deepEqual(arrival(world,trip),to.transit.entry)
    assert.ok(departures(world,{id:to.id,p:to.p[0]}).trips.some(t=>t.id===first.id&&t.metres===trip.metres))
  }
  assert.ok(changeLevel(resumed,landing,0))
  assert.equal(resumed.y,resumed.space.height(resumed.p))
})

test('a scenic journey waits for streaming, visits intermediate stops, and checkpoints the boarding platform',()=>{
  for(const f of [stations[0],stations.at(-1)]){
    const start={...chooseSpawn(world,4,f.transit.entry),seed:world.seed}
    const g=new Game(start,{mode:'explore',nonce:4})
    g.integrate(land.generate(...start.p.map(tile),0))
    g.readyAtSpawn(false,true)
    const lift=g.space.nearby(g.p,'fixtures',6).find(l=>l.level===0&&l.code==='A')
    g.p=lift.p;g.y=lift.y-1.29
    assert.ok(changeLevel(g,lift,1))
    g.updateContext()
    const {trips}=departures(world,g.prompt.item),ticket=trips.at(-1)
    const before=g.p.slice(),y=g.y
    assert.ok(startTrainTrip(g,f.id,ticket))
    const boarding=g.trainTrip.phase
    g.space.get=()=>undefined
    assert.equal(advanceTrainTrip(g,1),false)
    assert.ok(g.trainTrip.waiting)
    assert.equal(g.trainTrip.phase,boarding)
    // Once every sector has been supplied the ride is independent of
    // stream order and view. Test both directions at the highest rate.
    g.space.get=()=>true
    g.trainTrip.rate=6
    let arrived=false
    const seen=new Set()
    for(let k=0;k<5000;k++){
      g.trainTrip.view=k%2
      arrived=advanceTrainTrip(g,.05)
      const {state,camera}=g.trainTrip
      assert.ok([...camera.p,camera.y,g.camYaw,g.y].every(Number.isFinite))
      if(state.stopped)seen.add(state.from.id)
      if(arrived)break
    }
    assert.ok(arrived)
    assert.ok(seen.size>=stations.length-1)
    assert.ok(dist(g.p,ticket.p)<.1)
    assert.deepEqual(validateSurvivor(g.snapshot(),g.seed).p,before)
    assert.equal(leaveTrainTrip(g),ticket)
    assert.deepEqual(g.p,before)
    assert.equal(g.y,y)
  }
})

test('the car follows both surveyed ramps through sector seams while a second lane remains below',()=>{
  const deck=fs.find(f=>f.transit.kind==='viaduct'),u=deck.transit.u
  const space=new Space(),drive={space},d=length(deck.p),start=add(deck.p[0],u,-2)
  for(let k=-5;k<d+12;k+=6){
    const p=add(deck.p[0],u,k)
    if(!space.get(p))space.add(land.generate(...p.map(tile),0))
  }
  let seams=0
  const car={p:start,id:'test',y:space.height(start),u,v:0,model:0}
  for(let x=0;x<=d;x+=.3){
    const p=along(deck.p,x),y=structureAt(deck.structure,p)
    if(space.get(car.p)!==space.get(p))seams++
    assert.ok(moveCar(drive,car,u,p,cars[0]))
    assert.ok(Math.abs(car.y-y)<.05)
    assert.ok(dist(p,car.p)<.02)
    if(x>90&&x<d-90){
      const ground=space.height(p)
      assert.ok(ground<y-4.5)
      assert.equal(space.height(p,ground),ground)
      assert.equal(space.ground(p,ground),ground)
      assert.ok(!space.solid(p,ground,.7,2.4))
      assert.ok(space.solid(add(p,normal(u),1.89),y,.23))
    }
  }
  assert.ok(seams>=3)
})
