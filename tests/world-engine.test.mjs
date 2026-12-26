import test from 'node:test'
import assert from 'node:assert/strict'
import {WorldEngine} from '../tools/world-engine.mjs'
import {TerrainCache} from '../tools/terrain-cache.mjs'
import {SharedState,restoreState} from '../src/shared-state.js'
import {Flow,infected} from '../src/horde.js'
import {action,controls,packAction,readControls} from '../src/server-actions.js'
import {applyFrame,encodeFrame,makeFrame} from '../src/server-frame.js'
import {aimBreath} from '../src/field-motion.js'
import {dist2,tileAt} from '../src/geo.js'
import {MINUTES_PER_SECOND} from '../src/climate.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {flat,world,input} from './fixture.mjs'
import {house} from './raid-house.mjs'

const host={outfit:'hiker'},guest={outfit:'fisherman'}
const settings={seed:'Unit',nonce:2,mode:'explore'}
function testRoom(t,{mode='explore',terrain,initial}={}){
  const game={...settings,mode}
  const state=new SharedState(game,initial)
  const plane={async ask(op,{i,j,point}){
    if(op==='start')return {p:point||[0,0],yaw:0,centre:point||[0,0],town:'Field',seed:game.seed}
    if(op==='board')return null
    return flat(i,j)
  }}
  const engine=new WorldEngine(game,{terrain:terrain||plane,bind:(role,g)=>state.bind(role,g)})
  t.after(()=>engine.close())
  return {engine,state}
}

test('a thrown alarm outlives the thrower and cannot restart a completed search on a younger room clock',async t=>{
  const game={...settings,mode:'survival'}
  const terrain={async ask(op,{i,j,point}){
    if(op==='start')return {p:point||[0,0],yaw:0,centre:[0,0],town:'Field',seed:game.seed}
    return i||j?flat(i,j):house()
  }}
  function open(initial){
    const {engine,state}=testRoom(t,{...game,terrain,initial}),inputs=new Map()
    return {state,async seat(role,personal=null){
      inputs.set(role,{input:{}})
      return engine.add(role,host,initial&&restoreState(game,personal,initial))
    },leave(role){inputs.delete(role);state.unbind(role);engine.remove(role)},
    run(n){for(let i=0;i<n;i++){engine.step(.1,inputs);state.sync()}}}
  }
  const first=open(),a=await first.seat('host'),b=await first.seat('guest')
  a.time=b.time=90
  first.run(2)
  a.p=[-10,-8];b.p=[20.49,-10];b.camYaw=-Math.PI/2
  const watcher=infected('watch/alarm',[0,-7],a.seedInt)
  a.enemies=[watcher];b.enemies=[watcher]
  assert(b.use('lure'))
  first.run(5)
  const early=first.state.checkpointGroup()
  const [patrol]=a.raids.groups.values()
  assert.equal(patrol.trail.kind,'lure')
  assert.equal(watcher.decoy,true)
  assert(dist2(watcher.memory,[5,-10])<.01)
  first.leave('guest')
  first.run(8)
  assert.equal(watcher.decoy,true,'the other seat must still hear the alarm after a disconnect')
  assert.deepEqual(watcher.memory,b.lure.p)
  const active=first.state.checkpointGroup()
  // The first seat to load this checkpoint has no personal file.
  const resumed=open(active.shared),fresh=await resumed.seat('guest2')
  assert.equal(fresh.time,0)
  const [watch]=fresh.raids.groups.values(),age=watch.trail.age
  const back=await resumed.seat('guest',early.personal.guest)
  resumed.run(3)
  assert(Math.abs(watch.trail.age-age-.3)<1e-6,'a resumed cue must not refresh the guards’ last lead')
  assert.equal(fresh.horde.shared.sounds.filter(e=>e.lure).length,1)
  assert(Math.abs(back.lure.until-6.7)<1e-6)
  resumed.leave('guest');resumed.leave('guest2')
  resumed.run(100)
  const rejoined=await resumed.seat('guest')
  assert(Math.abs(rejoined.time-.3)<1e-6)
  assert(Math.abs(rejoined.lure.until-6.7)<1e-6,'an empty room neither ages nor resets an alarm')
  a.enemies=[]
  first.run(230)
  const late=first.state.checkpointGroup()
  assert.equal(patrol.phase,'idle')
  // A saved seat from before the room upgrade can still contain a private copy.
  const stale={...early.personal.guest,lures:[b.lure]}
  const reopened=open(late.shared),owner=await reopened.seat('guest2')
  const absent=await reopened.seat('guest',stale)
  reopened.run(5)
  assert(!absent.lure)
  assert(!absent.horde.shared.sounds.some(e=>e.lure))
  assert.equal(owner.raids.groups.get(patrol.id).phase,'idle')
})

