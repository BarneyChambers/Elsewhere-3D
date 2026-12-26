import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Game} from '../src/game.js'
import {Land} from '../src/tiles.js'
import {Space} from '../src/space.js'
import {Flow} from '../src/horde.js'
import {add,basis,bounds,dist2,inShape,rect,sub,tile} from '../src/geo.js'
import {militaryPlan,stationAt} from '../src/military-plan.js'
import {spawnAttire,restoredAttire} from '../src/wardrobe/encounters.js'
import {heavyInfected} from '../src/infected-identity.js'
import {stockFor} from '../src/local-stock.js'
import {chooseSpawn} from '../src/spawn.js'
import {encounterSlot} from '../src/encounter-visits.js'
import {positionVisit,visitRun} from '../src/benchmark-camera.js'
import {relayShipment} from '../src/mission-rules.js'
import {siteRelay} from '../src/relay.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {collectNearby,vicinity,wearSet,withinReach} from '../src/vicinity.js'
import {outfitPlan} from '../src/wardrobe/dressing.js'

test('construction respects real routes and water, including a river curved around command',()=>{
  const feature=(kind,tags,p)=>({id:kind,kind,tags,p,box:bounds(p)})
  const origin=[0,0],axis=[1,0],square=rect(origin,axis,1400,1400)
  const f=feature('area',{landuse:'military'},square)
  const check=g=>stationAt({origin,fs:[f,g]},f)
  const river=p=>feature('line',{waterway:'river'},p)
  assert.equal(check(river([[-72,-71],[79,-71],[79,72]])).kind,'command')
  assert(!check(river([[-83,-83],[83,83]])))
  assert(!check(feature('area',{natural:'water'},rect(origin,axis,140,160))))
  assert(!check(feature('area',{building:'yes'},rect([14,10],axis,12,12))))
  assert(!check(feature('line',{highway:'primary'},[[-87,41],[97,41]])))
  assert.equal(check(feature('line',{highway:'primary',tunnel:'yes'},[[-80,0],[80,0]])).kind,'command')
  assert.equal(militaryPlan({...f,holes:[rect(origin,axis,180,180)]}).camps.length,0)
})

// Verify the real player search ray at both eye heights. Each post must
// have a way to the road on the same navigation grid as its pursuers.
function inspect(d,zone,seed,ids){
  const space=new Space()
  space.add(d)
  const g={space,mode:'survival',p:d.origin,time:0,clock:480,seedInt:seed}
  const flow=new Flow()
  flow.update(g,true,d.origin)
  const guards=d.cluster.spots
  for(const s of guards){
    assert(inShape(s.p,zone))
    assert(!space.solid(s.p,space.height(s.p),.34)&&!space.water(s.p))
    assert(flow.cost[flow.index(s.p)]<65535,s.id)
    const code=spawnAttire(g,d,s.id,s.p,'CIV-04',zone.id,s.p,s)
    assert.equal(code&1023,s.preset)
    assert(code&&s.preset>=41&&s.preset<=60)
  }
  assert(guards.some(s=>heavyInfected(s.preset)))
  const cases=d.containers.filter(f=>f.military),types=new Set(cases.map(f=>f.military))
  for(const slot of ['arms','gear','rations','aid'])assert(types.has(slot),d.garrison.kind+'/'+slot)
  for(const f of cases){
    assert(inShape(f.p,zone)&&!ids.has(f.id)&&!relayShipment(f))
    ids.add(f.id)
    const stock=stockFor(f,seed)
    assert(Object.keys(stock).length>0)
    if(f.military==='arms'){
      const lot=d.garrison.lots.find(l=>dist2(l.p,f.p)<20**2)
      assert(lot,f.id)
      const hangar=lot.type==='hangar',helipad=lot.type==='landing'
      assert.equal(stock.fw172,hangar?3:undefined,f.id)
      assert.equal(stock.fw174,helipad||hangar&&d.garrison.kind==='airlift'?3:undefined,f.id)
    }
    let reachable=false
    for(let i=0;i<16;i++){
      const a=i*Math.PI/8
      g.p=add(f.p,[Math.cos(a),Math.sin(a)],1.63)
      g.y=space.height(g.p)
      if(space.solid(g.p,g.y,.34)||space.water(g.p))continue
      if(withinReach(g,f)&&withinReach({...g,crouch:true},f)){reachable=true;break}
    }
    assert(reachable,f.id)
  }
  for(const {type,p,u} of d.garrison.lots){
    const q=basis(p,u),y=space.height(p)
    if(type==='bunker'){
      for(const s of [-1,1])assert(space.insideObstacle(q(s*11.3,6.67),y,1.78))
      assert(!space.solid(q(0,6.6),y,.36)&&!space.solid(q(-10.31,-5.77),y,.36))
    }
    if(type==='freight'){
      for(let z=-6.91;z<=-.5;z+=.2)assert(!space.solid(q(-9,z),y,.36))
    }
  }
  return guards
}

