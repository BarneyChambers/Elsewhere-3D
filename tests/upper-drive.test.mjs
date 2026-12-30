import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {structureAt} from '../Elsewhere/src/grade.js'
import {route} from '../Elsewhere/src/path.js'
import {planRoute} from '../Elsewhere/src/routing.js'
import {along,length,tile,add,normal,heading,dist} from '../src/geo.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {chooseSpawn} from '../src/spawn.js'
import {applyRoute,atDestination,directionsPlan,restoreDirections} from '../src/itinerary.js'
import {departure,returnTrips} from '../src/map-return.js'
import {scanArrival} from '../src/pace-arrival.js'
import {Navigation} from '../src/navigation.js'
import {FieldMap} from '../src/map.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {Generator} from '../src/files.js'
import {validWorldRequest,validWorldResult} from '../src/worker-contract.js'

const copy=x=>JSON.parse(JSON.stringify(x))

async function realWorker(t){
  const previous=Object.getOwnPropertyDescriptor(globalThis,'self')
  t.after(()=>{if(previous)Object.defineProperty(globalThis,'self',previous);else delete globalThis.self})
  const wire={
    postMessage(task){
      assert.ok(validWorldRequest(task))
      const data=world.request=structuredClone(task)
      queueMicrotask(()=>self.onmessage({data}))
    },
    terminate(){}
  }
  globalThis.self={postMessage:m=>{
    const data=structuredClone(m)
    world.alter?.(data)
    wire.onmessage({data})
  }}
  await import('../src/worker.js')
  const world=new Generator({prepare:async()=>'local',create:()=>wire})
  t.after(()=>world.close())
  await world.init()
  return world
}

function road(seed){
  const world=new World(seed,{cacheScale:.08}),land=new Land(world)
  const deck=world.cityLevels().find(f=>f.transit.kind==='viaduct')
  const mid=length(deck.p)/2,a=along(deck.p,mid),b=along(deck.p,mid-32)
  const start={...chooseSpawn(world,0,a),seed}
  function play(saved){
    const g=new Game(start,{mode:'explore',nonce:0,saved})
    for(const point of [a,b]){
      if(!g.space.get(point))g.integrate(land.generate(...point.map(tile),0,'explore','coarse',0))
    }
    g.readyAtSpawn(!!saved)
    return g
  }
  function place(g,p,raised){
    const {u}=deck.transit
    const y=raised?structureAt(deck.structure,p):g.space.height(p)
    const v=g.vehicles['test-car']??={id:'test-car',model:0,v:0,hp:100,fuel:60,modified:true}
    Object.assign(v,{p:p.slice(),u:u.slice(),y,yaw:heading(u)})
    g.driving=v.id
    g.p=p.slice()
    g.y=y
  }
  return {world,deck,a,b,play,place}
}

test('a street pin survives a pass six metres above it and clears only on the right road',()=>{
  const {deck,a,play,place}=road('0')
  const g=play()
  place(g,a,true)
  assert.equal(g.space.publicFloor(g.p,g.y).id,deck.id)
  assert.ok(g.y>g.space.height(a)+6)
  g.marker=a.slice()
  assert.equal(atDestination(g),false)
  g.updateGuidance()
  assert.deepEqual(g.marker,a)
  place(g,a,false)
  assert.equal(atDestination(g),true)
  g.updateGuidance()
  assert.equal(g.marker,null)
})

