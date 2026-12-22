import test from 'node:test'
import assert from 'node:assert/strict'
import {flat,world} from './fixture.mjs'
import {house} from './raid-house.mjs'
import {streetPatch} from '../Elsewhere/src/traffic-network.js'
import {Game} from '../src/game.js'
import {infected} from '../src/horde.js'
import {items} from '../src/items.js'
import {WorldEngine} from '../tools/world-engine.mjs'
import {SharedState,restoreState} from '../src/shared-state.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {checkpoint,restoreCheckpoint,applyShared} from '../src/coop-save.js'
import {CoopWorld} from '../src/coop-world.js'
import {exchange} from '../src/car-pair.js'
import {makeFrame,encodeFrame,applyFrame} from '../src/server-frame.js'
import {raiderLook,driverLook} from '../src/raider-kit.js'
import {blink} from '../src/vehicle-electrics.js'
import {advanceRaids} from '../src/raid-channel.js'
import {attachShooting} from '../src/shot-network.js'
import {selectGun} from '../src/field-state.js'
import {action,keyAction} from '../src/server-actions.js'
import {choiceIntent} from '../src/interaction-choice.js'
import {openAmount,useDoor} from '../src/interaction.js'
import {carjack,canCarjack,hitGetaway,getawayDriver} from '../src/getaway.js'
import {driverMount} from '../src/coach/plan.js'
import {carBounds} from '../src/range.js'
import {add,centerBox,dist2,facing,line,normal} from '../src/geo.js'

const wire=data=>JSON.parse(JSON.stringify(data))
const settings={seed:'Unit',nonce:9,mode:'survival'}
function scene(){
  const g=world(settings)
  g.readyAtSpawn()
  g.time=12
  return g
}
function home(){
  const g=world(settings,house())
  g.readyAtSpawn()
  g.raids.update(0)
  assert.equal(g.raids.actors.size,4)
  return g
}
function relay(create=home){
  const a=create(),b=create(),snapshots=[]
  const guest=new CoopWorld(b,{host:false,send:p=>host.receive(wire(p))})
  const host=new CoopWorld(a,{host:true,send:p=>{
    snapshots.push(wire(p))
    guest.receive(wire(p))
  }})
  const player=g=>({p:g.p.slice(),y:g.y,dead:g.dead,paused:false,car:g.driving?{id:g.driving}:null})
  function send(){
    guest.update(.13,player(a))
    host.update(.13,player(b))
  }
  function advance(steps){
    for(let i=0;i<steps;i++){
      a.time+=.13;b.time+=.13
      send()
      a.raids.update(.13)
    }
  }
  return {a,b,guest,host,snapshots,send,advance}
}
function guard(g,n=0){
  const look=n===-1?driverLook(g.seedInt,'street/9'):raiderLook(g.seedInt,'raid/unit/'+Math.floor(n/4).toString(36),n%4)
  const a={...look,p:[0,-5],y:0,yaw:Math.PI,state:'guard',hp:100,pitch:0,speed:0,travel:0}
  g.raids.actors.set(a.id,a)
  return a
}
function event(g){
  const v={id:'street/9',model:0,variant:10,p:[0,-3],y:0,yaw:0,u:facing(0),v:1.2,travel:11,
    gear:1,wheelAngle:.04,fuel:33,hp:100,type:'car',traffic:true,getaway:true,driverHP:100}
  g.traffic.cars.set(v.id,v)
  g.traffic.sim.serial=9
  g.reindex(false)
  return v
}
const docks={seed:'Escape',nonce:7,mode:'survival'}
function street(){
  const g=new Game({seed:docks.seed,town:'Docks',centre:[0,0],p:[0,4],yaw:0},docks)
  const ways=[line('escape',[[-320,0],[320,0]],{highway:'primary',maxspeed:'60'}),
    line('return',[[-320,24],[320,24]],{highway:'residential'})]
  for(let i=-2;i<=2;i++){
    const d=flat(i,0)
    d.streets=streetPatch(ways,centerBox(d.origin,64))
    g.integrate(d)
  }
  g.readyAtSpawn()
  assert(g.traffic.requestGetaway(g))
  assert.equal(g.traffic.cars.size,1)
  return g
}
function approach(g,v){
  const [x,,z]=driverMount(v)
  g.p=add(add(v.p,v.u,x),normal(v.u),Math.sign(z)*(carBounds(v).d*.5+.6))
  g.y=v.y;g.camYaw=Math.atan2(v.p[0]-g.p[0],g.p[1]-v.p[1])
  g.updateContext()
}

async function room(t,centre=flat,saved){
  const state=new SharedState(settings,saved?.shared)
  const terrain={async ask(op,{i,j}){
    return op==='start'?{seed:'Unit',town:'Field',p:[0,0],centre:[0,0],yaw:0}:i||j?flat(i,j):centre()
  }}
  const engine=new WorldEngine(settings,{terrain,bind:(role,g)=>state.bind(role,g)})
  t.after(()=>engine.close())
  const restore=role=>saved&&restoreState(settings,saved.personal[role],saved.shared)
  const a=await engine.add('host',{outfit:'hiker'},restore('host'))
  const b=await engine.add('guest',{outfit:'fisherman'},restore('guest'))
  const inputs=new Map([['host',{input:{}}],['guest',{input:{}}]])
  const run=n=>{
    for(let i=0;i<n;i++){engine.step(.1,inputs);state.sync()}
  }
  const leave=role=>{
    inputs.delete(role)
    state.unbind(role)
    engine.remove(role)
  }
  return {a,b,engine,state,inputs,run,leave}
}

test('a guest drawing fire from a shared house receives the warning and damage on their own seat',async t=>{
  const {a,b,run}=await room(t,house)
  run(2)
  assert.equal(a.raids.actors.size,4)
  b.p=[0,-11]
  run(4)
  assert.equal(b.raids.notice.phase,'warn')
  assert(!a.raids.notice)
  const stop=b.raids.notice.end
  run(40)
  assert(b.time<stop)
  assert.equal(b.health,100)
  run(58)
  assert.equal(a.health,100)
  assert.ok(b.health<100&&b.health>0)
  assert.equal(b.raids.notice.phase,'hostile')
  const replica=scene()
  replica.serverReplica=true
  assert(applyFrame(replica,wire(makeFrame(b))))
  assert.equal(replica.health,b.health)
  assert.equal(replica.raids.notice.phase,'hostile')
})

test('a closed entrance conceals a crouched guest, then a shared warning survives a change of watch',async t=>{
  const {a,b,engine,inputs,run}=await room(t,house)
  run(2)
  const [group]=a.raids.groups.values()
  a.p=[-6.8,-16.5];b.p=[0,-8.4]
  for(const g of [a,b])assert(action(g,keyAction('KeyC')))
  run(10)
  assert.equal(engine.raidOwner(group),a)
  assert.equal(group.phase,'idle')
  assert(!a.raids.notice&&!b.raids.notice)
  assert(action(b,keyAction('KeyC')))
  run(4)
  assert.equal(group.phase,'warn')
  assert.equal(b.raids.notice.phase,'warn')
  assert(!a.raids.notice)
  const stop=b.raids.notice.end
  assert(stop-b.time>5&&stop-b.time<=5.5)
  run(13)
  a.p=[0,-10.3]
  assert(action(a,keyAction('KeyC')))
  run(4)
  assert.equal(a.raids.notice.phase,'warn')
  assert(Math.abs(a.raids.notice.end-stop)<.04)
  a.p=[-14,-22]
  run(4)
  assert.equal(engine.raidOwner(group),b)
  assert(Math.abs(group.remaining+b.time-stop)<.04)
  assert.equal(a.time,b.time)
  // Keep the other game object and its last position in the room. An
  // inactive seat is neither a valid sighting nor a target for the volley.
  inputs.delete('guest')
  run(61)
  assert.equal(group.phase,'idle')
  assert(!group.trail&&!group.lastTarget)
  assert(group.members.every(m=>!m.shots))
  assert.equal(b.health,100)
  inputs.set('guest',{input:{}})
  run(3)
  assert.equal(b.raids.notice.phase,'warn')
  assert(b.raids.notice.end-b.time>5)
})

