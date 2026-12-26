import test from 'node:test'
import assert from 'node:assert/strict'
import {mkdtemp,rm} from 'node:fs/promises'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {Game} from '../src/game.js'
import {infected} from '../src/horde.js'
import {SharedState,applyState,restoreState,validateGroup} from '../src/shared-state.js'
import {checkpoint} from '../src/coop-save.js'
import {openWorldStore} from '../tools/world-store.mjs'
import {dedicatedWelcome} from '../tools/rooms.mjs'
import {flat,advance,input,aimAt} from './fixture.mjs'
import {choiceKey} from '../src/interaction-choice.js'
import {useDoor} from '../src/interaction.js'
import {workshopTrailer} from '../src/tow.js'
import {add,dist2,normal} from '../src/geo.js'
import {orderCode,buildOrder} from '../src/coach/catalogue.js'
import {coachPlan} from '../src/coach/plan.js'
import {spawnCar} from '../src/exploration-cars.js'
import {militaryVehicle} from '../src/military-vehicles.js'
import {breakWindow} from '../src/windows.js'
import {patchWindow} from '../src/window-repair.js'
import {advanceShelter,shelterAction} from '../src/shelter-care.js'
import {action} from '../src/server-actions.js'
import {pose,PeerMotion} from '../src/peer-motion.js'
import {packPeer,unpackPeer} from '../src/peer-wire.js'
import {makeFrame,applyFrame} from '../src/server-frame.js'
import {tickPassengerBoard} from '../src/boarding.js'
import {boardingPartner} from '../src/passenger.js'
import {transcribe} from '../src/finds.js'
import {paperStories} from '../src/papers.js'
import {findsPanel} from '../src/journal-panel.js'

const config={seed:'Unit',mode:'explore',nonce:17}
const profiles={host:{name:'Lion',outfit:'hiker'},guest:{name:'Tiger',outfit:'fisherman'},guest2:{name:'Lynx',outfit:'hiker'}}
const wire=value=>JSON.parse(JSON.stringify(value))
function player(state,role,saved,cars=false,game=config){
  const start={seed:game.seed,town:'Field',p:saved?.p||[0,0],centre:[0,0],yaw:0}
  const g=new Game(start,{...game,saved,outfit:profiles[role].outfit})
  state?.bind(role,g)
  const tile=flat()
  if(cars)tile.vehicles.push({id:'coupe',p:[0,-2.7],y:0,yaw:0,model:1})
  g.integrate(tile)
  g.readyAtSpawn(!!saved)
  return g
}
function pair(cars=false){
  const state=new SharedState(config)
  const a=player(state,'host',null,cars),b=player(state,'guest',null,cars)
  return {state,a,b}
}

test('upgrading personal alarms captures each once and excludes stale copies on later restores',()=>{
  const {state,a}=pair()
  a.time=40
  const {personal,shared}=wire(state.checkpoint('host'))
  delete shared.roomLures
  personal.lures=[{p:[8,1],y:0,until:43},{p:[4,1],y:0,until:46}]
  const first=new SharedState(config,shared)
  const g=player(first,'host',restoreState(config,personal,shared))
  assert.deepEqual(g.lure,personal.lures[1])
  const early=wire(first.checkpoint('host'))
  assert(!Object.hasOwn(early.personal,'lures'))
  assert.deepEqual(early.shared.roomLures,[['host',8,1,0,false,3],['host',4,1,0,false,6]])
  first.unbind('host')
  const rejoined=player(first,'host',restoreState(config,personal,shared))
  assert.deepEqual(first.checkpoint('host').shared.roomLures,early.shared.roomLures)
  rejoined.time+=7
  const late=wire(first.checkpoint('host'))
  assert.deepEqual(late.shared.roomLures,[])
  assert(!restoreState(config,personal,late.shared).lures)
  const welcome=dedicatedWelcome(personal,early.shared)
  assert(!Object.hasOwn(welcome.shared,'roomLures'))
  assert(!Object.hasOwn(welcome.personal,'lures'))
  assert(!restoreState(config,welcome.personal,welcome.shared).lures)
  assert.deepEqual(dedicatedWelcome(personal,shared),{personal,shared})
  assert.deepEqual(personal.lures.map(e=>e.until),[43,46])
  // A complete restore without an initial state still carries the room list.
  const loaded=new SharedState(config)
  const owner=player(loaded,'host',restoreState(config,personal,early.shared))
  assert.deepEqual(owner.lure,personal.lures[1])
  assert.deepEqual(loaded.checkpoint('host').shared.roomLures,early.shared.roomLures)
})

test('room alarms bound each player separately and reject invalid saved rows before any seat binds',()=>{
  const {state,a,b}=pair()
  for(let x=0;x<=8;x++)a.horde.lure([x,0],0)
  b.horde.lure([20,5],0)
  const {personal,shared}=wire(state.checkpointGroup())
  assert.equal(shared.roomLures.length,9)
  assert.deepEqual(shared.roomLures.map(row=>row[1]),[1,2,3,4,5,6,7,8,20])
  for(const p of [personal.host,personal.guest,null]){
    const welcome=dedicatedWelcome(p,shared)
    assert(!Object.hasOwn(welcome.shared,'roomLures'))
    assert.equal(welcome.personal,p)
  }
  const row=shared.roomLures[0]
  const invalid=[null,{},[null],[row.slice(0,-1)],[[...row,0]],Array(9).fill(row)]
  invalid.push([row,[...row.slice(0,-1),3]])
  for(const [i,v] of [[0,'guest200'],[1,2**40],[2,'0'],[3,-12001],[4,1],[5,0],[5,8.01],[5,NaN]]){
    const copy=row.slice()
    copy[i]=v;invalid.push([copy])
  }
  for(const roomLures of invalid)assert.throws(()=>validateGroup(config,{}, {...shared,roomLures}))
  assert.throws(()=>restoreState(config,{...personal.host,roomLures:[]},shared))
  validateGroup(config,personal,shared)
})

test('a full pack rejects recovery before another seat successfully claims the same barricade',()=>{
  const {state,a,b}=pair()
  assert(a.give('wall'))
  for(let i=0;i<100;i++)if(!b.give('wall'))break
  const full=b.bag.wall,prior=b.gesture
  assert(full>0&&!b.give('wall'))
  assert(action(a,{cmd:'use',k:'wall',camYaw:0,pitch:.15}))
  state.sync()
  const wall=a.structures[0]
  assert.equal(b.structures[0],wall)
  const choice='pick/'+choiceKey({action:'build',item:wall,label:'Recover barricade'})
  const cmd={cmd:'key',k:'KeyE',choice,camYaw:0,pitch:.15}
  assert.equal(action(b,cmd),false)
  state.sync()
  assert.equal(b.gesture,prior)
  assert.equal(b.bag.wall,full)
  assert.equal(a.structures[0],wall)
  assert.equal(action(a,cmd),true)
  state.sync()
  assert.equal(a.bag.wall,1)
  assert.equal(b.structures.length,0)
  assert.equal(action(b,cmd),false)
  assert.equal(b.bag.wall,full)
})

test('a boot lookup checks seat occupancy only for reachable vehicles',()=>{
  const {state,a,b}=pair(true)
  for(let i=0;i<160;i++)a.vehicles['far/'+i]={...a.vehicles.coupe,id:'far/'+i,p:[i+12,0]}
  const checks=[],occupant=state.driverOf.bind(state)
  state.driverOf=id=>{checks.push(id);return occupant(id)}
  assert.equal(a.bootSource().id,'boot/coupe')
  b.driving='coupe'
  assert(!a.bootSource())
  assert.deepEqual(new Set(checks),new Set(['coupe']))
  assert(checks.length<=3)
})

