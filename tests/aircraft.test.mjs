import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {findAirfield} from '../src/airfield-plan.js'
import {airframes} from '../src/airframes.js'
import {aircraftKey,aircraftStep,movedPlanes} from '../src/aircraft.js'
import {toggleFlight} from '../src/flight.js'
import {add,dist,tile,tileKey} from '../src/geo.js'
import {aimAt,advance,world,flat} from './fixture.mjs'

const seed='Sable-KBECPX',location=[-16287446.8,-11107917.4]
const atlas=new World(seed),place=findAirfield(atlas,location)
const land=new Land(atlas),start={seed,p:place.approach,yaw:place.yaw,centre:place.p,town:place.name}
function stream(g){
  const [a,b]=g.p.map(tile)
  for(let i=a-1;i<=a+1;i++)for(let j=b-1;j<=b+1;j++){
    if(!g.space.sectors.has(tileKey(i,j)))g.integrate(land.generate(i,j,64))
  }
}
function arrive(saved){
  const g=new Game(start,{mode:'explore',testKit:false,saved})
  stream(g);g.readyAtSpawn(!!saved)
  return g
}
function board(g){
  const plane=g.planes.get(place.id)
  aimAt(g,plane.p,plane.y+airframes[plane.type].axis)
  assert.equal(g.prompt?.action,'pilot')
  g.interact()
  assert.equal(g.pilot,plane)
  return plane
}
function run(g,input,limit,done){
  for(let i=0;i<limit*20&&!done();i++){
    if(i%10===0||g.pilot.waiting)stream(g)
    g.time+=.05
    aircraftStep(g,input,.05)
  }
  assert.ok(done(),'Flight phase timed out')
}

test('airport finder places the player in sight and reach of a real parked plane',()=>{
  assert.equal(place.code,'E-1S0WKET')
  assert.equal(place.plane,'Lark 4')
  const g=arrive(),plane=g.planes.get(place.id)
  assert.ok(plane)
  assert.equal(g.snapshot().planes,undefined)
  assert.ok(g.space.dynamic.some(s=>s.entity===place.id))
  g.camYaw=place.yaw+Math.PI;g.updateContext()
  assert.notEqual(g.prompt?.action,'pilot')
  board(g)
  assert.ok(!g.space.dynamic.some(s=>s.entity===place.id))
  assert.equal(g.prompt,null)
  toggleFlight(g)
  assert.ok(!g.flight&&g.pilot)
  assert.notEqual(findAirfield(atlas,location,false,movedPlanes(g,true)).id,place.id)
  g.interact()
  assert.ok(!g.pilot)
  assert.ok(g.space.dynamic.some(s=>s.entity===place.id))
  assert.equal(movedPlanes(g,true).length,0)
})

test('assisted taxi follows the mapped spur, brakes for pause, streams and resumes after save',()=>{
  const g=arrive(),plane=board(g)
  aircraftKey(g,'KeyT')
  advance(g,2)
  assert.ok(plane.taxi&&dist(plane.p,place.p)>3)
  aircraftKey(g,'KeyT')
  advance(g,2)
  assert.equal(plane.v,0)
  assert.ok(plane.taxiPaused)
  const snapshot=g.snapshot()
  assert.equal(snapshot.planes.length,1)
  const fresh=arrive(snapshot),pilot=fresh.pilot
  assert.deepEqual(pilot.p,plane.p)
  assert.ok(pilot.taxiPaused)
  aircraftKey(fresh,'KeyT')
  run(fresh,{},32,()=>!pilot.taxi)
  assert.equal(pilot.v,0)
  assert.ok(dist(pilot.p,plane.p)>40)
  assert.equal(fresh.space.road(fresh.p)?.feature.tags?.aeroway,'runway')
  assert.ok(snapshot.planes[0].taxiPaused&&snapshot.planes[0].taxi.length>1)
})

test('takeoff, midair restore, camera switch, landing and exit retain one moved aircraft',()=>{
  const g=arrive(),plane=board(g)
  aircraftKey(g,'KeyT')
  run(g,{},32,()=>!plane.taxi)
  run(g,{w:true,rise:true},16,()=>plane.agl>14)
  g.interact()
  assert.equal(g.pilot,plane)
  const saved=JSON.parse(JSON.stringify(g.snapshot()))
  const next=arrive(saved),pilot=next.pilot
  assert.equal(pilot.id,place.id)
  assert.ok(pilot.airborne)
  assert.equal(next.y,plane.y)
  assert.equal(next.y,next.pilot.y)
  aircraftKey(next,'KeyV')
  assert.ok(pilot.nose)
  aircraftKey(next,'KeyV')
  run(next,{s:true,sink:true},28,()=>!pilot.airborne&&pilot.v===0)
  assert.equal(next.y,next.space.ground(pilot.p))
  assert.ok(next.messages.some(m=>m.text.startsWith('Touchdown')))
  aircraftKey(next,'KeyE')
  assert.ok(!next.pilot&&dist(next.p,pilot.p)>1.6)
  assert.ok(!next.space.solid(next.p,next.y))
  assert.ok(dist(pilot.p,place.p)>120)
  const parked=next.snapshot()
  const restore=arrive(parked)
  assert.ok(!restore.pilot)
  assert.deepEqual(restore.planes.get(place.id).p,pilot.p)
  assert.equal(restore.snapshot().planes.length,1)
})

test('missing terrain cannot consume waypoints or send a plane down to sea level',()=>{
  const sector=flat(),p=[4,-63.96]
  const v={id:'test',type:'lark',paint:0,p,u:[0,-1],yaw:0,route:{ref:'36',points:[[4,-64.01],[6,-66]],end:[7,-91]}}
  sector.planes=[v]
  sector.heights.fill(211)
  const g=world({mode:'explore'},sector)
  g.p=[6,-63];g.y=211;g.ready=true
  aimAt(g,p,212.4);g.interact()
  const plane=g.pilot
  assert.ok(plane)
  plane.v=5
  plane.taxi=[[4,-64.01],[4,-66]]
  const before=structuredClone(plane.taxi)
  aircraftStep(g,{},.05)
  assert.ok(plane.waiting)
  assert.deepEqual(plane.taxi,before)
  assert.deepEqual(plane.p,p)
  assert.equal(g.y,211)
  const tile=flat(0,-1)
  tile.heights.fill(211);g.integrate(tile)
  aircraftStep(g,{},.05)
  assert.equal(plane.taxi.length,1)
  assert.ok(!plane.waiting&&plane.p[1]<-64)
})

test('all four frames taxi, bank in the air and shed lift below their own stall speeds',()=>{
  for(const type of Object.keys(airframes)){
    const spec=airframes[type],p=[0,0],u=[0,-1]
    const sector=flat()
    sector.planes=[{id:type,type,paint:0,p,u,yaw:0}]
    const g=world({mode:'explore'},sector)
    g.p=add(p,[1,0],spec.body*.5+1.7)
    aimAt(g,p,spec.axis);g.interact()
    assert.equal(g.pilot?.type,type)
    const v=g.pilot
    aircraftStep(g,{w:true,rise:true},.05)
    assert.ok(v.v>0&&!v.airborne)
    v.v=spec.rotate+.5
    aircraftStep(g,{w:true,rise:true},.05)
    assert.ok(v.airborne)
    v.y=v.agl=38
    for(let i=0;i<10;i++)aircraftStep(g,{d:true},.05)
    assert.ok(v.bank>0&&v.yaw>0)
    v.v=spec.rotate*.56
    for(let i=0;i<8;i++)aircraftStep(g,{s:true},.05)
    assert.ok(v.climb<0)
  }
})