test('drive the ramp, reopen, and route back to the same U1 in Return trips',async t=>{
  const worker=await realWorker(t)
  for(const seed of ['0','00']){
    const {world,deck,a,b,play,place}=road(seed)
    await worker.ask('start',{nonce:0,seed,point:a})
    const g=play()
    place(g,a,true)
    const start=departure(g)
    g.marker=b.slice()
    const expected=route(world,a,b,{mode:'drive',startLevel:1,buffer:500,maxSnap:160,roadbook:true})
    const plan=await directionsPlan(g,worker,{a:start.p,b:g.marker,mode:'drive'})
    assert.equal(plan.ways[0],deck.id,'Field Map lost the upper road at departure')
    assert.equal(plan.metres,expected.metres)
    assert.deepEqual(plan.upperRoads,{from:deck.id})
    const task=worker.request
    assert.deepEqual(task.upperRoads,plan.upperRoads)
    const retry=copy(task)
    const pending=worker.ask('route',retry)
    retry.a[0]+=12
    retry.b[1]-=31
    retry.upperRoads.from='a different bridge'
    assert.deepEqual((await pending).upperRoads,plan.upperRoads)
    worker.alter=reply=>{delete reply.data.upperRoads}
    await assert.rejects(worker.ask('route',task),/unexpected data/)
    delete worker.alter
    await assert.rejects(worker.ask('route',{...task,upperRoads:{from:''}}),/Invalid world request/)
    assert.equal(worker.waiting.size,0)
    for(const upperRoads of [undefined,{to:deck.id},{from:'other'}]){
      assert.equal(validWorldResult(task,{...plan,upperRoads}),false)
    }
    assert.equal(validWorldResult(task,{...plan,snap:[5,0]}),false)
    assert.equal(validWorldResult(task,{...plan,roadbook:undefined}),false)
    assert.equal(validWorldResult({...task,upperRoads:undefined},plan),false)
    const map=new FieldMap({game:g})
    map.setRoute(plan,start)
    assert.deepEqual(g.route,expected.p)
    g.updateGuidance()
    assert.ok(g.directions.remaining>650)
    assert.match(map.itinerary().details,/U1/)
    // The lower road starts exactly where the exit ramp ends. The driver
    // still has to turn, even after all four wheels leave the deck.
    const ride=()=>new Navigation(plan.p,plan.roadbook,plan.upperRoads)
    const exit=deck.p.at(-1),{u}=deck.transit,across=normal(u),backward=u.map(x=>-x)
    const nav=ride()
    assert.match(nav.guide(add(exit,u,-8),true,u,deck.id).text,/U-turn/)
    const past=add(exit,u,3)
    assert.match(nav.guide(past,true,u).text,/U-turn · Now/)
    assert.match(ride().guide(past,true,u).text,/U-turn · Now/)
    assert.match(nav.guide(add(add(exit,u,7),across,-3),true,across).text,/U-turn/)
    const streetSide=add(add(exit,u,-6),across,-3.6)
    assert.match(nav.guide(streetSide,true,backward).text,/Destination/)
    assert.match(ride().guide(streetSide,true,backward).text,/Destination/)
    const missed=ride()
    missed.guide(add(exit,u,-8),true,u,deck.id)
    assert.match(missed.guide(add(exit,u,20),true,u).text,/Rejoin route/)
    // The tyre is closer in plan to a later stretch on the lower street.
    // The guidance must stay on the deck even on its first projection.
    const toward=add(a,normal(deck.transit.u),-.54)
    place(g,toward,true)
    const flat=new Navigation(plan.p,plan.roadbook)
    assert.ok(flat.guide(toward,true,deck.transit.u).remaining<40,'control requires overlapping lanes')
    g.navigator=null
    g.updateGuidance()
    assert.ok(g.directions.remaining>650,'the route skipped the exit ramp')
    place(g,a,true)
    const saved=copy(g.snapshot())
    validateSurvivor(saved)
    assert.deepEqual(saved.upperDrive.upperRoads,plan.upperRoads)
    assert.equal(saved.navigation,undefined)
    assert.equal(saved.route,undefined)
    const malformed=copy(saved)
    malformed.upperDrive.upperRoads.from=''
    assert.throws(()=>validateSurvivor(malformed),/drive|road/i)
    const resumed=play(copy(saved))
    assert.equal(resumed.driving,g.driving)
    assert.equal(await restoreDirections(resumed,worker),true)
    assert.equal(resumed.routePlan.metres,plan.metres)
    const restored=resumed.routePlan.metres
    assert.deepEqual(resumed.routePlan.upperRoads,plan.upperRoads)
    new FieldMap({game:resumed})
    const [home]=[...returnTrips(resumed)].filter(r=>r.origin)
    assert.equal(home.upperRoad,deck.id)
    assert.ok(dist(a,home.p)<.01)
    place(resumed,b,false)
    assert.equal(atDestination(resumed),true)
    resumed.updateGuidance()
    resumed.marker=home.p
    const back=await directionsPlan(resumed,worker,{a:b,b:home.p,mode:'drive',upperRoads:{to:home.upperRoad}})
    assert.equal(back.ways.at(-1),deck.id)
    assert.ok(back.metres>630)
    applyRoute(resumed,back,'drive')
    const returnSave=copy(resumed.snapshot())
    validateSurvivor(returnSave)
    const returning=play(copy(returnSave))
    assert.equal(await restoreDirections(returning,worker),true)
    const pace=()=>scanArrival(returning,returning.vehicles[returning.driving],{pin:returning.marker.slice()})
    assert.equal(pace(),false,'a driver beneath a U1 pin cannot trigger the pace cue')
    place(returning,b,true)
    assert.equal(pace(),true,'the real U1 lane reaches its own pin')
    place(returning,a,false)
    assert.equal(atDestination(returning),false)
    place(returning,a,true)
    assert.equal(atDestination(returning),true)
    const stale=play(copy(returnSave))
    stale.resumeRoute.upperRoads.to+='-removed'
    const marker=stale.marker
    assert.equal(await restoreDirections(stale,worker),false)
    assert.equal(stale.marker,marker)
    assert.equal(stale.route,null)
    assert.equal(atDestination(stale),false)
    place(stale,b,false)
    const street=await directionsPlan(stale,worker,{a:b,b:a,mode:'drive'})
    assert.equal(street.upperRoads,undefined)
    assert.ok(Math.abs(street.metres-32)<.01)
    assert.deepEqual(street,planRoute(world,b,a,{mode:'drive'},'field'))
    const onDeck=await directionsPlan(stale,worker,{a:b,b:a,mode:'drive',upperRoads:{from:deck.id,to:deck.id}})
    applyRoute(stale,onDeck,'drive')
    stale.updateGuidance()
    assert.equal(stale.directions.text,'Rejoin U1 at the ramp')
    assert.match(new FieldMap({game:stale}).routeStatus(),/Rejoin U1 at the ramp/)
    place(stale,b,true)
    stale.tick=9
    stale.updateGuidance()
    assert.doesNotMatch(stale.directions.text,/Rejoin/)
    t.diagnostic('UPPER_DRIVE '+JSON.stringify({seed,deck:deck.id,a,b,metres:plan.metres,back:back.metres,
      restore:restored,street:street.metres,first:plan.roadbook.steps[0].name}))
  }
})