test('a warning releases a departing seat and the remaining witness hears the stand-down',async t=>{
  const {a,b,run,leave}=await room(t,house)
  run(2)
  const [group]=a.raids.groups.values()
  b.p=[0,-11]
  run(4)
  a.p=[1,-8.3]
  run(4)
  assert.equal(a.raids.notice.phase,'warn')
  assert.equal(group.challenged,b)
  assert.equal(group.lastTarget,b)
  assert(group.seen.has(a))
  leave('guest')
  assert(!group.seen.has(b))
  assert(group.challenged!==b&&group.lastTarget!==b)
  a.p=[-19,-23]
  run(5)
  assert.equal(a.raids.notice.phase,'safe')
  assert.equal(b.raids.notice.phase,'warn')
  a.p=[0,-11]
  run(5)
  assert.equal(a.raids.notice.phase,'warn')
  leave('host')
  assert(!group.seen.size&&!group.challenged&&!group.lastTarget)
})

for(const quiet of [true,false])test('an active owner listens to another seat behind the return wall · '+(quiet?'crouch':'sprint'),async t=>{
  const {a,b,engine,inputs,run}=await room(t,house)
  run(2)
  const [group]=a.raids.groups.values()
  a.p=[-6.8,-16.5];b.p=[-7.6,-21]
  assert(action(a,keyAction('KeyC')))
  if(quiet)assert(action(b,keyAction('KeyC')))
  inputs.get('guest').input={s:true,run:!quiet,slow:quiet}
  run(6)
  assert.equal(engine.raidOwner(group),a)
  assert(b.p[1]>-20.8)
  inputs.get('guest').input={}
  run(14)
  assert.equal(group.phase,quiet?'idle':'investigate')
  assert(!a.raids.notice&&!b.raids.notice)
  if(quiet)return
  assert.equal(group.trail.kind,'step')
  assert(Math.abs(group.trail.p[0]+7.6)<.01)
  const point=group.trail.p.slice()
  a.p=[-22,-24];b.p=[9,-23]
  assert(action(b,keyAction('KeyC')))
  let checked=false,search=false
  for(let i=0;i<104;i++){
    run(1)
    assert.equal(engine.raidOwner(group),b)
    assert.deepEqual(group.trail.p,point)
    if(group.members.some(m=>dist2(m.p,point)<2**2))checked=true
    if(group.members.some(m=>m.state==='search'))search=true
  }
  assert(checked&&search)
  assert(group.members.every(m=>!m.shots))
  assert.equal(a.health+b.health,200)
})

test('a guest lure reaches the patrol owner, its listening client and a restored second watch',async t=>{
  const {a,b,state,engine,run}=await room(t,house)
  run(2)
  a.p=[-8,-20];b.p=[20.49,-10];b.camYaw=-Math.PI/2
  for(const g of [a,b])assert(action(g,keyAction('KeyC')))
  run(2)
  const [group]=a.raids.groups.values()
  assert.equal(engine.raidOwner(group),a)
  const replica=world(settings,house()),tx={},rx={},calls=[],steps=new Set()
  const signals=['raidInvestigate','raidSearch','raidReturn']
  replica.serverReplica=true
  replica.sound=(id,p,v,y,m)=>{
    if(signals.includes(id))calls.push(id)
    if(m?.group&&(id==='floor'||id==='step'))steps.add(id)
  }
  const display=()=>{
    const frame=wire(makeFrame(a,tx))
    assert(applyFrame(replica,frame,rx))
    assert(!applyFrame(replica,frame,rx))
    advanceRaids(replica,Infinity)
  }
  display()
  assert(action(b,keyAction('KeyG',true)))
  assert(dist2(b.lure.p,[5,-10])<.01)
  let saved
  for(let i=0;i<240;i++){
    run(1);display()
    if(i===34){
      assert.equal(group.phase,'investigate')
      assert.equal(group.trail.kind,'lure')
      assert.deepEqual(group.trail.p,b.lure.p)
      saved=wire(state.checkpointGroup())
    }
  }
  assert.deepEqual(calls,signals)
  assert(steps.has('floor')&&steps.has('step'))
  assert(group.members.every(m=>!m.shots))
  const next=await room(t,house,saved)
  const [watch]=next.a.raids.groups.values(),[record]=saved.shared.raids.groups
  assert.equal(watch,next.b.raids.groups.get(group.id))
  assert.equal(watch.phase,'investigate')
  assert.equal(watch.remaining,record.remaining)
  assert.deepEqual(watch.trail.p,record.trail.p)
  for(const m of record.members)assert.deepEqual(next.b.raids.actors.get(m.id).p,m.p)
  next.a.p=[-29,-23];next.b.p=[-8,-20]
  next.run(2)
  assert.equal(next.engine.raidOwner(watch),next.b)
  assert(Math.abs(watch.remaining-record.remaining+.2)<1e-6)
  assert(Math.abs(watch.trail.age-record.trail.age-.2)<1e-6)
  const states=new Set()
  for(let i=0;i<220;i++){
    next.run(1)
    for(const m of watch.members)states.add(m.state)
  }
  assert(states.has('search')&&states.has('return'))
  assert.equal(watch.phase,'idle')
  assert(watch.members.every(m=>!m.shots))
})

test('a fresh seat returning to a live but empty room cannot inherit a hit in the future',async t=>{
  const {a,b,engine,inputs,run,leave}=await room(t,house)
  run(2)
  const [chief]=a.raids.actors.values()
  a.time=b.time=75
  assert(a.raids.hurt(chief,16,{from:a.p}))
  run(5)
  assert(chief.crouched)
  const hp=chief.hp
  leave('host');leave('guest')
  const c=await engine.add('guest2',{outfit:'hiker'})
  inputs.set('guest2',{input:{}})
  run(14)
  const observed=c.raids.actors.get(chief.id)
  assert.equal(observed.hp,hp)
  assert(!observed.crouched,'a .97 s flinch held at time '+c.time+' after hit at '+observed.hitAt)
  assert(observed.hitAt==null||observed.hitAt<=c.time)
})

test('an empty room freezes its clocks, a moving door and the weather without retaining a survivor',async t=>{
  const {a,b,engine,inputs,run,leave}=await room(t,house)
  a.time=b.time=118
  a.clock=b.clock=1243
  run(2)
  const [{door}]=a.raids.sites.values()
  assert(useDoor(a,door))
  run(1)
  const {time,clock}=a,wind=a.weatherFlow.slice(),open=openAmount(a,door)
  assert(open>0&&open<1)
  leave('guest');leave('host')
  run(80)
  const c=await engine.add('guest2',{outfit:'hiker'})
  assert.equal(c.time,time)
  assert.equal(c.clock,clock)
  assert.deepEqual(c.weatherFlow,wind)
  assert.equal(openAmount(c,door),open)
  run(10)
  assert.equal(c.time,time)
  assert.equal(c.clock,clock)
  inputs.set('guest2',{input:{}})
  run(4)
  assert(Math.abs(c.time-time-.4)<1e-6)
  assert.equal(openAmount(c,door),1)
})

test('the first frame after a vacancy cannot bring back an expired infected or an older living copy',async t=>{
  const {a,b,engine,state,run,leave}=await room(t,house)
  run(2)
  const old=infected('watch/expired',[8,3],a.seedInt)
  const slain=infected('watch/slain',[9,4],a.seedInt)
  a.enemies=[old,slain];b.enemies=[old,slain]
  a.horde.hurt(old,500)
  const prior=wire(state.checkpoint('guest'))
  leave('guest')
  a.horde.hurt(slain,500)
  a.time+=46
  run(1)
  a.horde.prune()
  assert(!a.enemies.length)
  const loot=wire(a.cache['drop/'+old.id])
  leave('host')
  const c=await engine.add('guest',{outfit:'hiker'},restoreState(settings,prior.personal,prior.shared))
  assert(!c.enemies.some(z=>z.id===old.id),'expired model in first frame')
  assert(!c.enemies.some(z=>z.id===slain.id),'stale survivor brought back a killed infected')
  assert.deepEqual(c.cache['drop/'+old.id],loot)
  assert.equal(c.drops.filter(f=>f.id==='drop/'+old.id).length,1)
  assert(prior.personal.enemies.find(z=>z.id===slain.id).hp>0)
})