test('sight selections stay with each survivor through both multiplayer checkpoint formats',()=>{
  const {state,a,b}=pair()
  a.gunOptics.fw045='scope'
  b.gunOptics.fw045='iron'
  for(const [role,g] of [['host',a],['guest',b]]){
    const relay=wire(checkpoint(g,true))
    assert.deepEqual(relay.personal.gunOptics,g.gunOptics)
    assert(!relay.shared.gunOptics)
    const {personal,shared}=wire(state.checkpoint(role))
    assert(!shared.gunOptics)
    const saved=restoreState(config,personal,shared)
    const restored=player(new SharedState(config,shared),role,saved)
    assert.deepEqual(restored.gunOptics,g.gunOptics)
  }
})

test('a second seat can pack and set down a spent ring without restoring fuel for the first seat',()=>{
  const {state,a,b}=pair()
  const original={...b.bag}
  assert(a.give('fire'))
  assert(b.give('wood'))
  assert(a.use('fire'))
  state.sync()
  const spent=b.structures[0]
  assert.equal(b.useBuild(spent,true),false)
  spent.until=Math.min(a.clock,b.clock)
  assert(b.useBuild(spent,true))
  assert.equal(a.useBuild(spent,true),false)
  assert.deepEqual(b.bag,{...original,coldFire:1,wood:(original.wood||0)+1})
  state.sync()
  const {personal,shared}=wire(state.checkpoint('guest'))
  const guest=player(new SharedState(config,shared),'guest',restoreState(config,personal,shared))
  assert.deepEqual(guest.bag,b.bag)
  assert(b.use('coldFire'))
  state.sync()
  assert.equal(a.atFire,false)
  assert.equal(b.atFire,false)
  b.useBuild(b.structures[0])
  state.sync()
  assert.equal(a.atFire,true)
  assert.equal(b.atFire,true)
  assert.deepEqual(b.bag,original)
})

test('camp structures, stash stock, dropped supplies and collision changes are shared immediately',()=>{
  const {state,a,b}=pair()
  assert.equal(b.drops.filter(d=>d.id==='drop/camp-kit').length,1)
  a.bag.wall=1
  assert.ok(a.use('wall'))
  state.sync()
  const wall=b.structures[0]
  assert.equal(wall.type,'wall')
  assert.ok(b.space.solid(wall.p,wall.y,.44,1.6))
  assert.ok(b.removeBuild(wall))
  assert.equal(a.removeBuild(wall),false)
  assert.equal(b.bag.wall,1)
  state.sync()
  assert.equal(a.structures.length,0)
  assert.ok(!a.space.solid(wall.p,wall.y,.44,1.6))
  b.bag.stash=1
  assert.ok(b.use('stash'))
  const stash=a.structures[0]
  assert.notEqual(stash.id,wall.id)
  assert.equal(a.transfer(stash,'water',1,true),1)
  assert.equal(b.cache[stash.id].water,1)
  assert.equal(b.removeBuild(stash),false)
  assert.equal(b.transfer(stash,'water'),1)
  assert.equal(a.transfer(stash,'water'),0)
  assert.ok(b.drop('water'))
  const drop=a.drops.at(-1)
  assert.equal(a.transfer(drop,'water'),1)
  a.cleanDrop(drop)
  assert.ok(!b.drops.includes(drop))
  assert.equal(b.transfer(drop,'water'),0)
  assert.equal(a.serial,b.serial)
  const door={id:'house/door',p:[3,0]}
  assert.ok(useDoor(a,door))
  assert.ok(b.space.open.has(door.id))
  assert.ok(useDoor(b,door))
  assert.ok(!a.space.open.has(door.id))
})

test('a second driver cannot steal the same car and logout parks it without changing an active simulation',()=>{
  const {state,a,b}=pair(true)
  const car=a.vehicles.coupe
  assert.equal(car,b.vehicles.coupe)
  assert.ok(a.canReachCar(car)&&b.canReachCar(car))
  a.drive(car)
  assert.equal(a.driving,'coupe')
  assert.equal(b.driverOf('coupe'),'host')
  b.drive(car)
  assert.equal(b.driving,null)
  assert.equal(b.canReachCar(car),false)
  const initial=car.p.slice()
  advance(a,.25,{w:true})
  state.sync()
  assert.ok(dist2(b.vehicles.coupe.p,initial)>.001)
  const {shared,personal}=wire(state.checkpoint('host'))
  assert.ok(car.v>0)
  assert.equal(shared.vehicles.coupe.v,0)
  assert.equal(shared.vehicles.coupe.fuel,car.fuel)
  assert.ok(!Object.hasOwn(personal,'vehicles'))
  assert.ok(!Object.hasOwn(personal,'driving'))
  assert.deepEqual(shared.vehicles.coupe.p,car.p)
  state.unbind('host')
  assert.equal(b.driverOf('coupe'),null)
  assert.equal(car.v,0)
  assert.ok(b.canReachCar(car))
  b.drive(car)
  assert.equal(b.driving,'coupe')
  const restored=restoreState(config,personal,shared)
  assert.equal(restored.driving,null)
  assert.ok(dist2(restored.p,car.p)>1)
})

test('the passenger seat has one winner across three players and can be reclaimed after logout',()=>{
  const {state,a,b}=pair(true)
  const c=player(state,'guest2',null,true)
  a.drive(a.vehicles.coupe)
  assert(!action(b,{cmd:'rideAlong',source:'departed'}))
  assert(!b.passenger)
  assert(action(b,{cmd:'rideAlong',source:'coupe'}))
  assert(!c.rideAlong())
  assert.equal(c.passenger,null)
  state.unbind('guest')
  assert(c.rideAlong())
  assert.equal(a.passengerOf('coupe'),'guest2')
  state.unbind('host')
  assert.equal(c.passenger,null)
})

test('a carrier driven beyond the stream leaves no parked duplicate in its original hangar',()=>{
  const {state,a,b}=pair(),client=player(null,'guest'),tx={},rx={}
  const d=flat(1,0),home=[128,0]
  const {id}=militaryVehicle(d,home,0,[0,-1],'carrier')
  a.integrate(structuredClone(d))
  const v=a.vehicles[id]
  a.integrate(flat(4,0))
  a.p=[130.3,0];a.y=0
  a.drive(v)
  advance(a,2)
  assert.equal(a.driving,id)
  a.p=v.p=[512,0]
  // The observer arrives under the original bay in the command basement.
  for(const g of [b,client]){
    g.p=home.slice();g.y=-40
    g.integrate(structuredClone(d))
  }
  state.sync()
  assert(client.space.decks.has(id))
  assert(applyFrame(client,wire(makeFrame(b,tx)),rx))
  for(const g of [b,client]){
    assert(!g.space.decks.has(id))
    assert.deepEqual(g.vehicles[id].p,v.p)
    assert.equal(g.driverOf(id),'host')
    g.integrate(flat(4,0));g.p=[515,0];g.y=0
  }
  state.sync()
  assert(applyFrame(client,wire(makeFrame(b,tx)),rx))
  const deck=client.space.decks.get(id)
  assert.equal(deck.w,b.space.decks.get(id).w)
  assert.equal(deck.d,b.space.decks.get(id).d)
  assert.equal(client.vehicles[id].military,'carrier')
  state.unbind('host');state.sync()
  assert(applyFrame(client,wire(makeFrame(b,tx)),rx))
  assert(!client.driverOf(id))
  const {personal,shared}=wire(state.checkpointGroup())
  validateGroup(config,personal,shared)
  assert.equal(shared.vehicles[id].owner,d.key)
  assert.deepEqual(shared.vehicles[id].p,v.p)
})