test('dedicated Survival starts both seats on the standard field loadout and denies rack loans',async t=>{
  const {engine}=testRoom(t,{mode:'survival'})
  for(const [seat,profile] of [['host',host],['guest',guest]]){
    const g=await engine.add(seat,{...profile,testKit:true})
    assert.equal(g.testKit,false)
    assert.equal(g.bag.lantern,1)
    assert.equal(g.bag.ammo,undefined)
    assert.equal(g.bag.comet,undefined)
    assert.equal(action(g,packAction('selectGun','fw180')),false)
    assert.ok(!g.loan&&!g.bag.fw180)
    const frame=makeFrame(g,{})
    assert.equal(frame.pack.testKit,false)
    assert.ok(!frame.pack.bag.ammo)
  }
})

test('a backwards correction on a legacy server cannot put a predicted throw beyond the export limit',async t=>{
  const {engine}=testRoom(t,{mode:'survival'})
  const server=await engine.add('host',host),client=world({mode:'survival'})
  client.serverReplica=true
  client.readyAtSpawn()
  const tx={},rx={}
  const sync=()=>{
    const frame=JSON.parse(JSON.stringify(makeFrame(server,tx)))
    delete frame.lures
    return applyFrame(client,frame,rx)
  }
  server.time=75
  assert(sync())
  client.time+=.2
  assert(client.use('lure'))
  const predicted=client.lure.until
  assert(server.use('lure'))
  server.time+=.04
  assert(sync())
  assert(predicted>client.time+8)
  const s=client.snapshot()
  validateSurvivor(structuredClone(s),'Unit')
  assert.equal(s.lures[0].until,s.time+8)
  assert.equal(client.lure.until,predicted)
})

test('only the thrower receives an authoritative repeating marker and an exportable alarm history',async t=>{
  const {engine}=testRoom(t,{mode:'survival'})
  const a=await engine.add('host',host),b=await engine.add('guest',guest)
  const client=world(),tx={},rx={}
  client.serverReplica=true
  client.readyAtSpawn()
  const next=()=>JSON.parse(encodeFrame(b,tx).raw)
  a.time=b.time=12.0499
  a.horde.lure([-12,17],2)
  b.horde.lure([12,15],1)
  b.time+=.5
  b.horde.lure([5,11],0)
  const frame=next()
  assert.deepEqual(frame.lures,[[[12,15],1,20.05],[[5,11],0,20.55]])
  assert.deepEqual(makeFrame(a).lures,[[[-12,17],2,20.05]])
  const bad=frame.lures[0]
  for(const lures of [null,{},[[0,0]],Array(9).fill(bad),[...frame.lures].reverse(),
    [[[0,0],0,frame.time]],[[[0,0],0,frame.time+8.5]],[[[],0,20]],[[[1,2],32001,20]]]){
    assert.throws(()=>applyFrame(client,{...frame,lures},rx),/Invalid actor update/)
    assert(!rx.last)
    assert(!client.lure)
  }
  assert(applyFrame(client,frame,rx))
  const marker=client.lure
  assert.deepEqual(marker,{p:[5,11],y:0,until:20.55})
  frame.lures[1][0][0]=99
  assert.equal(marker.p[0],5)
  const snapshot=client.snapshot()
  validateSurvivor(structuredClone(snapshot),'Unit')
  assert.deepEqual(snapshot.lures,[{p:[12,15],y:1,until:20.05},marker])
  for(let i=0;i<16;i++){
    b.time+=.1
    const repeat=next()
    if(i===15)assert.equal(repeat.lures.length,2)
    assert(applyFrame(client,repeat,rx))
    assert.equal(client.lure,marker,'a full refresh must preserve the next audible pulse')
  }
  b.time=20.14
  assert(applyFrame(client,next(),rx))
  assert.equal(client.lure,marker)
  assert.deepEqual(client.snapshot().lures,[marker])
  b.time=20.55
  assert(applyFrame(client,next(),rx))
  assert(!client.lure)
  assert(!client.snapshot().lures)
})