test('the first restored seat cannot replay an expired corpse captured between cleanup ticks',async t=>{
  const {a,state}=await room(t,house)
  const z=infected('watch/cold',[8,4],a.seedInt)
  a.enemies=[z]
  a.horde.hurt(z,500)
  a.time+=45.2
  const saved=wire(state.checkpointGroup())
  // Older seat records may predate the shared belongings handoff.
  delete saved.personal.host.enemies.find(m=>m.id===z.id).dropped
  saved.shared.cache['drop/'+z.id]={cloth:1}
  const next=await room(t,house,saved)
  assert.equal(next.a.time,a.time)
  assert(!next.a.enemies.some(m=>m.id===z.id))
  assert(!next.b.enemies.some(m=>m.id===z.id))
  assert.equal(next.a.drops.filter(f=>f.id==='drop/'+z.id).length,1)
  assert.deepEqual(next.a.cache['drop/'+z.id],{cloth:1})
})

test('joining a restarted room preserves the age of a fall and the remaining pursuit delays',async t=>{
  const {a,b,state}=await room(t,house)
  a.time=b.time=82
  const body=infected('watch/old',[8,4],a.seedInt)
  const scout=infected('watch/return',[8,6],a.seedInt)
  a.enemies=[body,scout];b.enemies=[body,scout]
  b.horde.hurt(body,500)
  a.time=b.time=94
  scout.slowUntil=b.time+.9;scout.searchUntil=b.time+2;scout.tryAt=b.time+.15
  scout.push=[0,1];scout.reaction={at:b.time-.12,pause:.05,length:.6,side:.1,push:.2}
  const saved=wire(state.checkpointGroup())
  // A new survivor opens the persisted world before the old seat rejoins.
  saved.personal.host=null
  const {b:g}=await room(t,house,saved)
  const fallen=g.enemies.find(z=>z.id===body.id),living=g.enemies.find(z=>z.id===scout.id)
  assert.equal(g.time,0)
  assert.equal(g.time-fallen.deadTime,12)
  assert(Math.abs(living.slowUntil-g.time-.9)<1e-6)
  assert(Math.abs(living.tryAt-g.time-.15)<1e-6)
  assert.equal(living.searchUntil-g.time,2)
  assert(Math.abs(g.time-living.reaction.at-.12)<1e-6)
  assert.equal(saved.personal.guest.enemies.find(z=>z.id===body.id).deadTime,82)
  g.time+=34
  g.horde.prune()
  assert(!g.enemies.some(z=>z.id===body.id))
  assert.equal(g.drops.filter(f=>f.id==='drop/'+body.id).length,1)
})

test('a shared group runs once per physics substep, even during an owner change or disconnect',async t=>{
  const {a,b,engine,state,inputs}=await room(t)
  assert.equal(a.raids.shared,b.raids.shared)
  const site={p:[0,-2]},ticks=[]
  a.p=[0,0];b.p=[6,0]
  for(const g of [a,b])g.raids.update=()=>{
    if(g.raiderOwner(site)){
      ticks.push(g.seatId)
      a.p=[10,0];b.p=[0,0]
    }
  }
  engine.step(1/30,inputs)
  assert.deepEqual(ticks,['host','host'])
  engine.step(1/30,inputs)
  assert.deepEqual(ticks.slice(2),['guest','guest'])
  inputs.delete('guest')
  engine.step(1/30,inputs)
  assert.deepEqual(ticks.slice(4),['host','host'])
  state.unbind('guest')
  engine.remove('guest')
  state.unbind('host')
  engine.remove('host')
  const returned=await engine.add('guest',{outfit:'fisherman'})
  assert.equal(returned.raids.shared,b.raids.shared)
  assert.notEqual(returned.raids,b.raids)
})

test('replicas reconstruct stable kits, warn, interpolate and hear each new shot or death once',()=>{
  const host=scene(),guest=scene(),tx={},rx={},sounds=[]
  guest.serverReplica=true
  guest.sound=(...args)=>sounds.push(args)
  const a=guard(host),driver=guard(host,-1)
  a.state='warn'
  host.raids.notice={phase:'warn',text:'Stay back',p:[0,-3],y:0,until:15,since:12,end:14}
  const frame=()=>JSON.parse(encodeFrame(host,tx).raw)
  assert(applyFrame(guest,frame(),rx))
  assert.deepEqual(guest.raids.notice,host.raids.notice)
  const copy=guest.raids.actors.get(a.id)
  for(const key of ['seed','group','role','gun','attire'])assert.equal(copy[key],a[key])
  assert.equal(guest.raids.actors.get(driver.id).role,'driver')
  assert(!frame().raids)
  host.time+=.1
  Object.assign(a,{p:[1,-5],hp:51,state:'aim',shotAt:host.time,hitAt:host.time})
  const shot=frame()
  assert(applyFrame(guest,shot,rx))
  assert(!applyFrame(guest,shot,rx))
  assert.equal(copy.hp,51)
  assert.equal(sounds.filter(([id])=>id===a.gun).length,1)
  assert.equal(sounds.filter(([id])=>id==='raidWarning').length,1)
  assert.equal(sounds.filter(([id])=>id==='raiderHit').length,1)
  const gun=sounds.find(([id])=>id===a.gun)
  assert.equal(gun[3],a.y)
  assert.equal(gun[4],copy)
  advanceRaids(guest,performance.now()+200)
  assert.deepEqual(copy.p,a.p)
  host.time+=.2
  Object.assign(a,{state:'dead',hp:0,deathAt:host.time})
  host.raids.notice=null
  const dead=frame()
  assert(applyFrame(guest,dead,rx))
  assert.equal(copy.hp,0)
  assert(Object.hasOwn(guest.killed,a.id))
  assert(!guest.raids.notice)
  assert(applyFrame(guest,{...dead,seq:dead.seq+1},rx))
  assert.equal(sounds.filter(([id])=>id===a.gun).length,1)
  assert.equal(sounds.filter(([id])=>id==='bodyFall').length,1)
  host.raids.actors.clear()
  tx.seq++
  assert(applyFrame(guest,frame(),rx))
  assert.equal(guest.raids.actors.size,0)
})

test('the closest 48 visible actors fit the budget and malformed updates cannot consume a sequence',()=>{
  const host=scene(),guest=scene(),rx={}
  for(let n=0;n<55;n++)guard(host,n).p=[55-n,-2]
  guard(host,55).p=[141,0]
  const good=wire(makeFrame(host))
  assert.equal(good.raids[0].length,48)
  assert(good.raids[0].every(row=>row[1]<=48))
  for(const mutate of [
    rows=>rows[0][0]='constructor',rows=>rows[1]=rows[0],rows=>rows[0][5]='charge',
    rows=>rows[0][1]=NaN,rows=>rows[0][6]=129,rows=>rows[0][10]={},rows=>rows.push(rows[0])
  ]){
    const bad=wire(good)
    mutate(bad.raids[0])
    assert.throws(()=>applyFrame(guest,bad,rx),/Invalid actor/)
    assert(!rx.last&&!guest.raids.actors.size)
  }
  assert(applyFrame(guest,good,rx))
  assert.equal(guest.raids.actors.size,48)
})