test('Kestrel takeoff frees the pad for everyone and stale seat choices cannot steal the aircraft',()=>{
  const {state,a,b}=pair(),client=player(null,'guest'),tx={},rx={}
  const id='kestrel/1:0/01',pad=[128,0]
  for(const g of [a,b,client]){
    const d=flat(1,0)
    d.planes=[{id,type:'kestrel',paint:0,p:pad.slice(),u:[0,-1],yaw:0}]
    g.integrate(d)
    g.p=[131,0];g.y=0
    aimAt(g,pad,1.62)
    assert.equal(g.prompt?.action,'pilot')
    assert(g.space.solid(pad,0,.32,1.7))
  }
  const expected='pick/'+choiceKey(b.prompt)
  a.interact()
  state.sync()
  assert.equal(a.pilot.id,id)
  assert.equal(b.interact(false,expected),false)
  assert(!b.pilot)
  const frame=wire(makeFrame(b,tx))
  assert.deepEqual(frame.transport.pilots,{[id]:'host'})
  for(const pilots of [{unknown:'host'},{[id]:'not a seat'}]){
    const bad=wire(frame)
    bad.transport.pilots=pilots
    assert.throws(()=>applyFrame(client,bad,rx))
  }
  assert(applyFrame(client,frame,rx))
  aimAt(client,pad,1.62)
  assert(!client.interactionChoices.some(f=>f.action==='pilot'))
  advance(a,2,{rise:true})
  state.sync()
  assert(a.y>3&&a.pilot.airborne)
  assert(applyFrame(client,wire(makeFrame(b,tx)),rx))
  for(const g of [b,client]){
    assert.equal(g.driverOf(id),'host')
    assert(!g.space.solid(pad,0,.32,1.7))
    assert(g.space.solid(a.p,a.y,.32,1.7))
  }
  const {personal,shared}=wire(state.checkpointGroup())
  validateGroup(config,personal,shared)
  assert(!shared.planes[0].airborne&&a.pilot.airborne)
  assert.deepEqual(shared.planes[0].p,pad)
  assert.equal(shared.planes[0].y,0)
  state.unbind('host');state.sync()
  assert(applyFrame(client,wire(makeFrame(b,tx)),rx))
  for(const g of [b,client]){
    assert(!g.driverOf(id))
    assert(g.space.solid(pad,0,.32,1.7))
    aimAt(g,pad,1.62)
    assert.equal(g.prompt?.action,'pilot')
  }
})

test('a passenger and companion cannot both occupy the same car seat',()=>{
  const {a,b}=pair(true)
  a.drive(a.vehicles.coupe)
  a.partner={ride:'coupe'}
  assert(pose(a,false,true).car.trim.occupied)
  assert(!b.rideAlong())
  a.partner=null
  assert(b.rideAlong())
  assert.equal(boardingPartner(a,{},1/60),false)
})

test('a passenger walks round the car, opens the other door and returns to the aisle independently of physics',()=>{
  const {state,a,b}=pair(true),v=a.vehicles.coupe
  a.p=b.p=[1.76,-2.7]
  a.drive(v)
  assert(a.board.side>0)
  assert(b.rideAlong())
  const start=b.rideBoard
  assert(start?.path?.length>=2&&start.side<0)
  assert.deepEqual(b.p,v.p)
  const client=player(null,'guest',null,true),tx={},rx={}
  applyFrame(client,wire(makeFrame(b,tx)),rx)
  assert.deepEqual(client.rideBoard,wire(start))
  assert.equal(client.passenger,v.id)
  assert.equal(client.board,null)
  assert.equal(b.snapshot().rideBoard,undefined)
  for(let i=0;i<14;i++){
    tickPassengerBoard(b,input,start.travel/14)
    assert(!b.space.solid(b.rideBoard.walk,0,.28,1.65))
    assert.deepEqual(b.p,v.p)
  }
  tickPassengerBoard(b,input,.34)
  const motion=new PeerMotion(),cache={}
  let last
  for(const ms of [0,100]){
    if(ms)tickPassengerBoard(b,input,.1)
    const data={...pose(b,false,true),passenger:b.passenger,role:'guest',epoch:1,name:'Guest',outfit:'hiker'}
    const row=wire(packPeer(data,cache,!ms))
    assert.equal(row[23].id,v.id)
    assert.equal(row[23].camYaw,undefined)
    last=unpackPeer(row,ms,ms,last)
    motion.add(last,ms)
  }
  const midway=motion.sample(motion.delay+50)
  assert.equal(midway.passenger,v.id)
  assert(midway.rideBoard.angle<-.7)
  assert(Math.abs(midway.rideBoard.elapsed-start.travel-.39)<1e-9)
  advance(b,1.5)
  assert.equal(b.rideBoard,null)
  assert.deepEqual(b.p,v.p)
  applyFrame(client,wire(makeFrame(b,tx)),rx)
  assert.equal(client.rideBoard,null)
  assert(b.rideAlong())
  assert(b.rideBoard?.exit)
  assert.equal(b.passenger,null)
  assert.equal(a.driving,v.id)
  const spot=b.p.slice()
  advance(b,.26)
  state.sync()
  assert.deepEqual(b.p,spot)
  assert(pose(b,false,true).rideBoard.exit)
  advance(b,.16,{s:true})
  assert.equal(b.rideBoard,null)
})

test('a moving chassis cancels the boarding pose, and a one-seat machine offers no passenger place',()=>{
  const {a,b}=pair(true)
  a.drive(a.vehicles.coupe)
  b.p=[-1.72,-2.7]
  assert(b.rideAlong())
  assert(b.rideBoard)
  a.vehicles.coupe.lateral=1
  advance(b,.1)
  assert(!b.rideBoard)
  assert.equal(b.passenger,'coupe')
  const racers=pair()
  const order=buildOrder('one seat','formula')
  const {v}=spawnCar(racers.a,order.variant,order.scheme,orderCode(order))
  racers.state.sync()
  racers.a.p=add(v.p,normal(v.u),1.72)
  racers.b.p=add(v.p,normal(v.u),-1.72)
  assert(racers.a.canReachCar(v)&&racers.b.canReachCar(v))
  racers.a.drive(v)
  assert.equal(racers.a.driving,v.id)
  assert(coachPlan(v).single)
  assert.equal(racers.b.rideAlong(),false)
})

test('one checkpoint snapshots each live infected once and isolates the next checkpoint',()=>{
  const {state,a,b}=pair()
  const enemy=infected('wave/1/1',[3,4],42,true)
  a.enemies.push(enemy)
  b.enemies.push(enemy)
  const first=state.checkpoint('host')
  const second=state.checkpoint('guest',first.shared)
  assert.equal(first.personal.enemies[0],second.personal.enemies[0])
  enemy.p[0]=9
  assert.deepEqual(second.personal.enemies[0].p,[3,4])
  assert.deepEqual(state.checkpoint('host').personal.enemies[0].p,[9,4])
})

test('group validation isolates revisions, accounts for every seat and never changes a live save',()=>{
  const {state,a,b}=pair(true)
  const enemy=infected('checkpoint/1',[3,4],42,true)
  a.enemies=[enemy];b.enemies=[enemy]
  a.drive(a.vehicles.coupe)
  assert(b.rideAlong())
  const first=state.checkpointGroup(),{personal,shared}=first
  assert.equal(personal.host.enemies[0],personal.guest.enemies[0])
  const before=structuredClone(first)
  validateGroup(config,personal,shared)
  assert.deepEqual(first,before)
  for(const role of ['host','guest']){
    const restored=restoreState(config,personal[role],shared)
    assert.deepEqual(restored.enemies,before.personal[role].enemies)
    assert.equal(restored.driving,null)
    assert(!restored.passenger)
    assert(dist2(restored.p,shared.vehicles.coupe.p)>1)
  }
  enemy.p[0]=13
  assert.equal(state.checkpointGroup().personal.host.enemies[0].p[0],13)
  assert.deepEqual(first,before)
  personal.guest.enemies.push(personal.host.enemies[0])
  assert.throws(()=>validateGroup(config,personal,shared),/infected/)
  personal.guest.enemies=[{...personal.host.enemies[0],scale:-1}]
  assert.throws(()=>validateGroup(config,personal,shared),/infected/)
  personal.guest=null
  personal.host.enemies[0].p[0]=Infinity
  assert.throws(()=>validateGroup(config,personal,shared),/saved values/)
  shared.clock=-99
  assert.throws(()=>validateGroup(config,{host:null,guest:null},shared))
})