test('only a drive accepts a bounded selection of surveyed upper roads',()=>{
  const q={op:'route',id:12,mode:'drive',a:[0,0],b:[1,1],upperRoads:{to:'lane'}}
  assert.ok(validWorldRequest(q))
  for(const mode of ['cycle','walk','wheelchair','transit',undefined])
    assert.equal(validWorldRequest({...q,mode}),false)
  for(const upperRoads of [null,[],{}, {from:''},{from:'a',level:1},{to:'a'.repeat(513)}, {to:NaN},
    {get from(){throw Error('unexpected read')}}]){
    assert.equal(validWorldRequest({...q,upperRoads}),false)
  }
  assert.equal(validWorldRequest({...q,floors:{startLevel:0,endLevel:1}}),false)
})

test('an adjacent ramp lip does not move a surface departure onto the upper road',()=>{
  const floor={kind:'viaduct',id:'real road',y:4.5,upperRoad:true}
  const g={driving:'car',vehicles:{car:{p:[2,3],y:4}},p:[2,3],y:4,
    space:{height:()=>4,publicFloor:()=>floor}}
  assert.equal(departure(g).upperRoad,undefined)
  g.vehicles.car.y=4.5
  assert.equal(departure(g).upperRoad,floor.id)
  floor.upperRoad=false
  assert.equal(departure(g).upperRoad,undefined)
})
