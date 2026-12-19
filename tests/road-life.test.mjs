import test from 'node:test'
import assert from 'node:assert/strict'
import {saveWorld,readWorldSave} from '../Elsewhere/src/saves.js'
import {validateLocalRun} from '../src/run-session.js'
import {World} from '../Elsewhere/src/world.js'
import {streetTiles,streetPatch} from '../Elsewhere/src/traffic-network.js'
import {tile,tileAt,centerBox,dist,dist2,line} from '../src/geo.js'
import {Land} from '../src/tiles.js'
import {STRIDE} from '../src/mesh.js'
import {Game} from '../src/game.js'
import {RoadLife} from '../src/road-life.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {trafficWheels} from '../src/vehicle-finish.js'
import {trafficMix} from '../src/audio-space.js'
import {carPair,exchange} from '../src/car-pair.js'
import {carSpec} from '../src/range.js'
import {flat,advance} from './fixture.mjs'

const seed='Briar-AFCQWT',p=[11945503.376,6504345.685]
const start={seed,town:'Briar',centre:p,p,yaw:0}
// Exercise the atlas traffic solver in isolation. The normal game no
// longer populates this commuter fleet or its pedestrian paths.
function at(q,options={}){
  const g=new Game({...start,p:q,centre:q},{mode:'explore',testKit:false,...options})
  g.traffic=new RoadLife(g,options.saved,{preview:true})
  return g
}
test('the 3D worker sends the same Briar lanes, bays, pedestrian paths and timings as the atlas',()=>{
  const w=new World(seed),land=new Land(w)
  const patches=streetTiles(w,p)
  let signals=0
  for(const {id,patch} of patches){
    if(!patch.lanes.some(r=>r.start||r.end)&&id!==tileAt(p))continue
    const d=land.generate(...id.split(':').map(Number),0)
    assert.ok(d.streets)
    assert.deepEqual(d.streets,patch,id)
    signals+=patch.lanes.filter(r=>r.end||r.start).length
  }
  assert(signals>8)
})

test('Loma Alta traffic keeps moving through real kerbside parking without touching bumpers',()=>{
  const land=new Land(new World(seed)),g=at(p)
  for(let i=-2;i<=2;i++)for(let j=-2;j<=2;j++){
    const d=land.generate(tile(p[0])+i,tile(p[1])+j,0,'explore')
    g.integrate(d)
  }
  g.clock=480
  g.readyAtSpawn()
  const {sim,cars}=g.traffic
  assert(g.space.decks.size-cars.size>250,'dense street parking must be present')
  // Keep the morning peak for three minutes. The original jam spread
  // from the first blocked turn to almost the entire neighbourhood.
  let samples=0,total=0
  for(let tick=1;tick<=180*20;tick++){
    g.time+=.05
    g.traffic.update(g,.05)
    if(tick%20)continue
    if(tick>60*20)assert(cars.size>=40)
    for(const c of sim.travellers){
      if(c.walk)continue
      const v=cars.get(c.id),body=g.space.decks.get(c.id)
      assert.equal(body.v,v)
      assert.equal(c.width,body.d)
      assert.equal(c.length,body.w)
      if(tick>120*20){total+=Math.max(0,v.v)*3.6;samples++}
      for(const deck of g.space.decks.values()){
        const b=deck.v
        if(b===v||Math.abs(b.y-v.y)>2.1||dist2(b.p,v.p)>30)continue
        assert(!carPair(v,deck,carSpec(v)),v.id+' touches '+b.id+' at '+tick/20+' s')
      }
    }
  }
  assert(total/samples>10,'mean speed in the last minute was '+(total/samples).toFixed(1)+' km/h')
  assert(sim.travellers.filter(c=>!c.walk&&c.stopped>60).length<8,'several streets are gridlocked')
  validateSurvivor(structuredClone(g.snapshot()))
})

async function portable(state){
  const progress=structuredClone(state)
  validateSurvivor(progress)
  const file=await saveWorld(new World(progress.seed),{progress})
  const saved=await readWorldSave(file)
  return validateSurvivor(saved.progress,saved.seed)
}

function localGame(options={}){
  const g=at([0,22],options)
  const fs=[]
  for(let i=-2;i<=2;i++){
    const z=i*24
    fs.push(line('r'+i,[[-192,z],[192,z]],{highway:'secondary',maxspeed:'50'}))
    fs.push(line('w'+i,[[-192,z+6],[192,z+6]],{highway:'footway'}))
  }
  for(let i=-1;i<=1;i++){
    const d=flat(i)
    d.streets=streetPatch(fs,centerBox(d.origin,64))
    d.streets.residents=930
    g.integrate(d)
  }
  g.readyAtSpawn(!!options.saved)
  return g
}