test('ordered checkpoint preparation isolates captures and keeps rejected revisions off disk',{timeout:30000},async t=>{
  const dir=await mkdtemp(join(tmpdir(),'elsewhere-ordered-')),id='f'.repeat(32)
  const store=openWorldStore(dir,1,true)
  t.after(async()=>{store.close();await rm(dir,{recursive:true,force:true,maxRetries:3})})
  store.create(id,config,profiles.host)
  store.load(id,'guest',profiles.guest)
  const {state,a,b}=pair()
  a.enemies=b.enemies=[infected('ordered/"雪"',[3,4],42,true)]
  const results=[],done=Promise.withResolvers()
  const session=store.openCheckpoints(id,0,result=>{
    results.push({...result,host:store.load(id,'host'),guest:store.load(id,'guest')})
    if(results.length===5)done.resolve()
  },done.reject)
  const post=(token,capture=state.captureGroup())=>session.port.postMessage({
    token,...capture,requests:[{role:'host',epoch:'session',seq:token}]})
  const first=state.captureGroup()
  a.p[0]=12
  a.enemies[0].p[0]=8
  post(1,first)
  first.personal.host.p[0]=15
  const bad=state.captureGroup()
  bad.personal.guest.health=-1
  post(2,bad)
  const other=state.captureGroup()
  other.shared.seed='Other'
  post(3,other)
  const outfit=state.captureGroup()
  outfit.personal.guest.outfit=profiles.host.outfit
  post(4,outfit)
  post(5)
  assert.equal(store.load(id,'host').revision,0)
  await done.promise
  session.close()
  assert.deepEqual(results.map(r=>[r.token,r.requests[0].seq,r.ok,r.revision]),[
    [1,1,true,1],[2,2,false,1],[3,3,false,1],[4,4,false,1],[5,5,true,2]])
  for(const r of results){
    assert.equal(r.host.revision,r.revision)
    assert.equal(r.guest.revision,r.revision)
    assert.equal(r.host.personal.p[0],r.token===5?12:0)
    assert.equal(r.host.personal.enemies[0].p[0],r.token===5?8:3)
    assert.deepEqual(r.host.personal.enemies,r.guest.personal.enemies)
    if(r.ok)assert.deepEqual(JSON.parse(r.sharedText),r.host.shared)
    else assert.equal(r.sharedText,undefined)
  }

  // The gateway still owns membership and the final revision gate.
  const stale=Promise.withResolvers(),old=store.openCheckpoints(id,1,stale.resolve,stale.reject)
  old.port.postMessage({token:6,...state.captureGroup(),requests:[]})
  assert.equal((await stale.promise).ok,false)
  old.close()
  assert.equal(store.load(id,'host').revision,2)
})

test('worker channels isolate rooms and retire uncommitted captures with their session',{timeout:30000},async t=>{
  const dir=await mkdtemp(join(tmpdir(),'elsewhere-channels-')),store=openWorldStore(dir,2,true)
  t.after(async()=>{store.close();await rm(dir,{recursive:true,force:true,maxRetries:3})})
  const rooms=['a'.repeat(32),'b'.repeat(32)]
  const {state,a}=pair()
  for(const id of rooms)store.create(id,config,profiles.host)
  const cancelled=store.openCheckpoints(rooms[0],0,()=>assert.fail('Retired session notified'),assert.fail)
  cancelled.port.postMessage({token:1,requests:[],...state.captureGroup(['host'])})
  cancelled.close()
  const results=await Promise.all(rooms.map((id,i)=>{
    const done=Promise.withResolvers()
    const channel=store.openCheckpoints(id,0,done.resolve,done.reject)
    a.p=[i+1,0]
    channel.port.postMessage({token:1,requests:[],...state.captureGroup(['host'])})
    return done.promise.finally(channel.close)
  }))
  assert.deepEqual(results.map(r=>[r.ok,r.revision]),[[true,1],[true,1]])
  assert.deepEqual(rooms.map(id=>store.load(id,'host').personal.p),[[1,0],[2,0]])
})

test('dedicated extra seats commit atomically with the original two and reject unknown seats',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'elsewhere-group-'))
  const id='f'.repeat(32)
  let store=openWorldStore(dir,1,true)
  t.after(async()=>{store.close();await rm(dir,{recursive:true,force:true,maxRetries:3})})
  store.create(id,config,profiles.host)
  const invites=store.invites(id,3)
  const {state,a,b}=pair()
  const c=player(state,'guest2')
  c.p=[12,0]
  c.cache['crew/pet/guest2']={wood:1}
  a.p=[3,0]
  b.p=[8,0]
  const row=infected('crowd/"station"/雪',[4,-3],1,true)
  for(const g of [a,b,c])g.enemies=[row]
  const {shared,personal:host}=state.checkpoint('host')
  const {personal:guest}=state.checkpoint('guest',shared)
  const third=state.checkpoint('guest2',shared)
  assert.equal(third.shared,shared)
  assert.deepEqual(third.personal.cache,{'crew/pet/guest2':{wood:1}})
  assert.deepEqual(host.cache,{})
  store.load(id,'guest',profiles.guest)
  store.load(id,'guest2',profiles.guest2)
  assert.equal(store.commitWorld(id,0,{host,guest,guest2:third.personal},shared),1)
  assert.throws(()=>store.commitWorld(id,0,{host:null,guest2:null},shared))
  assert.throws(()=>store.commitWorld(id,1,{host:null,guest3:null},shared))
  assert.throws(()=>store.commitWorld(id,1,{host:null,guest2:{...third.personal,health:-1}},shared))
  store.close()
  store=openWorldStore(dir,1,true)
  assert.deepEqual(store.invites(id,3),invites)
  assert.equal(store.load(id,'guest2').revision,1)
  assert.deepEqual(store.load(id,'guest2').personal.p,c.p)
  assert.deepEqual(store.load(id,'guest').personal.p,b.p)
  assert.deepEqual(store.load(id,'host').personal.p,a.p)
  for(const role of ['guest2','guest','host'])assert.deepEqual(store.load(id,role).personal.enemies,wire(host.enemies))
  assert.equal(store.commitWorld(id,1,{guest2:null},shared),2)
  assert.equal(store.load(id,'guest2').personal,null)
  assert.deepEqual(store.load(id,'host').personal.p,a.p)
})

test('modified cars, boot contents and hitched trailers stay attached across both seat saves',()=>{
  const {state,a,b}=pair(true)
  const car=a.vehicles.coupe
  const boot=a.boot()
  assert.equal(boot.id,'boot/coupe')
  a.cache[boot.id]={water:1}
  assert.equal(b.transfer(b.boot(),'water'),1)
  assert.equal(a.transfer(boot,'water'),0)
  const trailer=workshopTrailer(a,car,'unit')
  b.cache[trailer.id]={wood:3}
  const {shared,personal}=wire(state.checkpoint('guest'))
  assert.equal(shared.caravans[trailer.id].puller,car.id)
  assert.deepEqual(shared.cache[trailer.id],{wood:3})
  const fresh=new SharedState(config,shared)
  const owner=player(fresh,'host',null,true)
  assert.equal(owner.vehicles.coupe.tow,trailer.id)
  const guest=player(fresh,'guest',restoreState(config,personal,shared),true)
  assert.equal(guest.vehicles.coupe,owner.vehicles.coupe)
  assert.equal(guest.caravans[trailer.id],owner.caravans[trailer.id])
  assert.deepEqual(guest.cache[boot.id],{})
  const client=player(null,'host')
  applyState(client,shared)
  assert.equal(client.vehicles.coupe.tow,trailer.id)
})