test('an occupied getaway changes hands exactly once from a mirrored street to the persistent fleet',async t=>{
  const {a,b,engine,state}=await room(t)
  const c=await engine.add('guest2',{outfit:'hiker'})
  a.p=[15,4]
  const v=event(a),client=scene(),tx={},rx={}
  engine.mirrorTraffic(b,a)
  engine.mirrorTraffic(c,a)
  assert.equal(b.traffic.cars.get(v.id),v)
  approach(b,v)
  assert(canCarjack(b,v))
  assert(!canCarjack(b,{...v}))
  assert.equal(b.prompt?.action,'carjack')
  client.serverReplica=true
  const signals=[]
  client.sound=(...args)=>signals.push(args)
  const frame=()=>wire(makeFrame(b,tx,{dense:true}))
  const first=frame()
  const poisoned=wire(first)
  poisoned.traffic[0][0][18]=0
  assert.throws(()=>applyFrame(client,poisoned,rx),/Invalid actor/)
  assert(!client.traffic.cars.size)
  assert(applyFrame(client,first,rx))
  const copy=client.traffic.cars.get(v.id)
  assert(copy.getaway&&copy.driverHP===100)
  assert(!hitGetaway(client,copy,80))
  assert(hitGetaway(b,v,27))
  assert(applyFrame(client,frame(),rx))
  assert.equal(copy.driverHP,73)
  assert.equal(signals.filter(([id,,,y,v])=>id==='getawayHorn'&&y===copy.y&&v===copy).length,1)
  const intent=keyAction('KeyE',false,choiceIntent(b))
  assert(action(b,intent))
  state.sync()
  assert.equal(b.driving,v.id)
  for(const peer of [a,b,c])assert(!peer.traffic.cars.has(v.id))
  assert.equal(a.vehicles[v.id],b.vehicles[v.id])
  assert(!v.traffic&&!v.getaway&&!v.driverHP)
  assert(!carjack(a,v)&&!hitGetaway(a,v,90))
  assert(applyFrame(client,frame(),rx))
  assert.equal(client.driving,v.id)
  assert(!client.traffic.cars.has(v.id))
  assert.equal(client.space.decks.get(v.id).v,client.vehicles[v.id])
})

test('an empty authority on reconnect clears residents from a previous full frame',()=>{
  const client=home()
  client.serverReplica=true
  assert(applyFrame(client,wire(makeFrame(scene()))))
  assert.equal(client.raids.actors.size,0)
})

function soloCopy(client){
  const saved=validateSurvivor(wire(client.snapshot()))
  const copy=world({...settings,saved},house())
  copy.readyAtSpawn(true)
  return copy
}

test('solo copies retain observed house wounds in view and at a distance, without reviving a later casualty',()=>{
  const host=home(),client=home(),tx={},rx={}
  client.serverReplica=true
  const receive=()=>assert(applyFrame(client,wire(makeFrame(host,tx)),rx))
  const [chief,sentry]=host.raids.actors.values()
  guard(host,-1).hp=56
  assert(host.raids.hurt(chief,31))
  assert(host.raids.hurt(sentry,18))
  receive()
  const first=soloCopy(client)
  assert.equal(first.raids.actors.get(chief.id).hp,93)
  assert.equal(first.raids.actors.get(sentry.id).hp,72)
  assert.equal(first.raids.actors.size,4)
  const start=host.p
  host.p=[240,0]
  receive()
  assert.equal(client.raids.actors.size,0)
  const away=validateSurvivor(wire(client.snapshot()))
  assert.deepEqual(away.raids.groups,[])
  assert.deepEqual(new Map(away.raids.scars),new Map([[chief.id,93],[sentry.id,72]]))

  // A body can time out before the visitor sees the house again. The
  // leader's dropped belongings still establish a death in the solo copy.
  assert(host.raids.hurt(chief,120))
  host.raids.forget(host.raids.groups.get(chief.group))
  host.p=start
  receive()
  assert(!client.raids.actors.has(chief.id))
  const returned=soloCopy(client)
  assert(!returned.raids.actors.has(chief.id))
  assert.equal(returned.raids.actors.get(sentry.id).hp,72)
  assert.deepEqual(returned.cache['drop/'+chief.id],host.cache['drop/'+chief.id])
})

test('exporting a visible raider bag outside the stock budget cannot roll new supplies or change the live bag',()=>{
  const host=home(),client=scene(),tx={},rx={}
  client.serverReplica=true
  const [chief]=host.raids.actors.values(),id='drop/'+chief.id
  assert(host.raids.hurt(chief,200))
  const heavy=Object.fromEntries(Object.keys(items).slice(0,120).map(k=>[k,1]))
  for(let n=0;n<25;n++)host.addDrop([n%5-2,Math.floor(n/5)-2],'dropped',null,{...heavy})
  const crowded=wire(makeFrame(host,tx))
  assert(crowded.drops.some(d=>d.id===id))
  assert(!crowded.stock?.some(([k])=>k===id))
  assert(applyFrame(client,crowded,rx))
  const copy=soloCopy(client)
  copy.reveal(copy.drops.find(d=>d.id===id))
  assert.deepEqual(copy.cache[id],{})
  assert(!Object.hasOwn(client.cache,id))
  assert.equal(host.cache[id][chief.gun],1)

  host.drops=host.drops.filter(d=>d.kind!=='dropped')
  delete host.cache[id][chief.gun]
  assert(applyFrame(client,wire(makeFrame(host,tx)),rx))
  assert.deepEqual(soloCopy(client).cache[id],host.cache[id])
})

test('a shared getaway keeps its driver, health and cooldown when its authority disconnects',()=>{
  const engine=new WorldEngine(docks,{terrain:{}}),state=new SharedState(docks)
  const a=street(),b=street()
  for(const [role,g] of [['host',a],['guest',b]]){
    state.bind(role,g)
    engine.games.set(role,g)
    engine.registerTraffic(g)
  }
  engine.mirrorTraffic(b,a)
  const [v]=a.traffic.cars.values()
  assert(hitGetaway(b,v,33))
  const {personal,shared}=wire(state.checkpointGroup())
  const {roadLife}=restoreState(docks,personal.guest,shared)
  assert.equal(roadLife.agents.length,1)
  assert.equal(roadLife.agents[0].getaway.hp,67)
  assert.equal(roadLife.getawayDue,a.traffic.due)
  state.unbind('host')
  engine.remove('host')
  assert(!b.trafficReplica)
  assert.equal(b.traffic.cars.get(v.id)?.driverHP,67)
  assert.equal(b.traffic.due,roadLife.getawayDue)
  engine.close()
})

test('one dedicated checkpoint carries the group, wounds, drops and remaining loot across a fresh first seat',()=>{
  const a=home(),b=home(),state=new SharedState(settings)
  state.bind('host',a);state.bind('guest',b)
  const [chief,sentry]=a.raids.actors.values()
  assert(b.raids.hurt(sentry,27))
  assert(a.raids.hurt(chief,220))
  assert(!b.raids.hurt(chief,220))
  const id='drop/'+chief.id
  assert.equal(b.drops.filter(d=>d.id===id).length,1)
  assert.equal(a.cache[id][chief.gun],1)
  delete b.cache[id][chief.gun]
  const {personal,shared}=wire(state.checkpointGroup())
  assert(!personal.host.raids&&!personal.guest.raids)
  assert.equal(shared.raids.groups.length,1)
  assert(!shared.raids.groups[0].members.some(m=>m.id===chief.id))
  assert.throws(()=>restoreState(settings,{...personal.host,raids:shared.raids},shared),/Invalid dedicated/)
  const saved=restoreState(settings,personal.guest,shared)
  const next=new SharedState(settings,shared),fresh=world(settings,house()),returning=world({...settings,saved},house())
  next.bind('guest2',fresh);next.bind('guest',returning)
  assert.equal(fresh.raids.shared,returning.raids.shared)
  assert.equal(fresh.raids.actors.get(sentry.id).hp,sentry.hp)
  assert(!returning.raids.actors.has(chief.id))
  assert.equal(fresh.drops.filter(d=>d.id===id).length,1)
  assert(!fresh.cache[id][chief.gun])
  const copy=scene()
  copy.serverReplica=true
  assert(applyFrame(copy,wire(makeFrame(fresh))))
  assert.deepEqual(copy.cache[id],fresh.cache[id])
  assert(Object.hasOwn(copy.killed,chief.id))
})