test('lane probes skip distant furniture in the same cell without losing a turning corner',t=>{
  const g=at([4,4]),space=g.space
  const walls=Array.from({length:48},(_,i)=>({
    a:[.4+i*.1,.3],b:[.4+i*.1,.6],r:.04,y:0,h:2
  }))
  // The post centre lies beyond the search radius. Its near face
  // touches the rotated front corner, but clears a straight bonnet.
  walls.push({a:[6.635,3.9],b:[6.635,4.1],r:.12,y:0,h:2,door:'gate'})
  const d=flat(0,0,walls)
  d.streets=streetPatch([line('lane',[[-80,4],[80,4]],{highway:'secondary'})],centerBox(d.origin,64))
  g.integrate(d)
  let clear
  g.traffic.sim.step=(dt,ctx)=>{clear=ctx.clearLane}
  g.traffic.update(g,.05)
  const each=space.each.bind(space),turn=[2.34,-.985].map(x=>x/Math.hypot(2.34,.985))
  function probe(prune){
    let visits=0
    space.each=(p,r,fn,bounds)=>each(p,r,s=>{visits++;return fn(s)},prune?bounds:undefined)
    const lanes=[clear(g.p,[1,0],0),clear(g.p,turn,0)]
    space.open.add('gate')
    lanes.push(clear(g.p,turn,0),clear(g.p,[0,0],0))
    space.blocked.add('gate')
    lanes.push(clear(g.p,turn,0))
    space.open.delete('gate');space.blocked.delete('gate')
    return {lanes,visits}
  }
  const full=probe(false),bounded=probe(true)
  assert.deepEqual(full.lanes,[true,false,true,false,false])
  assert.deepEqual(bounded.lanes,full.lanes)
  t.diagnostic(`Lane wall callbacks fell from ${full.visits} to ${bounded.visits}`)
  assert.ok(bounded.visits*10<full.visits)
})

test('atlas preview fleet has physical hulls and restores the same walkers on their paths once',async()=>{
  const g=localGame()
  const fleet=g.traffic.cars
  const people=g.traffic.people
  assert(fleet.size>=8 && people.size>3)
  const car=[...fleet.values()].find(v=>v.v>1)
  const point=car.p.slice()
  assert.equal(g.space.decks.get(car.id).v,car)
  assert(g.space.solid(point,car.y))
  advance(g,1)
  assert(dist(point,car.p)>1)
  assert(g.space.solid(car.p,car.y))
  for(const person of people.values())assert.equal((person.p[1]+48)%24,6)
  const snap=await portable(g.snapshot())
  assert(!snap.vehicles[car.id])
  const resumed=localGame({saved:snap})
  assert.equal(resumed.traffic.cars.size,fleet.size)
  assert.equal(resumed.traffic.people.size,people.size)
  assert.deepEqual(resumed.traffic.cars.get(car.id).p,car.p)
  assert.equal(resumed.space.decks.get(car.id).v,resumed.traffic.cars.get(car.id))
  const broken=structuredClone(snap)
  broken.roadLife.agents[0].id='constructor'
  assert.throws(()=>validateSurvivor(broken),/street traffic/)
  resumed.unload(tileAt(car.p))
  assert(!resumed.space.decks.has(car.id))
})

test('Exploration clears roadside wrecks but keeps the same usable cars and street graph',()=>{
  const land=new Land(new World(seed))
  // The centre block now has only intact cars. The next block east
  // contains both salvage and driveable vehicles.
  const xy=tileAt([p[0]+128,p[1]]).split(':').map(Number)
  const abandoned=land.generate(...xy,0,'survival'),open=land.generate(...xy,0,'explore')
  const kerb=d=>d.wrecks.filter(v=>/\/22\/\d+$/.test(v.id))
  assert(kerb(abandoned).length>0)
  assert.equal(kerb(open).length,0)
  assert.deepEqual(open.vehicles,abandoned.vehicles)
  assert.deepEqual(open.streets,abandoned.streets)
  assert(open.vehicles.some(v=>v.former))
  const coarse=land.generate(...xy,0,'explore','coarse')
  const detail=land.generate(...xy,0,'explore','near')
  assert.deepEqual(coarse.streets,open.streets)
  assert.deepEqual(coarse.vehicles,open.vehicles)
  assert.equal(kerb(coarse).length,0)
  assert.deepEqual(detail.indices,open.near.indices)
  assert.deepEqual(detail.data,open.near.data)
  assert(!open.containers.some(o=>kerb(abandoned).some(w=>w.id===o.id)))
})