test('a local flood samples only intersecting vehicle faces, including long sides from neighbouring sectors',()=>{
  const g=world(),flow=new Flow()
  const face=(x,z,length,y=0,entity='wall')=>({a:[x,z],b:[x+length,z],entity,r:.05,h:1.6,y})
  const fleet=g.space.dynamic=[]
  for(let i=0;i<2000;i++)fleet.push(face(200+i,-30,5))
  fleet.push(face(-134,4,142),face(2,12,5,2.039),face(2,15,5,2.04),face(2,19,5,0,'car'))
  g.driving='car'
  let heights=0
  g.space.height=()=>{heights++;return 0}
  flow.raster(g)
  assert.equal(heights,3)
  const wall=z=>flow.wall[flow.index([4,z])]
  assert.equal(wall(4),1)
  assert.equal(wall(12),1)
  assert.equal(wall(15),0)
  assert.equal(wall(19),0)
})

test('one terrain request yields isolated wall, prop, spawner and water state for overlapping seats',async()=>{
  const wall=(x,z)=>({a:[x,z],b:[x,z+2],r:.06,y:0,h:2})
  const solids=Array.from({length:132},(_,i)=>wall(i%24+10,3*Math.floor(i/24)))
  const d=flat(0,0,solids)
  d.shore=new Uint8Array(128**2)
  d.doors.push({id:'home',p:[1,1],out:[1,0]})
  d.spawns.push({id:'site',p:[3,2]})
  const contents={id:'loose',p:[4,1],y:0}
  const loose={key:'bin',contents,mobile:true}
  d.containers.push(contents)
  d.scenery=[loose]
  solids.push({...wall(1,0),door:'home'},{...wall(4,0),loose})
  let requests=0
  const cache=new TerrainCache(async()=>{requests++;return d})
  const request=()=>cache.ask('tile',{i:0,j:0})
  const [a,b]=await Promise.all([request(),request()])
  assert.equal(requests,1)
  assert.equal(a.solids[0].a,b.solids[0].a)
  assert(Object.isFrozen(a.solids[0].a))
  assert.notEqual(a.solids[0],b.solids[0])
  assert.equal(a.scenery[0],a.solids.at(-1).loose)
  assert.equal(a.scenery[0].contents,a.containers[0])
  const first=world({mode:'explore'},a),second=world({mode:'explore'},b)
  a.containers[0].p[0]=50
  a.doors[0].name='Changed'
  a.spawns[0].p[0]=55
  a.shore[0]=1
  a.heights[0]=4
  a.solids.at(-1).snapped=true
  first.space.open.add('home')
  const flow=new Flow(),other=new Flow()
  flow.raster(first);other.raster(second)
  assert.equal(flow.bases.get(a.solids).walls,other.bases.get(b.solids).walls)
  for(const p of [[1,1],[4,1]]){
    assert.equal(flow.wall[flow.index(p)],0)
    assert.equal(other.wall[other.index(p)],1)
  }
  for(const copy of [b,await request()]){
    assert.equal(copy.containers[0].p[0],4)
    assert.equal(copy.doors[0].name,undefined)
    assert.equal(copy.spawns[0].p[0],3)
    assert.equal(copy.shore[0],0)
    assert.equal(copy.heights[0],0)
    assert(!copy.solids.at(-1).snapped)
  }
  a.solids.push(wall(-5,0))
  flow.raster(first)
  assert.equal(flow.wall[flow.index([-5,1])],1)
  assert.equal(other.wall[other.index([-5,1])],0)
  assert.equal(requests,1)
})

