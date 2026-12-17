import test from 'node:test'
import assert from 'node:assert/strict'
import {WorldEngine} from '../tools/world-engine.mjs'
import {SharedState,restoreState} from '../src/shared-state.js'
import {infected} from '../src/horde.js'
import {action,controls,packAction,readControls} from '../src/server-actions.js'
import {applyFrame,makeFrame} from '../src/server-frame.js'
import {aimBreath} from '../src/field-motion.js'
import {dist2,tileAt} from '../src/geo.js'
import {MINUTES_PER_SECOND} from '../src/climate.js'
import {flat,world,input} from './fixture.mjs'

const host={outfit:'hiker'},guest={outfit:'fisherman'}
const settings={seed:'Unit',nonce:2,mode:'explore'}
function testRoom(t,{mode='explore',terrain}={}){
  const game={...settings,mode}
  const state=new SharedState(game)
  const plane={async ask(op,{i,j,point}){
    if(op==='start')return {p:point||[0,0],yaw:0,centre:point||[0,0],town:'Field',seed:game.seed}
    if(op==='board')return null
    return flat(i,j)
  }}
  const engine=new WorldEngine(game,{terrain:terrain||plane,bind:(role,g)=>state.bind(role,g)})
  t.after(()=>engine.close())
  return {engine,state}
}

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
  // Subtract the ordinary Survival drain measured during the unheld .2 s.
  const ambient=(rested-initial)*5
  assert(Math.abs(initial-server.energy-ambient-.5)<1e-6)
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