test('streaming past the Timber Row pull-in preserves the original detail offsets',()=>{
  const land=new Land(new World('Salt-1XQQGTC'))
  const xy=[17498,3491]
  const block=land.generate(...xy,0,'survival','coarse')
  assert(block.streets.lanes.some(l=>l.fwdBays?.length||l.revBays?.length))
  const near=land.generate(...xy,0,'survival','near')
  assert.deepEqual(block.detailLayout,[near.data.length/STRIDE,near.indices.length])
})

test('a failure becomes a recoverable vehicle even after unloading, saving and travelling',async()=>{
  const g=localGame()
  const c=g.traffic.sim.travellers.find(t=>!t.walk)
  const v=g.traffic.cars.get(c.id)
  assert(g.traffic.sim.strand(c,'breakdown'))
  advance(g,.2)
  assert(!g.traffic.cars.has(v.id))
  assert.equal(g.vehicles[v.id],v)
  assert.equal(v.hp,0)
  assert.equal(v.signal,2)
  assert.equal(v.v,0)
  const state=await portable(g.snapshot())
  assert(!state.roadLife.agents.some(a=>a.id===v.id))
  const h=localGame({saved:state})
  assert.equal(h.vehicles[v.id].incident,'breakdown')
  h.unload(tileAt(v.p))
  assert(h.vehicles[v.id])
  h.relocate(start)
  assert(h.traffic.sim.serial>=Number(v.id.split('/')[1]))
  assert(h.vehicles[v.id])
  assert.equal(h.traffic.cars.size+h.traffic.people.size,0)
})

test('a stored roadside incident exports from Saved games without rewriting the original slot',async()=>{
  const g=localGame()
  const v=[...g.traffic.cars.values()][0]
  g.traffic.recover(g,v,'abandoned')
  const old=structuredClone(g.snapshot())
  old.vehicles[v.id].ride=undefined
  const saved=await portable(validateLocalRun(old))
  assert.equal(saved.vehicles[v.id].incident,'abandoned')
  assert.equal(saved.vehicles[v.id].fuel,0)
  assert.equal(Object.hasOwn(old.vehicles[v.id],'ride'),true)
  assert.equal(Object.hasOwn(saved.vehicles[v.id],'ride'),false)
  old.vehicles[v.id].ride=NaN
  assert.throws(()=>validateLocalRun(old),/saved values/)
})

test('no ambient travellers compete with horde or timed benchmarks',()=>{
  for(const options of [{mode:'horde'},{benchmark:true}]){
    const g=localGame(options)
    assert.equal(g.traffic.net.edges.size+g.traffic.cars.size+g.traffic.people.size,0)
    assert(!g.snapshot().roadLife)
  }
})

test('collision impulses hand control to the vehicle physics exactly once and conserve incoming speed',async()=>{
  const g=localGame()
  const v=[...g.traffic.cars.values()].find(v=>v.v>1),before=v.v
  const other={id:'other',model:0}
  const collision={other:v,forward:-1,side:0,lever:0,arm:0}
  const response=exchange(g,other,carSpec(other),collision,17+v.v,0)
  assert.equal(g.vehicles[v.id],v)
  assert.equal(g.rolling.get(v.id),v)
  assert.equal(v.incident,'collision')
  assert(!g.traffic.cars.has(v.id))
  assert(v.v>before)
  assert.equal(response.closing,17)
  const state=await portable(g.snapshot())
  assert(!state.roadLife.agents.some(a=>a.id===v.id))
  assert(state.vehicles[v.id].rolling)
})

test('ambient traffic tracks the physical hull as a bike tips or a vehicle rolls',()=>{
  const g=localGame(),{sim}=g.traffic
  const p=[2,4],u=[.6,.8],bike={id:'parked-bike',p,u,y:0,generated:true}
  const deck={v:bike,w:2.1,d:1.3,offset:.5}
  g.space.decks.set(bike.id,deck)
  const step=sim.step
  let blocker
  sim.step=(dt,ctx)=>{blocker=ctx.obstacles.find(o=>o.u===u)}
  try{
    g.traffic.update(g,0)
    assert.deepEqual(blocker.p,[1.6,4.3])
    assert.equal(blocker.width,deck.d)
    assert(blocker.curb)
    deck.offset=-.5
    g.traffic.update(g,0)
    assert.deepEqual(blocker.p,[2.4,3.7])
    deck.offset=0
    bike.tumble={width:.82}
    g.traffic.update(g,0)
    assert.deepEqual(blocker.p,[2,4])
    assert.equal(blocker.width,1.64)
    assert.equal(bike.p,p)
    assert.deepEqual(p,[2,4])
  }finally{sim.step=step}
})