test('room terrain reuses default spawns only, evicts distant sectors and retries a failed request',async()=>{
  const loads=[]
  let fail=true
  const cache=new TerrainCache(async(op,{point,i,j})=>{
    loads.push(op)
    if(op==='start')return {p:point||[1,2]}
    if(fail){fail=false;throw Error('Unavailable tile')}
    return flat(i,j)
  })
  const a=await cache.ask('start',{})
  a.p[0]=3
  assert.deepEqual((await cache.ask('start',{})).p,[1,2])
  assert.deepEqual((await cache.ask('start',{point:[4,6]})).p,[4,6])
  assert.equal(loads.length,2)
  await assert.rejects(cache.ask('tile',{i:0,j:0}),/Unavailable/)
  for(let i=0;i<20;i++)assert.equal((await cache.ask('tile',{i,j:0})).key,i+':0')
  await cache.ask('tile',{i:0,j:0})
  assert.equal(loads.filter(v=>v==='tile').length,22)
  const pending=cache.ask('tile',{i:0,j:0})
  await Promise.resolve()
  cache.close(Error('Room closed'))
  await assert.rejects(pending,/Room closed/)
  await assert.rejects(cache.ask('start',{}),/Room closed/)
})

test('a complete arrival indexes the full fleet once before activating any sector',()=>{
  const g=world({mode:'explore'})
  const tiles=[flat(),flat(1,0),flat(1,1)]
  for(const [i,d] of tiles.entries())d.vehicles.push({id:'car/'+i,p:d.origin.slice(),yaw:0,y:0,model:0})
  const index=g.reindex.bind(g),activate=g.activateSector.bind(g)
  let calls=0
  g.reindex=()=>{calls++;index()}
  g.activateSector=d=>{
    assert.equal(g.space.decks.size,3)
    activate(d)
  }
  g.integrateRing(tiles)
  assert.equal(calls,1)
  assert.deepEqual(g.space.dynamicDecks,['car/0','car/1','car/2'])
})

test('dedicated controls move only their seat and time progresses once while menus are open',async t=>{
  const {engine}=testRoom(t)
  const a=await engine.add('host',host),b=await engine.add('guest',guest)
  const start=a.clock,there=b.p.slice()
  const keys={input:{w:true},camYaw:0,pitch:.1,paused:false}
  const paused={paused:true,input:{w:true,jump:true,shove:true}}
  const input=new Map([['host',keys],['guest',paused]])
  for(let i=0;i<30;i++)engine.step(1/30,input)
  assert.ok(a.p[1]<-1)
  assert.deepEqual(b.p,there)
  assert.equal(paused.input.jump,false)
  assert.equal(paused.input.shove,false)
  assert.equal(a.clock,b.clock)
  assert.ok(Math.abs(a.clock-start-MINUTES_PER_SECOND)<1e-6)
  const previous=b.clock
  input.delete('host')
  engine.step(1/30,input)
  assert.ok(b.clock>previous)
  assert.equal(a.clock,b.clock)
  input.clear()
  const empty=a.clock
  engine.step(1/30,input)
  assert.equal(a.clock,empty)
})