test('Glenfield puts one guarded command reserve behind nine connected, stocked compounds',()=>{
  const run=visitRun('military'),w=new World(run.seed),land=new Land(w)
  const {zone}=w.startingFacilities().find(f=>f.kind==='military')
  const {centre,camps,lanes}=militaryPlan(zone)
  assert.equal(camps.length,9)
  assert.equal(lanes.length,4)
  const ids=new Set(),sectors=[],slots=[]
  for(const camp of camps){
    const d=land.generate(...camp.p.map(tile),0,'survival')
    assert.equal(d.garrison.id,zone.id)
    assert.equal(d.garrison.kind,camp.kind)
    assert.deepEqual(d.garrison.lots,camp.lots)
    slots.push(...inspect(d,zone,w.s,ids))
    if(dist2(centre,camp.p)<200**2)sectors.push(d)
  }
  assert.equal(ids.size,52)
  assert(ids.has(zone.id+'/military/hq'))
  assert.equal(slots.length,57)
  assert.equal(slots.filter(s=>heavyInfected(s.preset)).length,16)

  const nonce=67
  const g=new Game({seed:w.seed,...chooseSpawn(w,nonce,run.point)},{...run,nonce,testKit:false})
  g.firstVisit=run.visit;g.slot=encounterSlot(run)
  for(const d of sectors)g.integrate(d)
  g.readyAtSpawn(false,true,true)
  positionVisit(g,run.visit)
  const d=g.space.get(centre),f=d.containers.find(f=>f.military==='command')
  assert.equal(g.street,d.garrison.name)
  assert.deepEqual(g.objective().p,f.p)
  assert(!g.cache[f.id]&&!g.bag.vaultRation)
  for(const id of [48,49,60])assert(g.enemies.some(z=>(z.attire&1023)===id))
  const z=g.enemies.find(z=>(z.attire&1023)===60)
  const outside={features:[],spawns:[]},home=[1,2]
  assert.equal(restoredAttire(g,outside,{...z,home},home),z.attire)
  assert.notEqual(restoredAttire(g,outside,{...z,home,id:'other'},home),z.attire)

  for(const n of [0,31,67,4294967295]){
    g.nonce=n
    assert(siteRelay(g))
    assert(!ids.has(g.mission.cache))
    const t=g.space.get(g.mission.tower)
    if(t.garrison){
      const delta=sub(g.mission.tower,t.origin).map(Math.abs)
      assert(Math.max(...delta)>55&&Math.min(...delta)>6)
    }
  }
  g.nonce=nonce
  const bunker=d.garrison.lots.find(l=>l.type==='bunker')
  g.p=basis(bunker.p,bunker.u)(0,-5.51)
  g.y=g.space.height(g.p)
  assert.match(g.objective().title,/black case/)
  const row=vicinity(g).find(s=>s.f.id===f.id),plan=outfitPlan(g,row.f,row.bag)
  assert(wearSet(g,f.id,plan.key))
  assert(collectNearby(g,f.id)>0)
  assert(g.bag.found_heavyPlate&&g.bag.found_heavyHelmet&&g.bag.vaultRation===2)
  assert.deepEqual(g.peekLoot(f),{})
  assert.notDeepEqual(g.objective().p,f.p)
  const save=g.snapshot()
  validateSurvivor(save)
  assert.equal(save.militaryStart,true)
  assert.deepEqual(save.cache[f.id],{})
})