test('a newer private world retires both a living copy and an offscreen wound in an older checkpoint',()=>{
  const a=home(),b=home(),[chief]=a.raids.actors.values()
  const stale=checkpoint(b,false).personal
  assert(a.raids.hurt(chief,140))
  const {shared}=checkpoint(a,true)
  const saved=restoreCheckpoint(settings,stale,shared)
  assert(saved.raids.groups.every(group=>group.members.every(m=>m.id!==chief.id)))
  assert(Object.hasOwn(saved.killed,chief.id))
  const old=wire(stale)
  old.raids.groups[0].members=old.raids.groups[0].members.filter(m=>m.id!==chief.id)
  old.raids.scars.push([chief.id,40])
  assert.deepEqual(restoreCheckpoint(settings,old,shared).raids.scars,[])
  applyShared(b,shared)
  assert(!b.raids.actors.get(chief.id)?.hp)
  assert.doesNotThrow(()=>checkpoint(b,true))
})

test('upgrading an absent private survivor preserves deaths, wounds and loot in the live dedicated room',()=>{
  const host=home(),state=new SharedState(settings)
  state.bind('host',host)
  const guest=home(),[chief,wounded,cautious]=guest.raids.actors.values()
  assert(guest.raids.hurt(chief,200))
  assert(guest.raids.hurt(wounded,26))
  assert(guest.raids.hurt(cautious,7))
  const drop=guest.drops.find(d=>d.id==='drop/'+chief.id)
  assert.equal(guest.transfer(drop,'ammo',2),2)
  const stock=guest.cache[drop.id].ammo
  const leader=host.raids.actors.get(cautious.id)
  assert(host.raids.hurt(leader,32))
  const {shared}=state.checkpoint('host'),old=checkpoint(guest,false).personal
  const initial=wire({shared,old})
  const merged=restoreState(settings,old,shared)
  assert.deepEqual({shared:wire(shared),old:wire(old)},initial)
  assert(!merged.raids.groups[0].members.some(m=>m.id===chief.id))
  assert.equal(merged.raids.groups[0].members.find(m=>m.id===wounded.id).hp,wounded.hp)
  assert.equal(merged.raids.groups[0].members.find(m=>m.id===cautious.id).hp,leader.hp)
  const returning=world({...settings,saved:merged},house())
  state.bind('guest',returning)
  assert.equal(host.raids.actors.get(cautious.id),leader)
  assert.equal(host.raids.actors.get(wounded.id).hp,wounded.hp)
  assert(!host.raids.actors.get(chief.id)?.hp)
  const fresh=state.checkpointGroup()
  assert.equal(fresh.shared.drops.filter(d=>d.id===drop.id).length,1)
  assert.equal(fresh.shared.cache[drop.id].ammo,stock)
  assert(!fresh.shared.raids.groups[0].members.some(m=>m.id===chief.id))
})

test('an older room cannot revive cleared residents or lose the only stored offscreen injury on upgrade',()=>{
  const a=home(),b=home(),state=new SharedState(settings)
  state.bind('host',a)
  const [chief,sentry]=b.raids.actors.values()
  assert(b.raids.hurt(sentry,34))
  b.p=[275,0]
  b.raids.update(1)
  assert(!b.raids.actors.size)
  assert(a.raids.hurt(a.raids.actors.get(chief.id),200))
  const {shared}=state.checkpoint('host'),old=checkpoint(b,false).personal
  const merged=restoreState(settings,old,shared)
  assert.equal(merged.raids.groups[0].members.find(m=>m.id===sentry.id).hp,sentry.hp)
  assert(!merged.raids.groups[0].members.some(m=>m.id===chief.id))
  const live=world({...settings,saved:merged},house())
  state.bind('guest',live)
  assert.equal(a.raids.actors.get(sentry.id).hp,sentry.hp)
  assert.doesNotThrow(()=>state.checkpointGroup())
})

test('a private guest exports suspended household state with observed injuries and deaths, never display poses',()=>{
  const {a,b,send,guest}=relay()
  const [chief,sentry]=a.raids.actors.values()
  const local=b.raids.actors.get(chief.id),fallen=b.raids.actors.get(sentry.id)
  chief.p=[0,-19]
  assert(a.raids.hurt(chief,31))
  assert(a.raids.hurt(sentry,110))
  send()
  assert(b.raids.remote)
  const saved=validateSurvivor(wire(b.snapshot()))
  assert.deepEqual(saved.raids,wire(checkpoint(b,false).personal.raids))
  const copy=soloCopy(b),fresh=copy.raids.actors.get(chief.id)
  assert.equal(fresh.hp,93)
  assert.deepEqual(fresh.p,local.p)
  assert.notDeepEqual(fresh.p,chief.p)
  assert(!copy.raids.actors.has(sentry.id))
  assert.equal(guest.raids.local.actors.get(sentry.id),fallen)
  assert(fallen.hp>0)
  assert.equal(b.raids.actors.get(sentry.id).hp,0)

  const empty=relay(scene)
  guard(empty.a)
  empty.send()
  assert.equal(empty.b.raids.actors.size,1)
  assert(!empty.b.snapshot().raids)
})

test('the relay checks cover both ways, shifts warning times and applies each incoming hit once',()=>{
  const {a,b,host,guest,send,snapshots}=relay()
  a.time=42;b.time=12
  const [chief]=a.raids.actors.values()
  chief.p=[0,-19]
  b.p=[0,-12]
  host.raidNotice({phase:'warn',text:'Stay back',p:[0,-16],y:0,until:47,end:47,since:42})
  send()
  assert(b.raids.remote)
  assert.equal(b.raids.notice.end,17)
  assert.equal(b.raids.notice.since,12)
  const copy=b.raids.actors.get(chief.id)
  b.raids.hurt(copy,50)
  chief.shotAt=a.time
  host.raidShot(chief,12)
  send()
  assert.equal(chief.hp,124)
  assert.equal(b.health,100)
  a.space.open.add('willow/5')
  b.space.open.add('willow/5')
  a.time+=.25;b.time+=.25
  chief.shotAt=a.time
  host.raidShot(chief,12)
  b.raids.hurt(copy,24)
  send()
  assert.equal(chief.hp,100)
  assert.equal(copy.hp,100)
  assert.equal(b.health,88)
  const prior=snapshots.at(-1)
  guest.receive({...prior,seq:prior.seq+1})
  assert.equal(b.health,88)
  a.p=[200,0]
  send()
  assert(!b.raids.remote)
  assert.equal(b.raids.actors.get(chief.id).hp,100)
})

test('fresh visitor poses produce one warning and a safe retreat, then a new challenge on return',()=>{
  const {a,b,advance:run}=relay(),calls=[]
  a.sound=key=>{if(key==='raidWarning')calls.push(a.time)}
  const heard=[]
  b.sound=key=>{if(key==='raidWarning'||key==='raidHostile')heard.push(key)}
  b.p=[0,-11]
  run(12)
  assert.equal(b.raids.notice.phase,'warn')
  assert.equal(calls.length,1)
  const deadline=b.raids.notice.end
  b.p=[0,0]
  run(6)
  assert.equal(b.raids.notice.phase,'safe')
  assert.equal(b.health,100)
  assert(!a.raids.notice)
  b.p=[0,-11]
  run(6)
  assert.equal(b.raids.notice.phase,'warn')
  assert(b.raids.notice.end>deadline)
  assert.equal(calls.length,2)
  run(64)
  assert.deepEqual(heard,['raidWarning','raidWarning','raidHostile'])
  assert.equal(b.raids.notice.phase,'hostile')
  assert(a.space.open.has('willow/5')&&b.space.open.has('willow/5'))
  assert.equal(a.health,100)
  assert(b.health<100&&b.health>0)
})

for(const nearest of ['host','guest'])for(const late of [false,true]){
  test('a private house warns both survivors with the '+nearest+' closest and the other arriving '+(late?'later':'together'),()=>{
    const {a,b,advance}=relay()
    const [first,second]=nearest==='host'?[a,b]:[b,a]
    first.p=[0,-11]
    if(!late)second.p=[0,-10]
    advance(12)
    assert.equal(first.raids.notice?.phase,'warn')
    const deadline=first.raids.notice.end
    if(late){
      assert(!second.raids.notice)
      second.p=[0,-10]
    }
    advance(8)
    assert.equal(second.raids.notice?.phase,'warn')
    assert(Math.abs(second.raids.notice.end-deadline)<.001)
    assert.equal(first.health,100)
    assert.equal(second.health,100)
    advance(30)
    assert.equal(first.raids.notice?.phase,'hostile')
    assert.equal(second.raids.notice?.phase,'hostile')
    first.p=[0,0]
    advance(36)
    assert(second.health<100)
  })
}