test('a dedicated player predicts steady aim while the server alone spends energy and enforces recovery',async t=>{
  const {engine}=testRoom(t,{mode:'survival'})
  const server=await engine.add('host',host)
  const client=world({mode:'survival'})
  client.serverReplica=true
  client.readyAtSpawn()
  assert(!action(server,packAction('selectGun','fw069')),'Survival seats cannot borrow a gun')
  assert(server.give('fw069',1))
  assert(server.give('ammo',26))
  assert(action(server,packAction('selectGun','fw069')))
  const tx={},rx={}
  const sync=()=>applyFrame(client,JSON.parse(JSON.stringify(makeFrame(server,tx))),rx)
  sync()
  client.focus=client.firstPerson=true
  const held={...input,run:true}
  const rested=server.energy
  const seats=new Map([['host',readControls(controls(client,input,false))]])
  engine.step(.2,seats)
  sync()
  const sight=aimBreath(server)
  assert(sight&&server.breathAmount>0)
  assert.deepEqual(aimBreath(client),sight)
  seats.set('host',readControls(controls(client,held,false)))
  const initial=server.energy
  for(let frame=0;frame<10;frame++){
    const energy=client.energy
    for(let step=0;step<6;step++)client.update(1/60,held)
    assert.equal(client.energy,energy,'replica charged for predicted steady aim')
    engine.step(.1,seats)
    sync()
    for(const field of ['energy','holdingBreath','breathLeft','breathRecover','breathAmount','breathPhase','breathLock'])
      assert.equal(client[field],server[field],field)
  }
  assert(server.holdingBreath)
  assert(server.breathLeft>0&&server.breathLeft<8)
  assert.deepEqual(aimBreath(client),sight)
  assert.deepEqual(aimBreath(server),sight)
  assert.equal(rested,initial)
  assert(Math.abs(initial-server.energy-.5)<1e-6)
  assert(!server.sprint)
  for(let i=0;i<80&&server.holdingBreath;i++)engine.step(.1,seats)
  sync()
  assert(!client.holdingBreath&&client.breathLock&&client.breathRecover>0)
  engine.step(.1,seats)
  sync()
  assert.deepEqual(aimBreath(client),aimBreath(server))
  assert.notDeepEqual(aimBreath(client),sight)
  seats.set('host',readControls(controls(client,input,false)))
  engine.step(.1,seats)
  sync()
  assert(!client.holdingBreath&&!client.breathLock)
  client.focus=client.firstPerson=false
  seats.set('host',readControls(controls(client,input,false)))
  const spent=client.energy
  client.update(.1,input)
  assert.equal(client.energy,spent)
  engine.step(.1,seats)
  sync()
  assert.equal(client.energy,server.energy)
  assert(server.energy>spent)
})

test('an overlapping actor and a collector receive one simulation step across two seats',async t=>{
  const {engine,state}=testRoom(t)
  const a=await engine.add('host',host),b=await engine.add('guest',guest)
  const z=infected('one',[0,3],a.seedInt)
  z.wait=1;z.wander=2
  a.enemies.push(z)
  b.enemies.push(infected('one',[0,3],a.seedInt))
  a.rain=b.rain=1
  const collector={type:'collector',p:[0,1],litres:0,id:'camp/999',hp:140}
  a.structures.push(collector)
  state.sync()
  engine.step(.02,new Map([['host',{input:{}}],['guest',{input:{}}]]))
  assert.strictEqual(a.enemies[0],b.enemies[0])
  assert.ok(Math.abs(z.wait-.98)<1e-6)
  assert.ok(collector.litres>0&&collector.litres<=MINUTES_PER_SECOND*.02*.031)
  state.unbind('host')
  engine.remove('host')
  engine.step(.02,new Map([['guest',{input:{}}]]))
  assert.ok(Math.abs(z.wait-.96)<1e-6)
})

test('atlas travel keeps both spaces and their shared state intact, regroup derives a server position',async t=>{
  const {engine}=testRoom(t)
  const a=await engine.add('host',host),b=await engine.add('guest',guest)
  const initial=b.p.slice()
  a.space.open.add('door/A')
  a.vehicles.guest={id:'guest',p:[5,5],u:[1,0],yaw:0,y:0,generated:true,model:1,v:0,hp:100,fuel:20}
  b.driving='guest'
  assert.equal(await engine.regroup('host'),null)
  for(const bad of [undefined,[1,2,3],[Infinity,1],[null,0],[1,2**40]])assert.equal(await engine.travel('host',bad),null)
  const away=await engine.travel('host',[640,128])
  assert.deepEqual(a.p,away.p)
  assert.equal(a.space.sectors.size,9)
  assert.ok(a.space.sectors.has(tileAt(a.p)))
  assert.ok(!a.space.sectors.has(tileAt(initial)))
  assert.deepEqual(b.p,initial)
  assert.equal(b.vehicles.guest.id,'guest')
  assert.strictEqual(a.space.open,b.space.open)
  assert.ok(a.space.open.has('door/A'))
  b.driving=null
  const together=await engine.regroup('host')
  assert.ok(together&&dist2(a.p,b.p)<25)
  assert.equal(a.space.sectors.size,9)
})