test('bikes keep one rider, shared luggage and the same build across dedicated saves',()=>{
  const {state,a,b}=pair()
  const order=buildOrder('bicycle post','citybike')
  const {v}=spawnCar(a,order.variant,order.scheme,orderCode(order),'stand')
  state.sync()
  a.drive(v)
  assert.equal(a.driving,v.id)
  assert.equal(b.rideAlong(),false)
  assert(!b.canReachCar(v))
  assert.equal(b.driverOf(v.id),'host')
  a.cache['boot/'+v.id]={water:1}
  advance(a,.61,{w:true})
  const {shared,personal}=wire(state.checkpoint('host'))
  const restored=restoreState(config,personal,shared)
  assert.equal(restored.driving,null)
  assert.equal(coachPlan(shared.vehicles[v.id]).key,order.key)
  assert.equal(shared.vehicles[v.id].v,0)
  assert.equal(shared.cache['boot/'+v.id].water,1)
  state.unbind('host')
  assert.equal(b.driverOf(v.id),null)
  b.drive(v)
  assert.equal(b.driving,v.id)
})

test('both players see the lift, one owns the bars and dropping out releases the bike',()=>{
  const {state,a,b}=pair()
  const o=buildOrder('by the river','citybike')
  const {v}=spawnCar(a,o.variant,o.scheme,orderCode(o),'side')
  const angle=v.tip
  assert.ok(angle)
  state.sync()
  a.drive(v)
  assert.ok(a.board.pickup)
  assert.equal(a.driving,null)
  assert.equal(b.driverOf(v.id),'host')
  b.drive(v)
  assert.equal(b.board,null)
  assert(!b.rideAlong())
  advance(a,a.board.travel+a.board.pickup.bend+.32)
  state.sync()
  assert(Math.abs(v.tip)<Math.abs(angle)&&Math.abs(v.tip)>.04)
  assert.equal(a.space.decks.get(v.id).offset,b.space.decks.get(v.id).offset)
  for(const role of ['host','guest']){
    const {personal,shared}=wire(state.checkpoint(role))
    assert.equal(shared.vehicles[v.id].tip,angle)
    assert(!restoreState(config,personal,shared).driving)
  }
  state.unbind('host')
  assert.equal(b.driverOf(v.id),null)
  assert(v.fall)
  advance(b,1.8)
  assert.equal(v.tip,angle)
  b.drive(v)
  advance(b,5)
  assert.equal(b.driving,v.id)
})

test('a sidecar carries the other player, locks out a third rider and separates the exit points',()=>{
  const {state,a,b}=pair()
  const order=buildOrder('out & back','sidecar')
  const {v}=spawnCar(a,order.variant,order.scheme,orderCode(order))
  state.sync()
  a.drive(v)
  assert.equal(a.driving,v.id)
  a.partner={ride:v.id}
  assert(!b.rideAlong())
  a.partner=null
  assert(b.rideAlong())
  assert.equal(a.passengerOf(v.id),'guest')
  advance(a,.65,{w:true});state.sync()
  assert.deepEqual(b.p,v.p)
  b.rideAlong()
  assert.equal(b.passenger,v.id)
  advance(a,2,{jump:true});state.sync()
  b.rideAlong()
  assert(!b.passenger)
  a.drive(v)
  assert(!a.driving)
  assert(dist2(a.p,b.p)>1)
})

test('boarding a passenger requires a stopped occupied car in reach and line of sight',()=>{
  const {a,b}=pair(true)
  const car=a.vehicles.coupe
  assert.equal(b.rideAlong(),false)
  a.drive(car)
  const original=b.p.slice()
  b.p=[40,40]
  assert.equal(b.rideAlong(),false)
  b.p=original
  const cast=b.space.cast
  b.space.cast=()=>.4
  assert.equal(b.rideAlong(),false)
  b.space.cast=cast
  car.v=4
  assert.equal(b.rideAlong(),false)
  car.v=0
  b.swimming=true
  assert.equal(b.rideAlong(),false)
  b.swimming=false
  assert.ok(b.rideAlong())
  assert.equal(b.passenger,car.id)
  assert.equal(b.driverOf(car.id),'host')
  assert.equal(b.driving,null)
  b.drive(car)
  assert.equal(b.driving,null)
})

test('passengers follow the actual car, cannot steer or jump out at speed, and restore on foot',()=>{
  const {state,a,b}=pair(true)
  const car=a.vehicles.coupe
  a.drive(car)
  assert.ok(b.rideAlong())
  advance(a,.45,{w:true})
  state.sync()
  assert.ok(car.v>.35)
  assert.deepEqual(b.p,car.p)
  assert.notEqual(b.p,car.p)
  assert.equal(b.speed,a.speed)
  assert.equal(b.yaw,a.yaw)
  assert.deepEqual(b.velocity,a.velocity)
  const prior=wire(car)
  advance(b,.1,{s:true,a:true,jump:true})
  assert.deepEqual(wire(car),prior)
  assert.ok(b.rideAlong())
  assert.equal(b.passenger,car.id)
  const {personal,shared}=wire(state.checkpoint('guest'))
  assert.ok(dist2(personal.p,car.p)>1)
  assert.ok(!Object.hasOwn(personal,'passenger'))
  assert.equal(restoreState(config,personal,shared).driving,null)
  car.v=car.lateral=car.spin=0
  assert.ok(b.rideAlong())
  assert.equal(b.passenger,null)
  assert.equal(a.driving,car.id)
  assert.ok(dist2(b.p,car.p)>1)
  assert.ok(!b.space.solid(b.p,b.y,.36,1.72))
})

test('parking, driver death and disconnect release riders, while rider logout leaves the car untouched',()=>{
  for(const end of ['leave','death','park','rider']){
    const {state,a,b}=pair(true)
    const car=b.vehicles.coupe
    b.drive(car)
    assert.ok(a.rideAlong())
    if(end==='park')b.drive(car)
    else{
      advance(b,.25,{w:true})
      if(end==='leave')state.unbind('guest')
      if(end==='death')b.die()
      if(end==='rider')state.unbind('host')
    }
    state.sync()
    assert.equal(a.passenger,null)
    if(end==='rider'){
      assert.equal(b.driving,car.id)
      assert.ok(car.v>.35)
      assert.equal(b.driverOf(car.id),'guest')
    }else{
      assert.equal(a.driverOf(car.id),null)
      assert.equal(car.v,0)
      assert.ok(dist2(a.p,car.p)>1)
      assert.ok(dist2(a.p,b.p)>1)
    }
  }
})

test('one player leaving a sector does not unload another player’s vehicle',()=>{
  const {a,b}=pair(true)
  const car=b.vehicles.coupe
  a.unload('0:0')
  assert.equal(b.vehicles.coupe,car)
  assert.ok(b.canReachCar(car))
  b.unload('0:0')
  assert.equal(b.vehicles.coupe,undefined)
})

test('exploration spawns update the other collision index and glass repairs cross both spaces',()=>{
  const {state,a,b}=pair()
  const {v}=spawnCar(a,0,1)
  assert.ok(v)
  state.sync()
  assert.equal(b.space.decks.get(v.id)?.v,v)
  assert.ok(b.space.solid(v.p,v.y,.5,1.2))
  const pane={id:'parcel@2/0/120',p:[1,2],u:[1,0],out:[0,1],y:.5,w:1.2,h:1}
  assert.ok(breakWindow(b,pane))
  assert.equal(a.brokenPanes[pane.id],true)
  assert.equal(a.glassVersion,b.glassVersion)
  assert.equal(a.glassChanges.get('parcel'),1)
  a.bag.wood=1
  patchWindow(a,pane)
  const patch=b.space.patches.get(pane.id)
  assert.ok(patch)
  state.sync()
  const {shared}=wire(state.checkpoint('guest'))
  const fresh=player(new SharedState(config,shared),'host')
  assert.equal(fresh.brokenPanes[pane.id],true)
  assert.equal(fresh.space.patches.get(pane.id).id,patch.id)
  patchWindow(b,{...pane,patch})
  assert.equal(a.space.patches.size,0)
  assert.equal(a.structures.length,0)
})