test('a malformed private chase cannot consume a correction or leave a wound behind on departure',()=>{
  const {a,b,guest,host,send,snapshots}=relay()
  const [chief]=a.raids.actors.values()
  assert(a.raids.hurt(chief,31))
  event(a)
  host.send=packet=>snapshots.push(wire(packet))
  send()
  const [good]=snapshots,bad=wire(good)
  bad.chase[18]=-20
  guest.receive(bad)
  assert(!guest.seen&&!b.raids.remote)
  guest.receive(good)
  assert.equal(b.raids.actors.get(chief.id).hp,93)
  guest.receive({kind:'snapshot',seq:good.seq+1,raids:[[],null],raidTime:a.time})
  assert(!b.raids.actors.has(chief.id))
  guest.dispose()
  assert.equal(b.raids.actors.get(chief.id).hp,93)
})

test('only the confirmed private attacker receives credit and the leader settles a single bag',()=>{
  const {a,b,guest,send,snapshots}=relay()
  const [chief]=a.raids.actors.values()
  chief.p=[0,-19]
  b.p=[0,-18]
  send()
  assert(b.raids.hurt(b.raids.actors.get(chief.id),180))
  assert(!b.stats.raiders&&!a.stats.raiders)
  send()
  assert.equal(b.stats.raiders,1)
  assert(!a.stats.raiders)
  const source='drop/'+chief.id,mirrored='drop/party/'+chief.id
  const f=b.drops.find(d=>d.id===mirrored)
  assert(f)
  assert.equal(a.cache[source][chief.gun],1)
  assert.equal(b.cache[mirrored][chief.gun],1)
  const count=b.bag.ammo||0,stock=a.cache[source].ammo
  assert(guest.requestLoot(f,'ammo',2,false))
  const kill=snapshots.at(-1)
  send()
  assert.equal(b.bag.ammo,count+2)
  assert.equal(a.cache[source].ammo,stock-2)
  guest.receive({...kill,seq:snapshots.at(-1).seq+1})
  assert.equal(b.stats.raiders,1)
  guest.dispose()
  assert(!b.drops.some(d=>d.id===mirrored))
  assert(!b.raids.actors.get(chief.id)?.hp)
  assert.doesNotThrow(()=>checkpoint(b,false))
})

function splitHouse(){
  const room=relay(),{a,b,send}=room
  const [chief]=a.raids.actors.values(),local=b.raids.actors.get(chief.id)
  a.p=[132,-17];b.p=[0,-18]
  chief.p=local.p=[0,-19]
  send()
  assert(!b.raids.remote)
  const together=()=>{
    a.p=[0,0]
    for(let i=0;i<6;i++)send()
    assert(b.raids.remote)
  }
  return {...room,chief,local,together,drop:'drop/'+chief.id,mirror:'drop/party/'+chief.id}
}

test('a visitor kill across the street stays terminal after a long separation and a blocked confirmation',()=>{
  const {a,b,chief,local,guest,host,send,together,drop,mirror}=splitHouse()
  assert(b.raids.hurt(local,160))
  const seen=b.drops.find(f=>f.id===drop)
  assert.equal(b.transfer(seen,'ammo',3),3)
  const left=b.cache[drop].ammo
  for(let i=0;i<80;i++)send()
  const deliver=host.send
  host.send=()=>false
  a.p=[0,0]
  for(let i=0;i<7;i++)send()
  assert(Object.hasOwn(a.killed,chief.id))
  assert(guest.conditions.size)
  host.send=deliver
  together()
  assert(!guest.conditions.size)
  assert(!a.raids.hurt(chief,190))
  assert.equal(chief.hp,0)
  assert(!a.stats.raiders)
  assert.equal(b.stats.raiders,1)
  assert.equal(b.cache[drop].ammo,left)
  assert(!a.cache[drop]&&!b.cache[mirror])
  const {shared}=checkpoint(a,true),row=checkpoint(b,false).personal
  const back=restoreCheckpoint(settings,row,shared)
  assert.equal(back.cache[drop].ammo,left)
  assert(!back.raids?.groups.some(group=>group.members.some(m=>m.id===chief.id)))
})

for(const infected of [false,true])test('simultaneous house deaths leave one bag and accurate credit · '+(infected?'infected':'visitor'),()=>{
  const {a,b,chief,local,guest,send,together,drop,mirror}=splitHouse()
  const credit=b.stats.raiders=3
  assert(b.raids.hurt(local,240,{infected}))
  assert(a.raids.hurt(chief,240))
  const pending=guest.send
  guest.send=()=>false
  together()
  assert(!b.cache[mirror],'wait for a confirmed owner before exposing a second bag')
  guest.send=pending
  for(let i=0;i<10;i++)send()
  assert.equal(b.stats.raiders,credit)
  assert.equal(a.stats.raiders,1)
  assert(!b.cache[drop]&&!b.drops.some(d=>d.id===drop))
  assert.equal(b.drops.filter(d=>d.id===mirror).length,1)
  assert.equal(b.cache[mirror][chief.gun],1)
  assert.equal(a.cache[drop][chief.gun],1)
  const ammo=b.bag.ammo||0
  assert(guest.requestLoot(b.drops.find(f=>f.id===mirror),'ammo',1,false))
  send()
  assert.equal(b.bag.ammo,ammo+1)
  assert.equal(b.cache[mirror].ammo,a.cache[drop].ammo)
})

test('an unseen house wound survives the reunion, dormant checkpoint and a second separation',()=>{
  const {a,b,chief,local,guest,send,together}=splitHouse()
  assert(b.raids.hurt(local,44,{infected:true}))
  const hp=local.hp
  const deliver=guest.send
  guest.send=()=>false
  together()
  assert.equal(b.raids.actors.get(chief.id).hp,hp)
  const saved=checkpoint(b,false).personal
  assert.equal(saved.raids.groups[0].members.find(m=>m.id===chief.id).hp,hp)
  guest.send=deliver
  for(let i=0;i<8;i++)send()
  assert.equal(chief.hp,hp)
  assert(!guest.conditions.size)
  a.p=[132,-17];send()
  assert(!b.raids.remote)
  assert.equal(b.raids.actors.get(chief.id).hp,hp)
})

test('an environmental defeat on the unobserved surface never credits a survivor or pays twice',()=>{
  const {a,b,chief,local,together,drop,mirror}=splitHouse()
  assert(b.raids.hurt(local,240,{infected:true}))
  together()
  assert(!a.stats.raiders&&!b.stats.raiders)
  assert(Object.hasOwn(a.killed,chief.id))
  assert(!a.cache[drop]&&!b.cache[mirror])
  assert.equal(b.cache[drop][chief.gun],1)
})

test('a host death outlives its visible body and survives a visitor leaving the party',()=>{
  const {a,b,chief,local,guest,together,mirror}=splitHouse()
  assert(a.raids.hurt(chief,220))
  a.time+=33
  a.raids.update(0)
  assert(!a.raids.actors.has(chief.id))
  together()
  assert.equal(b.cache[mirror][chief.gun],1)
  assert(Object.hasOwn(b.killed,chief.id))
  guest.dispose()
  assert(!b.raids.hurt(local,220))
  assert(!b.stats.raiders&&!b.cache[mirror])
  assert.doesNotThrow(()=>checkpoint(b,false))
})

test('a house seen well after a remote reunion accepts only the newest local observation',()=>{
  const {a,b,chief,local,guest,send}=splitHouse()
  assert(b.raids.hurt(local,21))
  assert(b.raids.hurt(local,17))
  const hp=local.hp
  a.p=[175,0];b.p=[176,0]
  for(let i=0;i<80;i++)send()
  assert.equal(chief.hp,124)
  a.p=[0,0];b.p=[0,-18]
  for(let i=0;i<10;i++)send()
  assert.equal(chief.hp,hp)
  assert.equal(b.raids.actors.get(chief.id).hp,hp)
  assert(!guest.conditions.size)
})