test('survival travel rejects arbitrary coordinates and forged transit tickets',async t=>{
  const {engine}=testRoom(t,{mode:'survival'})
  const a=await engine.add('host',host),p=a.p.slice()
  assert.equal(await engine.travel('host',[640,128]),null)
  assert.equal(await engine.board('host',{source:'not-here',id:'destination',line:'one'}),null)
  assert.deepEqual(a.p,p)
})

test('eviction follows the moving player with a bounded ring and cancels removed loads',async t=>{
  const {engine,state}=testRoom(t)
  const a=await engine.add('host',host)
  a.p=[140,0]
  const events=new Map([['host',{input:{}}]])
  for(let i=0;i<12;i++){
    engine.step(.02,events)
    await Promise.resolve()
  }
  assert.equal(a.space.sectors.size,9)
  assert.ok(a.space.sectors.has('2:0'))
  assert.ok(!a.space.sectors.has('-1:0'))
  state.unbind('host')
  engine.remove('host')
  const pending=engine.add('guest',guest)
  engine.remove('guest')
  await assert.rejects(pending,/cancelled/)
  assert.equal(engine.games.size,0)
  assert.equal(state.games.size,0)
})

test('browser replicas retain movement prediction without advancing AI, needs, mission or rain collection',()=>{
  const g=world({mode:'survival'})
  g.serverReplica=true
  g.readyAtSpawn()
  const clock=g.clock,food=g.food
  g.wildlife.update=g.horde.update=()=>assert.fail('replicas must not run server AI')
  g.mission={phase:2,tower:[0,0],timer:10}
  g.update(.02,{...input,w:true})
  assert.ok(g.p[1]<0)
  assert.equal(g.clock,clock)
  assert.equal(g.food,food)
  assert.equal(g.mission.timer,10)
})

test('the actual atlas worker starts two survivors and reopens their shared checkpoint',async t=>{
  const game={seed:'Rye',nonce:2,mode:'survival'}
  const state=new SharedState(game)
  const engine=new WorldEngine(game,{bind:(role,g)=>state.bind(role,g)})
  t.after(()=>engine.close())
  const a=await engine.add('host',host)
  const b=await engine.add('guest',guest)
  assert.equal(a.town,b.town)
  assert.equal(a.space.sectors.size,9)
  assert.ok(a.space.sectors.has(tileAt(a.p)))
  assert.ok(a.enemies.length>0)
  assert.ok(a.enemies.some(z=>b.enemies.includes(z)))
  assert.ok(a.traffic.net.patches.size)
  assert.ok(!a.trafficReplica&&b.trafficReplica)
  assert.deepEqual([...a.traffic.cars.keys()],[...b.traffic.cars.keys()])
  for(const [id,v] of b.traffic.cars)assert.strictEqual(a.traffic.cars.get(id),v)
  assert.deepEqual(a.traffic.snapshot(),b.traffic.snapshot())
  assert.ok(dist2(a.p,b.p)>1&&dist2(a.p,b.p)<16)
  const inputs=new Map([['host',{input:{w:true}}],['guest',{input:{}}]])
  for(let i=0;i<15;i++){
    engine.step(1/30,inputs)
    state.sync()
  }
  const checkpoint=state.checkpoint('guest')
  const saved=restoreState(game,checkpoint.personal,checkpoint.shared)
  assert.deepEqual(saved.p,b.p)
  assert.ok(saved.clock>0)
  const serial=b.traffic.sim.serial
  state.unbind('host')
  engine.remove('host')
  engine.step(1/30,new Map([['guest',{input:{}}]]))
  assert.equal(b.trafficReplica,false)
  assert.ok(b.traffic.sim.serial>=serial)
})