test('a car on its last few ticks in view still sees physical vehicles beyond the traffic radius',()=>{
  const g=localGame(),{sim,net}=g.traffic
  for(const c of sim.travellers.slice())sim.remove(c)
  const lane=[...net.edges.values()].find(e=>e.way==='r0'&&e.u[0]>.99&&e.from.p[0]===64)
  // The retirement sweep is periodic. An outbound driver can still be
  // visible at 322 m with a vehicle just over 326 m from the player.
  g.p=[-166,lane.offset]
  sim.untilRefresh=.85
  const ahead=sim.enter(lane,160.42-lane.from.p[0])
  const driver=sim.enter(lane,151.8-lane.from.p[0],{speed:13})
  g.traffic.update(g,0)
  const v=g.traffic.cars.get(driver.id)
  const stopped=g.traffic.cars.get(ahead.id)
  g.traffic.recover(g,stopped,'breakdown')
  const deck=g.space.decks.get(stopped.id)
  assert(dist(stopped.p,g.p)>326 && dist(v.p,g.p)<318)
  for(let i=0;i<15;i++){
    g.time+=.05
    g.traffic.update(g,.05)
    assert(!carPair(v,deck,carSpec(v)),'touched the car before leaving the active area')
  }
  assert.equal(driver.waiting,'queue')
  assert(v.v<2 && v.p[0]<stopped.p[0]-4.5,'slow to a crawl before reaching the stopped car')
})

test('a reversing queue keeps its wheel direction and hazard lights through a file save',async()=>{
  const g=localGame(),{sim,net}=g.traffic
  for(const c of sim.travellers.slice())sim.remove(c)
  sim.untilRefresh=10
  const lane=[...net.edges.values()].find(e=>e.way==='r0'&&e.u[0]>.99&&e.from.p[0]===-64)
  const car=sim.enter(lane,40)
  car.back=2
  const start=car.p[0]
  for(let k=0;k<5;k++){
    g.time+=.05
    g.traffic.update(g,.05)
  }
  const v=g.traffic.cars.get(car.id)
  assert(v.p[0]<start-.4)
  assert.equal(v.gear,-1)
  assert.equal(v.signal,2)
  assert(v.v<0 && v.travel<0)
  assert(Math.abs(v.travel+car.metres)<1e-6,'signed wheel distance leaves the service odometer intact')
  const saved=await portable(g.snapshot())
  const restored=localGame({saved})
  const resumed=restored.traffic.cars.get(car.id)
  assert.equal(resumed.signal,2)
  assert.equal(resumed.gear,-1)
  assert.equal(resumed.travel,v.travel)
  restored.traffic.update(restored,.05)
  assert(resumed.travel<v.travel && resumed.p[0]<v.p[0])
  const invalid=structuredClone(saved)
  invalid.roadLife.agents.find(c=>c.id===car.id).reversed=40
  assert.throws(()=>validateSurvivor(invalid),/street traffic/)
})

test('independent wheel phases and steering angles fit beside the shared lamp bit',()=>{
  const fit={hub:.32}
  for(const wheelAngle of [-.51,-.23,0,.17,.51])for(const travel of [0,3.5,23,352.4,5038]){
    const f=Math.fround(2+trafficWheels({wheelAngle,travel},fit))-2
    assert(f>.05 && f<.5)
    const packed=f*1024
    assert(Math.abs((Math.floor(packed)-256)/256-wheelAngle)<.002)
    assert(Math.abs((packed%1)*Math.PI*2-(travel/fit.hub)%(Math.PI*2))<.002)
  }
})

test('passing engines pan with the camera, fall in pitch after passing and stay within the voice budget',()=>{
  const g=localGame(),fleet=g.traffic.cars
  const v=[...fleet.values()][0]
  fleet.clear()
  Object.assign(v,{p:[8,22],u:[-1,0],v:15,y:0})
  fleet.set(v.id,v)
  const [approaching]=trafficMix(g)
  v.p=[-8,22]
  const [leaving]=trafficMix(g)
  assert(approaching.pan>0 && leaving.pan<0 && approaching.rate>leaving.rate)
  g.room={}
  assert(trafficMix(g)[0].gain<leaving.gain*.5)
  for(let j=0;j<23;j++)fleet.set('test/'+j,{...v,id:'test/'+j})
  assert.equal(trafficMix(g).length,3)
  assert.equal(trafficMix({...g,flight:{}}).length,0)
})