test('an unvisited household accepts a wound at a generated post, with no retry stream after retirement',()=>{
  const {a,b,chief,local,guest,together,send,drop}=splitHouse()
  const packets=[],deliver=guest.send
  guest.send=p=>{packets.push(wire(p));return deliver(p)}
  a.raids.forget(a.raids.groups.get(chief.group))
  assert(!a.raids.actors.has(chief.id))
  assert(b.raids.hurt(local,40))
  together()
  assert.equal(a.raids.shared.scars.get(chief.id),84)
  b.p=[0,0]
  send()
  a.raids.scan()
  assert.equal(a.raids.actors.get(chief.id).hp,84)
  a.p=[132,-17];send()
  assert(b.raids.hurt(local,200))
  together()
  assert(b.cache[drop])
  a.time+=33
  a.raids.update(0)
  assert(!a.raids.actors.has(chief.id))
  for(let i=0;i<12;i++)send()
  const n=packets.length
  for(let i=0;i<30;i++)send()
  assert.equal(packets.length,n)
  assert(!guest.conditions.size)
})

test('a delayed acknowledgment for a split wound cannot erase a newer lethal observation',()=>{
  const {a,b,chief,local,guest,host,send,drop}=splitHouse()
  const replies=[],deliver=host.send
  host.send=p=>{replies.push(wire(p))}
  assert(b.raids.hurt(local,18))
  a.p=[0,0]
  send()
  assert.equal(chief.hp,106)
  assert(b.raids.hurt(local,200))
  guest.receive(replies[0])
  assert(!b.raids.actors.get(chief.id)?.hp)
  host.send=deliver
  for(let i=0;i<6;i++)send()
  assert(Object.hasOwn(a.killed,chief.id))
  assert(b.cache[drop]&&!a.cache[drop])
  assert(!guest.conditions.size)
})

test('a stale, malformed or distant report cannot remove a household or a driver',()=>{
  const {a,b,host,send,chief}=splitHouse()
  const driver=guard(a,-1),id=chief.id
  a.p=[0,0]
  send()
  const report=(id,hp,tickets=[1])=>host.receive({kind:'intent',seq:host.seen+1,commands:[['resident',id,hp]],reports:tickets})
  report('raid/unit/0/0',0)
  report(driver.id,0)
  report(id,0,[])
  report(id,-1)
  report(id,2.5)
  assert.equal(chief.hp,124)
  assert.equal(driver.hp,100)
  a.p=[163,0];b.p=[164,0]
  send()
  report(id,0)
  assert.equal(chief.hp,124)
  a.p=[0,0];b.p=[0,-18]
  for(let i=0;i<80;i++)send()
  report(id,0)
  assert.equal(chief.hp,124)
  assert.deepEqual(a.killed,{})
})

test('a guest on a different clock sees the same hazard pulse even on a car-only update',()=>{
  const {a,b,send,snapshots}=relay(scene)
  a.time=64
  b.time=701
  const v=event(a)
  Object.assign(v,{signal:2,signalStart:a.time-.05,signalUntil:a.time+1})
  send()
  const copy=b.traffic.cars.get(v.id)
  assert.equal(blink(copy,b.time),2)
  for(const dt of [.42,.36,1.42]){
    a.time+=dt;b.time+=dt
    v.signalUntil=a.time+1
    v.travel+=dt
    send()
    assert.ok(snapshots.at(-1).chase)
    assert.equal(blink(copy,b.time),blink(v,a.time))
    assert.ok(Math.abs(copy.signalUntil-b.time-1)<.01)
  }
  assert.ok(snapshots.some(p=>p.raids===undefined&&p.chase))
})

test('a congested private getaway claim transfers one vehicle and one driver only after delivery',()=>{
  const {a,b,host,send}=relay(scene)
  a.p=[12,0]
  const v=event(a)
  send()
  const copy=b.traffic.cars.get(v.id)
  assert.equal(copy.steer,v.wheelAngle/.51)
  exchange(b,{id:'local'},{inertia:2,kg:950},{other:copy,arm:0,lever:0,side:0,forward:1},4,0)
  assert(!b.rolling.has(v.id)&&!b.vehicles[v.id])
  approach(b,copy)
  assert(carjack(b,copy))
  const deliver=host.send
  host.send=()=>false
  send()
  assert(a.traffic.cars.has(v.id)&&!a.vehicles[v.id]&&!b.driving)
  host.send=deliver
  send()
  assert.equal(b.driving,v.id)
  assert(!a.vehicles[v.id]&&!a.traffic.cars.has(v.id))
  assert.equal(b.stats.carjacks,1)
  assert(!a.stats.carjacks)
  const driver='driver/'+v.id
  assert.equal(a.raids.actors.get(driver).role,'driver')
  send()
  assert.equal(b.raids.actors.get(driver).role,'driver')
  assert(!b.traffic.cars.has(v.id))
})

test('a driver killed before a pending transfer cannot also be carjacked',()=>{
  const {a,b,send}=relay(scene)
  a.p=[12,0]
  const v=event(a)
  send()
  const copy=b.traffic.cars.get(v.id)
  approach(b,copy)
  assert(carjack(b,copy))
  assert(hitGetaway(b,copy,180))
  send()
  assert(!b.driving&&!b.vehicles[v.id]&&!b.stats.carjacks)
  assert.equal(b.stats.drivers,1)
  assert(!a.stats.drivers)
  assert.equal(a.vehicles[v.id],v)
  assert.equal(a.drops.filter(d=>d.id==='drop/driver/'+v.id).length,1)
})

test('a projected getaway with the same plate cannot change a frozen local drive or its save',()=>{
  const {a,b,guest,send}=relay(street)
  const [v]=a.traffic.cars.values(),own=b.traffic.cars.get(v.id)
  assert(own&&hitGetaway(b,own,12))
  assert(hitGetaway(a,v,40))
  send()
  assert.equal(b.traffic.cars.get(v.id)?.driverHP,60)
  assert.equal(checkpoint(b,false).personal.roadLife.agents[0].getaway.hp,88)
  guest.dispose()
  assert.equal(b.traffic.cars.get(v.id),own)
  assert.equal(own.driverHP,88)
})

test('a confirmed carjack retires the hidden local drive with that plate, including on departure',()=>{
  const {a,b,guest,send}=relay(street)
  const [v]=a.traffic.cars.values()
  v.v=0
  approach(b,v)
  a.p=add(v.p,v.u,-8)
  send()
  assert(carjack(b,b.traffic.cars.get(v.id)))
  send()
  assert.equal(b.driving,v.id)
  guest.dispose()
  assert.equal(b.traffic.cars.size,0)
  assert(!b.traffic.escape)
  assert.equal(checkpoint(b,false).personal.roadLife.agents.length,0)
  assert(b.vehicles[v.id])
})

test('a known dead driver cannot return from a frozen drive or an older private checkpoint',()=>{
  const {a,b,guest,send}=relay(street)
  const [v]=a.traffic.cars.values(),old=checkpoint(b,false).personal
  a.p=b.p=add(v.p,v.u,-8)
  send()
  assert(hitGetaway(a,v,200))
  send()
  guest.dispose()
  assert(Object.hasOwn(b.killed,'driver/'+v.id))
  assert.equal(b.traffic.cars.size,0)
  assert(!b.traffic.escape)
  const {shared}=checkpoint(a,true)
  assert.equal(restoreCheckpoint(docks,old,shared).roadLife.agents.length,0)
  const fresh=street()
  applyShared(fresh,shared)
  assert.equal(fresh.traffic.cars.size,0)
  assert(!fresh.traffic.escape)
})

