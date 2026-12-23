import assert from 'node:assert/strict'
import test from 'node:test'
import {coastalPlaces} from '../Elsewhere/src/coast.js'
import {planIndoor} from '../Elsewhere/src/indoor.js'
import {World} from '../Elsewhere/src/world.js'
import {Game} from '../src/game.js'
import {along,basis,dist,sub,tile} from '../src/geo.js'
import {chooseSpawn} from '../src/spawn.js'
import {Land} from '../src/tiles.js'
import {changeLevel} from '../src/transit.js'
import {applyRoute,currentJourney,plannedLift,publicLevel} from '../src/itinerary.js'
import {FieldMap} from '../src/map.js'

// Walk the horizontal sections through collision and ground support. For
// every change of floor use the actual fixture registered by its sector.
function follow(world,plan){
  assert.ok(plan)
  const land=new Land(world),origin=plan.legs[0].p[0]
  const start={...chooseSpawn(world,4,origin),seed:world.seed}
  const g=new Game(start,{mode:'explore',nonce:4})
  const load=p=>{
    if(!g.space.get(p))g.integrate(land.generate(...p.map(tile),0,'explore'))
  }
  load(start.p)
  g.readyAtSpawn(false,true)
  load(origin)
  g.p=origin.slice()
  g.y=g.space.ground(g.p)
  applyRoute(g,plan)
  const map=new FieldMap({game:g})
  assert.equal(map.mode,'wheelchair')
  assert.deepEqual(map.floorSelection(),{startLevel:0,endLevel:1})
  assert.match(map.routeControl(),/value="1" selected>To \+1/)
  assert.match(map.routeStatus(),/Lift A/)
  let checks=0
  function walk(leg){
    const floor=leg.level<0?'arcade':leg.level>0?(plan.legs[1].to.label==='Deck'?'observation':'platform'):null
    for(let i=1;i<leg.p.length;i++){
      const a=leg.p[i-1],b=leg.p[i],span=dist(a,b),n=Math.ceil(span/.15)
      for(let j=1;j<=n;j++){
        const p=along([a,b],span*j/n)
        load(p)
        const next=g.space.move(g.p,sub(p,g.p),g.y,.45,1.84)
        assert.ok(dist(next,p)<.01,leg.ways+' at '+p)
        g.p=next
        const y=g.space.ground(next,g.y)
        assert.ok(Math.abs(y-g.y)<.03,'unscheduled change of level')
        assert.ok(!g.space.solid(next,y,.449,1.84))
        if(floor)assert.equal(g.space.publicFloor(next,y)?.kind,floor)
        g.y=y
        checks++
      }
    }
  }
  for(const [i,leg] of plan.legs.entries()){
    assert.ok(dist(g.p,leg.p[0])<.01)
    if(leg.role==='lift'){
      load(leg.to.p)
      const fixture=g.space.nearby(g.p,'fixtures',3.5)
        .find(f=>f.id===leg.fixture&&f.level===leg.from.level)
      assert.ok(fixture,leg.fixture+' on '+leg.from.level)
      g.updateGuidance()
      assert.ok(g.directions.text.includes('Lift '+leg.code))
      assert.ok(plannedLift(g,fixture,leg.to.level))
      assert.ok(!plannedLift(g,fixture,leg.from.level))
      assert.ok(!changeLevel(g,fixture,leg.from.level))
      assert.equal(currentJourney(g).cursor,i-1)
      assert.equal(g.snapshot().route,undefined)
      assert.ok(changeLevel(g,fixture,leg.to.level))
      assert.equal(currentJourney(g).cursor,i+1)
      assert.equal(publicLevel(g),leg.to.level)
      assert.equal(g.route,plan.legs[i+1].p)
      assert.ok(dist(g.p,leg.to.p)<.01)
      assert.ok(Math.abs(g.y-leg.to.y)<.01)
    }else walk(leg)
  }
  assert.ok(dist(g.p,plan.p.at(-1))<.01)
  assert.ok(checks>=130)
  g.updateGuidance()
  assert.equal(g.marker,null)
  assert.equal(g.route,null)
}