test('version one room upgrades preserve both seats, including conflicting private stash IDs',()=>{
  const a=player(null,'host'),b=player(null,'guest')
  a.camYaw=0;b.camYaw=Math.PI
  assert.ok(a.build('stash')&&b.build('stash'))
  const original=a.structures[0].id
  assert.equal(original,b.structures[0].id)
  a.cache[original]={water:1};b.cache[original]={wood:1}
  const host=wire(checkpoint(a,true)),guest=wire(checkpoint(b,false))
  const first=new SharedState(config,host.shared)
  player(first,'host',restoreState(config,host.personal,host.shared))
  const saved=wire(first.checkpoint('host'))
  const second=new SharedState(config,saved.shared)
  const later=player(second,'guest',restoreState(config,guest.personal,saved.shared))
  assert.equal(later.structures.length,2)
  const [x,y]=later.structures
  assert.notEqual(x.id,y.id)
  assert.deepEqual(later.cache[x.id],{water:1})
  assert.deepEqual(later.cache[y.id],{wood:1})
  const current=wire(second.checkpoint('guest'))
  assert.equal(restoreState(config,current.personal,current.shared).structures.length,2)
  const simultaneous=player(first,'guest',restoreState(config,guest.personal,saved.shared))
  assert.equal(simultaneous.structures.length,2)
  assert.deepEqual(simultaneous.cache[y.id],{wood:1})
})

test('a new guest can restore a version one world and independent Exploration cars retain both boots',()=>{
  const a=player(null,'host'),b=player(null,'guest')
  a.space.open.add('station/door')
  const first=spawnCar(a,0,1).v
  b.camYaw=Math.PI
  const second=spawnCar(b,2,3).v
  assert.equal(first.id,second.id)
  a.cache['boot/'+first.id]={wood:2}
  b.cache['boot/'+second.id]={water:1}
  const host=wire(checkpoint(a,true)),guest=wire(checkpoint(b,false))
  const fresh=player(new SharedState(config,host.shared),'guest')
  assert.ok(fresh.space.open.has('station/door'))
  const state=new SharedState(config,host.shared)
  player(state,'host',restoreState(config,host.personal,host.shared))
  const {shared}=wire(state.checkpoint('host'))
  const joined=player(state,'guest',restoreState(config,guest.personal,shared))
  assert.equal(Object.keys(joined.vehicles).length,2)
  const cars=Object.values(joined.vehicles)
  assert.deepEqual(joined.cache['boot/'+cars[0].id],{wood:2})
  assert.deepEqual(joined.cache['boot/'+cars[1].id],{water:1})
  assert.notEqual(cars[0].id,cars[1].id)
  assert.equal(cars[1].variant,2)
  assert.ok(state.checkpoint('guest').shared.vehicles[cars[1].id])
})

test('an arriving peer preserves a running engine and does not save personal crew packs publicly',()=>{
  const state=new SharedState(config)
  const a=player(state,'host',null,true)
  const car=a.vehicles.coupe
  a.drive(car)
  car.ride=.09;car.bank=.03
  const guest=player(state,'guest',null,true)
  assert.equal(car.ride,.09)
  assert.equal(car.bank,.03)
  assert.equal(guest.driverOf(car.id),'host')
  a.cache['crew/one/host']={water:1}
  guest.cache['crew/one/guest']={wood:1}
  const host=state.checkpoint('host'),other=state.checkpoint('guest')
  assert.deepEqual(host.personal.cache,{'crew/one/host':{water:1}})
  assert.deepEqual(other.personal.cache,{'crew/one/guest':{wood:1}})
  assert.ok(!Object.keys(other.shared.cache).some(k=>k.startsWith('crew/')))
  assert.ok(!Object.keys(host.shared.cache).some(k=>k.startsWith('crew/')))
})

test('dedicated saves atomically commit both players and structures without allowing legacy client writes',async t=>{
  const dir=await mkdtemp(join(tmpdir(),'elsewhere-shared-'))
  let store=openWorldStore(dir,2,true)
  t.after(async()=>{store.close();await rm(dir,{recursive:true,force:true,maxRetries:3})})
  const {state,a,b}=pair()
  const id='a'.repeat(32)
  store.create(id,config,profiles.host)
  store.load(id,'guest',profiles.guest)
  assert.ok(a.build('wall'))
  a.p=[3,0];b.p=[9,2]
  const {shared,personal:host}=wire(state.checkpoint('host'))
  const {personal:guest}=wire(state.checkpoint('guest'))
  assert.ok(store.save({id},null,{}).message)
  assert.equal(store.commitWorld(id,0,{host,guest},shared),1)
  assert.throws(()=>store.commitWorld(id,0,{host:null},shared))
  assert.throws(()=>store.commitWorld(id,1,{host:null,guest:{...guest,health:-1}},shared))
  assert.throws(()=>store.commitWorld(id,1,{host:null},{...shared,structures:[{id:'bad'}]}))
  store.close()
  store=openWorldStore(dir,2,true)
  const restored=store.load(id,'host',profiles.host)
  assert.equal(restored.revision,1)
  assert.deepEqual(restored.personal.p,a.p)
  assert.equal(restored.shared.structures.length,1)
  assert.equal(store.commitWorld(id,1,{guest:null},shared),2)
  assert.equal(store.load(id,'guest',profiles.guest).personal,null)
  assert.deepEqual(store.load(id,'host',profiles.host).personal.p,a.p)
})

test('one shelter fire damages shared walls once, either player can repair, and care persists across restarts',()=>{
  const game={...config,mode:'survival'},state=new SharedState(game)
  const a=player(state,'host',null,false,game),b=player(state,'guest',null,false,game)
  a.bag.bedroll=1;a.bag.wall=1;b.bag.wood=1
  assert.ok(a.use('bedroll'))
  a.camYaw=Math.PI/2
  assert.ok(a.use('wall'))
  assert.ok(shelterAction(a,'rescue'))
  assert.equal(a.shelter,b.shelter)
  const wall=b.structures.find(s=>s.type==='wall'),hp=wall.hp,start=a.clock
  a.clock=b.clock=start+15
  advanceShelter(a,start)
  advanceShelter(b,start)
  assert.equal(wall.hp,hp-45)
  assert.ok(shelterAction(b,'douse/0'))
  assert.ok(shelterAction(b,'repair/0'))
  assert.equal(a.shelter[0].condition,60)
  assert.equal(wall.hp,hp-5)
  a.livestock.pastures['0:0']=a.day
  a.garments={boots:{dirt:1,wet:2,wear:3}}
  a.tradeskills={known:[],day:a.day,squares:['0:0']}
  assert.equal(b.livestock,a.livestock)
  const {personal,shared}=wire(state.checkpoint('host'))
  assert.equal(personal.shelter,undefined)
  assert.equal(personal.livestock,undefined)
  assert.equal(shared.garments,undefined)
  assert.equal(shared.tradeskills,undefined)
  assert.deepEqual(personal.garments,a.garments)
  assert.deepEqual(personal.tradeskills,a.tradeskills)
  const next=new SharedState(game,shared),fresh=player(next,'guest',null,false,game)
  assert.equal(fresh.shelter[0].condition,60)
  assert.equal(fresh.livestock.pastures['0:0'],a.day)
  const returning=player(next,'host',restoreState(game,personal,shared),false,game)
  assert.ok(shelterAction(fresh,'release/0'))
  next.sync()
  assert.equal(returning.shelter.length,0)
  assert.ok(shelterAction(returning,'claim'))
  assert.equal(fresh.shelter.length,1)
  const bad=structuredClone(shared)
  bad.shelter[0].walls=[shared.structures.find(s=>s.type==='bedroll').id]
  assert.throws(()=>restoreState(game,personal,bad))
})