test('a dense private street keeps the closest guards, driver, horde and stock in one relay message',()=>{
  const {a,b,snapshots,send}=relay(scene),tile=a.space.get(a.p)
  event(a)
  for(let i=0;i<250;i++){
    const id=String(i).padStart(96,'a')
    a.enemies.push(infected(id,[i%21,i%9],a.seedInt))
    if(i<25)tile.doors.push({id,p:[1,1],y:0})
    if(i<16){
      tile.containers.push({id,p:[1,0],y:1,kind:'crate'})
      a.cache[id]=Object.fromEntries(Object.keys(items).slice(0,32).map(k=>[k,9999]))
    }
    if(i<48)guard(a,i).p=[i,-3]
  }
  send()
  const [packet]=snapshots
  assert.equal(packet.actors.length,40)
  assert.equal(packet.doors.length,20)
  assert(packet.stock.length&&packet.chase)
  assert(Buffer.byteLength(JSON.stringify({type:'world',data:packet}))<16384)
  assert(b.raids.remote&&b.raids.actors.has('raid/unit/0/0'))
})

// Dedicated Survival seats start unarmed. Give these two rewind scenes
// exactly the single loaded shot that they exercise.
function armSeat(g){
  assert(!g.testKit&&!g.bag.warden)
  assert(g.give('warden',1)&&g.give('ammo',1))
  g.loaded.warden=1
}

function fire(server,client,p,y,weapon='warden'){
  const tx={},rx={},out=[]
  assert(selectGun(server,weapon))
  client.serverReplica=true
  attachShooting(client,data=>{
    out.push(wire({...data,camYaw:client.camYaw,pitch:client.pitch}))
    return true
  })
  const send=()=>applyFrame(client,wire(makeFrame(server,tx)),rx)
  assert(send())
  const h=client.y+1.37,x=p[0]-client.p[0],z=p[1]-client.p[1],l=Math.hypot(x,y-h,z)
  client.camYaw=Math.atan2(x,-z)
  client.pitch=Math.atan2(h-y,Math.hypot(x,z))
  client.aim={p:client.p.slice(),y:h,axis:[x/l,(y-h)/l,z/l]}
  client.horde.shoot()
  assert.equal(out.length,1)
  return {request:out[0],send}
}

test('a delayed shot uses the ejected driver’s displayed lean even after they recover',()=>{
  for(const high of [true,false]){
    const g=scene(),client=scene()
    g.raids.driverOut({id:'street/6',p:[0,-4.4],u:[1,0]},{p:[0,-6],y:0},'carjack')
    g.raids.update(.18)
    const [a]=g.raids.actors.values()
    const z=a.p[1]-(high?.055:.31)
    g.p=[-7,z]
    const {request,send}=fire(g,client,[a.p[0],z],high?1.59:1.22)
    assert.equal(!!client.shotFX.hit,!high)
    g.time+=.32;g.raids.update(.32)
    assert(action(g,request))
    assert.equal(a.hp===0,!high)
    assert(send())
    assert.equal(client.shots.trace.at(-1).rewindMs,320)
  }
})

test('a delayed hit uses the displayed guard and door, with one server-owned death and drop',()=>{
  const g=home(),client=home(),[chief]=g.raids.actors.values()
  g.p=[0,-12];chief.p=[0,-19]
  g.space.open.add('willow/5')
  const {request,send}=fire(g,client,chief.p,1.22)
  assert(client.shotFX.hit)
  assert.equal(client.raids.actors.get(chief.id).hp,124)
  assert(!client.stats.raiders)
  chief.p=[1.42,-19]
  g.space.open.delete('willow/5')
  g.time+=.18
  assert(action(g,request))
  assert(!action(g,request))
  assert.equal(chief.hp,0)
  assert.deepEqual(chief.p,[1.42,-19])
  assert.equal(g.stats.raiders,1)
  assert(send())
  const receipt=client.shots.trace.at(-1)
  assert.equal(receipt.rewindMs,180)
  assert.equal(receipt.down,1)
  assert.equal(client.drops.filter(d=>d.id==='drop/'+chief.id).length,1)
  assert.deepEqual(client.cache['drop/'+chief.id],g.cache['drop/'+chief.id])
})

test('opening a shared door from a second seat cannot expose a guard to an earlier shot',async t=>{
  const {a,b,engine,inputs,state}=await room(t,house)
  engine.step(.1,inputs);state.sync()
  const [chief]=a.raids.actors.values()
  a.p=[0,-12];b.p=[1,-15];chief.p=[0,-19]
  armSeat(a)
  const client=home(),{request,send}=fire(a,client,chief.p,1.22)
  assert(!client.shotFX.hit)
  const door=b.space.get(b.p).doors.find(f=>f.id==='willow/5')
  assert(useDoor(b,door))
  assert(a.space.open.has(door.id))
  a.time+=.18
  assert(action(a,request))
  assert(send())
  const receipt=client.shots.trace.at(-1)
  assert.equal(receipt.rewindMs,180)
  assert.equal(receipt.reason,'wall')
  assert.equal(chief.hp,124)
  assert(!a.stats.raiders&&!b.stats.raiders)
  assert(a.space.open.has(door.id)&&b.space.open.has(door.id))
})

test('a delayed shot cannot hit the old cabin occupant after a peer has taken the car',async t=>{
  const {a,b,engine,state}=await room(t)
  const v=event(a)
  v.p=[0,-9];a.reindex(false)
  engine.mirrorTraffic(b,a)
  armSeat(a)
  const seat=getawayDriver(v),client=scene(),{request,send}=fire(a,client,seat.p,seat.y)
  assert(client.shotFX.hit)
  approach(b,v)
  assert(carjack(b,v))
  state.sync()
  const person=a.raids.actors.get('driver/'+v.id)
  assert(person&&person.hp===100)
  a.time+=.21
  assert(action(a,request))
  assert(send())
  assert.equal(client.shots.trace.at(-1).down,0)
  assert.equal(person.hp,100)
  assert.equal(b.driving,v.id)
  assert(!a.stats.drivers&&!a.drops.some(d=>d.id==='drop/'+person.id))
})

test('the historical cabin follows a speeding car but never opens another vehicle as a firing lane',()=>{
  for(const blocked of [false,true]){
    const g=scene(),client=scene(),v=event(g)
    Object.assign(v,{p:[0,-9],v:25,pitch:.035,bank:-.04,ride:.05})
    g.reindex(false)
    if(blocked){
      const shield={id:'van',model:0,p:[0,-5],y:0,u:[1,0]}
      g.space.setDynamic([{...v,w:4.3,d:1.8,h:1.65,vehicle:v},{...shield,w:4.8,d:2.1,h:2.6,vehicle:shield}])
    }
    const seat=getawayDriver(v)
    const {request,send}=fire(g,client,seat.p,seat.y)
    assert(client.shotFX.hit)
    assert.equal(client.traffic.cars.get(v.id).driverHP,100)
    v.p=[5,-9]
    g.reindex(false)
    g.time+=.2
    assert(action(g,request))
    assert(send())
    assert.deepEqual(v.p,[5,-9])
    const receipt=client.shots.trace.at(-1)
    assert.equal(receipt.rewindMs,200)
    assert.equal(receipt.down,blocked?0:1)
    if(blocked){
      assert.equal(v.driverHP,100)
      assert(!g.stats.drivers)
      assert.equal(client.shotFX.hit,false)
    }else{
      assert.equal(g.vehicles[v.id],v)
      assert.equal(g.stats.drivers,1)
      assert(!client.traffic.cars.size)
      assert.equal(client.drops.filter(d=>d.id==='drop/driver/'+v.id).length,1)
    }
  }
})

test('a projectile with humans and a getaway in view uses current geometry and no hit rewind',()=>{
  const g=home(),client=home(),[chief]=g.raids.actors.values()
  chief.p=[0,-19]
  g.space.open.add('willow/5')
  const v=event(g)
  v.p=[6,-9]
  g.reindex(false)
  const {request,send}=fire(g,client,chief.p,1.23,'comet')
  assert(action(g,request))
  assert(send())
  assert.equal(g.effects.flying.length,1)
  assert.equal(client.shots.trace.at(-1).rewindMs,0)
  assert.equal(chief.hp,124)
  assert.equal(v.driverHP,100)
})