test('the step-free route crosses beneath the S1 avenue and takes a second lift to the platform',()=>{
  const world=new World('Halcyon'),all=world.cityLevels()
  const station=all.find(f=>f.transit.kind==='arcade').transit.station
  const lift=all.find(f=>f.id===station+'/lift/D')
  const platform=all.find(f=>f.id===station+'/platform')
  const plan=planIndoor(world,lift.transit.levels[0].p,platform.p[0],{mode:'wheelchair',endLevel:1,maxSnap:.01})
  assert.deepEqual(plan.legs.filter(l=>l.role==='lift').map(l=>l.code),['D','A'])
  follow(world,plan)
})

test('the public tower gallery clears the mast, lift enclosure and parapets at full deck height',()=>{
  const world=new World('Survey-ad0c9d70')
  const bay=coastalPlaces(world).find(t=>t.id==='bay')
  const site=world.landmarkSites(bay).find(f=>f.type==='observation_tower')
  const q=basis(site.p,site.feature.design.axis)
  const plan=planIndoor(world,q(6,0),q(-10,-9),{mode:'wheelchair',endLevel:1,maxSnap:.01})
  assert.equal(plan.legs[1].metres,365)
  follow(world,plan)
})

test('field map accepts a vertical-only lift and reload keeps the deck above the lobby',async t=>{
  const {planRoute}=await import('../Elsewhere/src/routing.js')
  const {atDestination,restoreDirections}=await import('../src/itinerary.js')
  const {validateSurvivor}=await import('../src/survivor-save.js')
  const old=Object.getOwnPropertyDescriptor(globalThis,'document')
  t.after(()=>{if(old)Object.defineProperty(globalThis,'document',old);else delete globalThis.document})
  globalThis.document={getElementById:()=>null}
  const world=new World('Survey-ad0c9d70')
  const bay=coastalPlaces(world).find(t=>t.id==='bay')
  const site=world.landmarkSites(bay).find(f=>f.type==='observation_tower')
  const q=basis(site.p,site.feature.design.axis)
  const lift=planIndoor(world,q(6,0),q(-10,-9),{mode:'wheelchair',endLevel:1}).legs[1]
  const start={seed:world.seed,p:lift.from.p,town:'Tower',centre:lift.from.p,yaw:0}
  const game=new Game(start,{mode:'explore'})
  game.marker=lift.to.p.slice()
  const app={game,panelId:'map',world:{ask:async(op,r)=>{
    assert.equal(op,'route')
    return planRoute(world,r.a,r.b,r,'field')
  }}}
  const map=app.map=new FieldMap(app)
  map.mode='wheelchair';map.floorTarget=1
  await map.navigate()
  assert.equal(currentJourney(game).p.length,1)
  assert.equal(currentJourney(game).legs[1].metres,365)
  const saved=validateSurvivor(JSON.parse(JSON.stringify(game.snapshot())))
  assert.equal(saved.navigation.floors.endLevel,1)
  assert.equal(saved.navigation.mode,'wheelchair')
  assert.throws(()=>validateSurvivor({...saved,navigation:{...saved.navigation,cursor:99}}))
  const resumed=new Game(start,{saved})
  assert.equal(atDestination(resumed),false)
  assert.equal(await restoreDirections(resumed,{ask:()=>null}),false)
  assert.equal(atDestination(resumed),false)
  const retry={game:resumed,panelId:'map',world:{ask:()=>null}}
  retry.map=new FieldMap(retry)
  assert.equal(retry.map.floorTarget,1)
  await retry.map.navigate()
  assert.equal(atDestination(resumed),false)
  assert.equal(validateSurvivor(resumed.snapshot()).navigation.floors.endLevel,1)
  assert.equal(await restoreDirections(resumed,app.world),true)
  resumed.updateGuidance()
  assert.match(resumed.directions.text,/Lift/)
  assert.equal(currentJourney(resumed).endLevel,1)
})