test('a recovered car supersedes the same traveller in stale personal street saves',()=>{
  const {state,a}=pair()
  const id='street/14'
  const car={id,type:'car',model:0,modified:true,hp:90,fuel:25,p:[2,7],u:[0,-1],yaw:0,y:0,v:0}
  a.vehicles[id]=car
  const row={id,edge:'main',at:0,speed:1,trips:0,metres:0,stopped:0,p:[2,7],u:[0,-1],
    shift:0,walk:false,indicator:0,braking:false,prev:[],next:[]}
  a.traffic.sim.serial=14
  a.traffic.sim.pending=[row]
  const {shared,personal}=wire(state.checkpoint('host'))
  assert.deepEqual(personal.roadLife.agents,[])
  personal.roadLife.agents=[row,{...row,id:'street/13'}]
  const restored=restoreState(config,personal,shared)
  assert.deepEqual(restored.roadLife.agents.map(a=>a.id),['street/13'])
  assert.deepEqual(restored.vehicles[id],car)
  assert.equal(personal.roadLife.agents.length,2)
  const guest=player(new SharedState(config,shared),'guest')
  assert.ok(guest.traffic.sim.serial>=14)
})

test('the shared injury supersedes an absent seat before a kill retires it for every seat',()=>{
  const game={...config,mode:'survival'}
  const state=new SharedState(game)
  const a=player(state,'host',null,false,game),b=player(state,'guest',null,false,game)
  const id='district/witness'
  const z=infected(id,[22,0],a.seedInt)
  a.enemies=[z]
  b.enemies=[z]
  const away=state.checkpoint('guest')
  const full=z.hp
  a.horde.hurt(z,30)
  assert(z.hp<full)
  const injured=state.checkpoint('host')
  assert(!injured.personal.injuredInfected)
  assert.deepEqual(injured.shared.injuredInfected[id],{hp:z.hp})
  validateGroup(game,{guest:away.personal,host:injured.personal},injured.shared)
  assert.throws(()=>restoreState({...game,seed:'Second'},away.personal,injured.shared))
  assert.throws(()=>restoreState({...game,nonce:20},away.personal,injured.shared))
  assert.throws(()=>restoreState(game,{...away.personal,injuredInfected:{}},injured.shared))
  const back=restoreState(game,away.personal,injured.shared)
  assert.equal(back.enemies[0].hp,z.hp)
  assert.equal(away.personal.enemies[0].hp,full,'Restoring an older row must not rewrite the input')
  const guestFirst=new SharedState(game,injured.shared)
  const guest=player(guestFirst,'guest',null,false,game)
  const tile=guest.space.get([0,0])
  tile.spawns=[{id,p:[22,0]}]
  guest.horde.seedArea(tile)
  assert.equal(guest.enemies[0].hp,z.hp)
  a.horde.hurt(z,500)
  const dead=state.checkpoint('host')
  assert(!dead.shared.injuredInfected)
  assert.equal(restoreState(game,away.personal,dead.shared).enemies.length,0)
  assert.equal(restoreState(game,injured.personal,dead.shared).enemies.length,0)
})

test('the room shares one original exchange copy and keeps the resulting journal private',()=>{
  const {state,a,b}=pair()
  const f={id:'corner/0/exchange',stall:'books',kind:'crate',storage:true,p:[0,-1],capacity:6}
  a.reveal(f)
  assert.deepEqual(b.exchangePapers[f.id],['libraryCard','letter'])
  assert.equal(b.transfer(f,'letter',1),1)
  assert.equal(b.transfer(f,'letter',1,true),1)
  assert.equal(a.transfer(f,'letter',1),1)
  assert.equal(a.finds.length,0)
  assert.equal(b.finds.length,1)
  const {shared,personal}=wire(state.checkpoint('host'))
  assert.deepEqual(shared.exchangePapers[f.id],['libraryCard'])
  assert.ok(!Object.hasOwn(personal,'exchangePapers'))
  const live=new SharedState(config,shared)
  const c=player(live,'host',restoreState(config,personal,shared))
  assert.equal(c.transfer(f,'libraryCard',1),1)
  assert.equal(c.finds[0].item,'libraryCard')
  assert.deepEqual(c.exchangePapers,{})
  validateGroup(config,{host:personal},shared)
})

test('an old room imports only the exchange papers that arrived with their original stock',()=>{
  const {state}=pair()
  const {shared,personal}=wire(state.checkpoint('host'))
  delete shared.exchangePapers
  const guest=player(null,'guest')
  const id='corner/0/exchange'
  guest.reveal({id,stall:'books',kind:'crate',storage:true,p:[0,-1],capacity:6})
  const legacy=wire(checkpoint(guest,false)).personal
  const saved=restoreState(config,legacy,shared)
  assert.deepEqual(saved.exchangePapers[id],['libraryCard','letter'])
  shared.cache[id]={letter:1}
  assert.deepEqual(restoreState(config,legacy,shared).exchangePapers,{})
  assert.throws(()=>restoreState(config,{...personal,exchangePapers:{[id]:['letter']}},shared))
  assert.equal(shared.exchangePapers,undefined)
})

function parcelShelf(g,name='Picture house',x=2){
  const f={id:name+'/shelf',name,p:[x,0],room:name,y:1,kind:'parts',place:'civic',business:'cinema',fitting:'shelf'}
  g.space.get([0,0]).containers.push(f)
  return f
}
const paper={id:'town/stub',fitting:'counter',room:'town',p:[0,0]}
test('a guest can collect the parcel at its first search without receiving another journal',()=>{
  const {state,a,b}=pair()
  const f=parcelShelf(a)
  parcelShelf(b)
  const base=b.peekLoot(f)
  transcribe(a,paper,'boxStub')
  const note=a.finds[0]
  assert.equal(note.target.id,f.id)
  assert.deepEqual(note.target.goods,{soda:1,chocolate:1})
  const expected={...base,soda:(base.soda??0)+1,chocolate:(base.chocolate??0)+1}
  assert.deepEqual(b.peekLoot(f),expected)
  assert.deepEqual(a.peekLoot(f),expected)
  assert.equal(a.cache[f.id],undefined)
  assert.ok(!note.found)
  const copy=wire(state.checkpointGroup())
  assert.deepEqual(copy.shared.parcelOrders,{[f.id]:['soda+chocolate']})
  assert.ok(!JSON.stringify(copy.shared).includes(note.title))
  assert.ok(!('parcelOrders' in copy.personal.host))
  assert.deepEqual(copy.personal.guest.finds,[])
  transcribe(b,paper,'boxStub')
  assert.equal(b.finds[0].target,undefined,'two readers never reserve the same shelf')
  const other=parcelShelf(b,'Station cinema',3)
  transcribe(b,{...paper,id:'south/stub'},'boxStub')
  assert.equal(b.finds[1].target.id,other.id)
  b.reveal(f)
  assert.equal(note.found,true)
  assert.equal(note.shared,true)
  assert.match(findsPanel(a),/Opened by the group at Picture house/)
  assert.ok(!b.finds.some(n=>n.found))
  assert.deepEqual(a.cache[f.id],expected)
  assert.ok(!Object.hasOwn(a.parcelOrders,f.id))
  assert.ok(Object.hasOwn(b.parcelOrders,other.id))
  assert.equal(a.transfer(f,'soda',1),1)
  b.reveal(f)
  assert.equal(b.peekLoot(f).soda??0,base.soda??0)
  state.checkpointGroup()
})

test('the room can deliver while a reader is away and settle their old entry on rejoin',()=>{
  const {state,a}=pair(),f=parcelShelf(a)
  transcribe(a,paper,'boxStub')
  const first=wire(state.checkpoint('host'))
  const later=new SharedState(config,first.shared)
  const b=player(later,'guest')
  assert.deepEqual(b.finds,[])
  assert.deepEqual(b.parcelOrders[f.id],['soda+chocolate'])
  const stock=b.peekLoot(f)
  b.reveal(f)
  assert.deepEqual(b.cache[f.id],stock)
  assert.deepEqual(b.parcelOrders,{})
  const shared=wire(later.checkpoint('guest')).shared
  const saved=restoreState(config,first.personal,shared)
  const back=player(new SharedState(config,shared),'host',saved)
  assert.ok(back.finds[0].found&&back.finds[0].shared)
  assert.ok(!first.personal.finds[0].found,'the original private save was not edited')
  assert.deepEqual(back.parcelOrders,{})
  assert.deepEqual(back.peekLoot(f),stock)
})

test('only the authored bundles can wait on an unopened shelf and legacy notes remain payable',()=>{
  const {state,a}=pair(),f=parcelShelf(a)
  transcribe(a,paper,'boxStub')
  const {personal,shared}=wire(state.checkpoint('host'))
  for(const bad of [0,[],['soda+chocolate','soda+chocolate'],['soda+comet'],[{}],{soda:1}]){
    const s={...shared,parcelOrders:{[f.id]:bad}}
    assert.throws(()=>restoreState(config,personal,s),/shelf parcels/)
    assert.throws(()=>restoreState(config,null,s),/shelf parcels/)
  }
  assert.throws(()=>restoreState(config,personal,{...shared,cache:{[f.id]:{}}}),/shelf parcels/)
  assert.throws(()=>restoreState(config,{...personal,parcelOrders:{}},shared))
  assert.throws(()=>restoreState(config,{...personal,parcelReaders:{}},shared))
  delete shared.parcelOrders
  const live=new SharedState(config,shared)
  const owner=player(live,'host',restoreState(config,personal,shared))
  assert.deepEqual(owner.parcelOrders[f.id],['soda+chocolate'])
  const other=player(live,'guest')
  const base=other.peekLoot(f)
  live.unbind('host')
  other.reveal(f)
  assert.deepEqual(other.peekLoot(f),base)
  assert.deepEqual(other.parcelOrders,{})
  assert.equal(owner.parcelReaders,null)
})

test('nearby shelf previews cross the server frame as goods alone and disappear on opening',()=>{
  const {state,a,b}=pair(),f=parcelShelf(a)
  parcelShelf(b)
  const client=player(null,'guest')
  client.serverReplica=true
  parcelShelf(client)
  const base=client.peekLoot(f)
  transcribe(a,paper,'boxStub')
  const tx={},rx={}
  const frame=wire(makeFrame(b,tx))
  assert.deepEqual(frame.stock.find(r=>r[0]===f.id).slice(6),[null,['soda+chocolate']])
  assert.ok(!JSON.stringify(frame).includes(a.finds[0].title))
  for(const corrupt of [row=>row[7]=['comet+comet'],row=>row[1]={},row=>row[7]=[{}]]){
    const copy=wire(frame)
    corrupt(copy.stock.find(r=>r[0]===f.id))
    assert.throws(()=>applyFrame(client,copy,rx))
    assert.equal(client.parcelOrders,undefined)
  }
  assert.ok(applyFrame(client,frame,rx))
  assert.deepEqual(client.peekLoot(f),b.peekLoot(f))
  assert.equal(client.peekLoot(f).soda,(base.soda??0)+1)
  assert.deepEqual(client.finds,[])
  b.reveal(f)
  assert.equal(b.transfer(f,'soda'),1)
  assert.ok(applyFrame(client,wire(makeFrame(b,tx)),rx))
  assert.deepEqual(client.parcelOrders,{})
  assert.deepEqual(client.peekLoot(f),a.cache[f.id])
  state.checkpointGroup()
})

test('different promises from old journals are honoured together and a local cache cannot erase either',()=>{
  const {state,a}=pair(),f=parcelShelf(a)
  const base=a.peekLoot(f)
  transcribe(a,paper,'boxStub')
  const {shared,personal}=wire(state.checkpoint('host'))
  const returning=player(null,'guest')
  returning.cache[f.id]={}
  const earlier=wire(checkpoint(returning,false)).personal
  earlier.finds=[{...personal.finds[0],title:'Sunday bake',item:'diary',
    target:{...personal.finds[0].target,goods:{flour:1,sugar:1}}}]
  const joined=restoreState(config,earlier,shared)
  assert.ok(!Object.hasOwn(joined.cache,f.id))
  const live=new SharedState(config,shared)
  const host=player(live,'host',restoreState(config,personal,shared))
  const guest=player(live,'guest',joined)
  assert.deepEqual(guest.parcelOrders[f.id],['soda+chocolate','flour+sugar'])
  guest.reveal(f)
  const stock=host.peekLoot(f)
  for(const id of ['soda','chocolate','flour','sugar'])assert.equal(stock[id],(base[id]??0)+1)
  assert.ok(guest.finds[0].found&&!guest.finds[0].shared)
  assert.ok(host.finds[0].found&&host.finds[0].shared)
  assert.deepEqual(host.parcelOrders,{})
  live.checkpointGroup()
})

test('a full casebook still crosses the wire and refreshes on a shared collection',()=>{
  const {a,b}=pair(),client=player(null,'host')
  const papers=Object.entries(paperStories).flatMap(([id,stories])=>stories.map(()=>id))
  for(let i=0;i<papers.length;i++){
    const f=parcelShelf(a,'Grand Electric Theatre no. '+i,i+30)
    f.id='p0/99/16/b1nibme~abbbb/main'+i+'/shelf'
    f.place='garden'
    delete f.business
    transcribe(a,{...paper,id:'p0/99/16/b1nibme~ababb/lot1-'+i+'/till'},papers[i])
  }
  assert.equal(a.finds.filter(n=>n.target).length,papers.length)
  assert.ok(JSON.stringify(a.finds).length>12000)
  const tx={}
  let updates=0
  const rx={refresh:()=>updates++}
  const frame=wire(makeFrame(a,tx))
  assert.equal(frame.finds.length,papers.length)
  assert.ok(frame.finds.every(n=>n.text===undefined))
  assert.ok(JSON.stringify(frame.finds).length<JSON.stringify(a.finds).length*.85)
  assert.throws(()=>applyFrame(client,{...frame,finds:[{}]},rx))
  assert.ok(applyFrame(client,frame,rx))
  assert.deepEqual(client.finds,a.finds)
  const first=a.finds[0]
  const f=a.space.get([0,0]).containers.find(f=>f.id===first.target.id)
  b.reveal(f)
  const initial=updates
  for(let i=0;i<4;i++)assert.ok(applyFrame(client,wire(makeFrame(a,tx)),rx))
  assert.ok(client.finds[0].found&&client.finds[0].shared)
  assert.equal(updates,initial+1)
})

test('upgrading a private half-open parcel carries the remainder and its original expiry once',()=>{
  const previous=player(null,'host'),id='drop/mail/town/shelf'
  previous.cache[id]={apple:1}
  previous.storedExpiry[id]={apple:previous.clock+5}
  const old=wire(checkpoint(previous,true))
  const live=new SharedState(config,old.shared)
  const g=player(live,'host',restoreState(config,old.personal,old.shared))
  const pile=g.drops.find(f=>g.cache[f.id]?.apple)
  assert.ok(pile)
  assert.deepEqual(g.cache[pile.id],{apple:1})
  assert.deepEqual(g.storedExpiry[pile.id],{apple:previous.clock+5})
  assert.deepEqual(g.p,pile.p)
  assert.ok(!g.cache[id]&&!g.storedExpiry[id])
  g.readyAtSpawn(true)
  assert.deepEqual(g.drops.filter(f=>g.cache[f.id]?.apple),[pile])
  const next=wire(live.checkpoint('host'))
  assert.deepEqual(next.shared.cache[pile.id],{apple:1})
  assert.deepEqual(old.personal.cache[id],{apple:1})
})
