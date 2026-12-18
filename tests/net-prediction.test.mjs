import test from 'node:test'
import assert from 'node:assert/strict'
import {world,input,flat} from './fixture.mjs'
import {makeFrame,applyFrame} from '../src/server-frame.js'
import {workshopTrailer} from '../src/tow.js'
import {hitch,socket} from '../src/caravan.js'
import {dist,facing} from '../src/geo.js'
import {PeerMotion,pose} from '../src/peer-motion.js'
import {driveState} from '../src/vehicle-replay.js'
import {buildOrder,orderVehicle} from '../src/coach/catalogue.js'
import {rideCandidate} from '../src/passenger-motion.js'

test('a delayed stationary snapshot cannot undo 150ms of newer movement or turn the camera',()=>{
  const server=world({mode:'explore'}),g=world({mode:'explore'})
  g.serverReplica=true
  g.readyAtSpawn()
  server.readyAtSpawn()
  const tx={},rx={ack:0}
  applyFrame(g,makeFrame(server,tx),rx)
  g.camYaw=1.27
  for(let i=0;i<9;i++){
    const keys={...input,w:true}
    rx.prediction?.record(g,keys,1/60,i+1)
    g.update(1/60,keys)
  }
  const predicted=g.p.slice(),speed=g.speed
  assert.ok(speed>1)
  applyFrame(g,makeFrame(server,tx),rx)
  assert.equal(g.camYaw,1.27)
  assert.ok(Math.hypot(g.p[0]-predicted[0],g.p[1]-predicted[1])<.03)
  assert.ok(Math.abs(g.speed-speed)<.1)
})

const dt=1/60
function scene({speed=12,wall=false,other=false,approach,trailer=false}={}){
  const walls=wall?[{a:[-9,-4],b:[9,-4],y:0,r:.074,h:2.4}]:[]
  const game=()=>{
    const g=world({mode:'explore',testKit:false},flat(0,0,structuredClone(walls)))
    g.readyAtSpawn()
    const car={id:'estate',type:'car',p:[0,0],y:0,yaw:0,u:facing(0),model:0,v:speed,hp:100,fuel:96,modified:true}
    g.vehicles.estate=car
    if(other)g.vehicles.other={...car,id:'other',p:[0,-6],v:0}
    if(approach){
      g.vehicles.other={...car,id:'other',p:[0,-8],v:-approach,lateral:0,spin:0}
      g.driverOf=id=>id==='other'?'guest':'host'
    }
    g.driving=car.id
    g.p=[0,0];g.y=g.camYaw=g.yaw=0
    g.reindex()
    if(trailer)workshopTrailer(g,car,'tour')
    return g
  }
  const server=game(),client=game(),reference=game(),tx={},rx={ack:0}
  const frame=()=>JSON.parse(JSON.stringify(makeFrame(server,tx)))
  client.serverReplica=true
  applyFrame(client,frame(),rx)
  const simulate=(keys,seq,ack=0)=>{
    const state={...input,...keys}
    rx.prediction.record(client,state,dt,seq)
    client.time+=dt
    client.motor(state,dt)
    rx.prediction.finish(client)
    if(ack<dt){
      reference.time+=dt-ack
      reference.motor({...input,...keys},dt-ack)
    }
  }
  return {server,client,reference,frame,rx,simulate}
}
function samePose(client,reference){
  const v=client.vehicles.estate,r=reference.vehicles.estate
  assert(dist(client.p,reference.p)<1e-8)
  assert(dist(v.p,r.p)<1e-8)
  for(const k of ['v','y','yaw','lateral','spin','heaveSpeed','springY','pitch','bank','steer','wheelAngle']){
    assert(Math.abs(v[k]-r[k])<1e-8,k+' '+v[k]+' vs '+r[k])
  }
  for(const key of ['flex','supported','wheelPhases']){
    assert.equal(v[key].length,r[key].length)
    assert(v[key].every((n,i)=>Math.abs(n-r[key][i])<1e-9),key)
  }
  assert(dist(client.velocity,reference.velocity)<1e-9)
  assert(Math.abs(client.speed-reference.speed)<1e-9)
}

test('vehicle reconciliation replays only the unacknowledged fraction against the last complete snapshot',()=>{
  const {client,reference,frame,rx,simulate}=scene()
  const f=frame()
  assert(!f.transport)
  client.vehicles.estate.v=28
  const pad={gas:.8,steer:-.6}
  for(let i=0;i<12;i++)simulate({pad},i<4?1:i<8?2:3,i<5?dt:i===5?dt*.5:0)
  pad.gas=-1;pad.steer=1
  client.camYaw=2.15;client.pitch=-.17
  const driven=client.stats.driven
  rx.ack=2;rx.held=dt*1.5
  applyFrame(client,f,rx)
  samePose(client,reference)
  assert.equal(client.stats.driven,driven)
  assert.equal(client.camYaw,2.15)
  assert.equal(client.pitch,-.17)
  applyFrame(client,frame(),rx)
  samePose(client,reference)
})

for(const obstacle of ['wall','other'])test('replayed '+obstacle+' contact uses real impulses without duplicate damage, noise or loose bodies',()=>{
  const {client,reference,frame,rx,simulate}=scene({speed:18,[obstacle]:true})
  client.vehicles.estate.v=0
  const other=structuredClone(client.vehicles.other)
  for(let i=0;i<15;i++)simulate({w:true},1)
  assert(reference.carImpact)
  client.sound=()=>assert.fail('duplicated crash audio')
  client.horde.hear=()=>assert.fail('duplicated world noise')
  client.message=()=>assert.fail('duplicated contact notice')
  applyFrame(client,frame(),rx)
  samePose(client,reference)
  assert.equal(client.vehicles.estate.hp,100)
  assert.equal(client.vehicles.estate.dents,undefined)
  assert.deepEqual(client.vehicles.other,other)
  assert.equal(client.rolling.size,0)
  assert.equal(client.space.decks.get('estate').v,client.vehicles.estate)
  for(const s of client.space.dynamic)assert(Number.isFinite(s.a[0]+s.b[1]))
})

test('a trailer follows replayed steering, axle and suspension and stops replay after leaving the driver seat',()=>{
  const {client,server,reference,frame,rx,simulate}=scene({trailer:true})
  client.vehicles.estate.v=2
  for(let i=0;i<19;i++)simulate({w:true,d:true},1)
  applyFrame(client,frame(),rx)
  samePose(client,reference)
  const v=client.vehicles.estate,t=client.caravans[v.tow],r=reference.caravans[v.tow]
  assert(dist(hitch(v),socket(t))<1e-8)
  for(const k of ['v','yaw','angleRate','pitch','bank','heaveSpeed','bend'])assert.equal(t[k],r[k],k)
  assert.deepEqual(t.p,r.p)
  server.driving=null
  server.p=[2,0]
  applyFrame(client,frame(),rx)
  assert.equal(client.driving,null)
  assert.deepEqual(client.p,server.p)
  assert.equal(rx.prediction.steps.length,0)
})

test('a newly authoritative barricade corrects a clear local road before the pending drive is replayed',()=>{
  const {client,reference,server,frame,rx,simulate}=scene({speed:21})
  for(const g of [reference,server]){
    g.structures.push({id:'barrier',type:'wall',p:[0,-4],u:[1,0],w:4,d:.18,h:2,y:0,hp:90})
    g.reindex()
  }
  for(let i=0;i<18;i++)simulate({w:true},1)
  assert(client.p[1]<-4)
  assert(reference.carImpact)
  applyFrame(client,frame(),rx)
  samePose(client,reference)
  assert.equal(client.structures[0].hp,90)
  assert(client.p[1]>-2.1)
})

test('a speculative parked-car impact stays private and immediate feedback plays once',()=>{
  const {client,reference,frame,rx,simulate}=scene({speed:19,other:true})
  const remote=structuredClone(client.vehicles.other),sounds=[]
  client.sound=name=>sounds.push(name)
  for(let i=0;i<18;i++)simulate({w:true},1)
  assert.equal(sounds.filter(s=>s==='crash').length,1)
  assert.deepEqual(client.vehicles.other,remote)
  assert.equal(client.rolling.size,0)
  assert.equal(client.vehicles.estate.hp,100)
  assert.equal(client.vehicles.estate.fuel,96)
  applyFrame(client,frame(),rx)
  samePose(client,reference)
  assert.equal(sounds.filter(s=>s==='crash').length,1)
  assert.deepEqual(client.vehicles.other,remote)
})

test('an oncoming driven car closes the gap during replay and exchanges momentum without moving the observer copy',()=>{
  const {client,reference,frame,rx,simulate}=scene({speed:3,approach:16})
  const remote=structuredClone(client.vehicles.other)
  const other=reference.vehicles.other
  for(let i=0;i<15;i++){
    other.p=[other.p[0]+other.u[0]*other.v*dt,other.p[1]+other.u[1]*other.v*dt]
    reference.space.reposition(other)
    simulate({},1)
  }
  assert(reference.carImpact)
  assert(reference.vehicles.estate.v<0)
  assert(other.v>-16)
  applyFrame(client,frame(),rx)
  samePose(client,reference)
  assert.deepEqual(client.vehicles.other,remote)
  assert.equal(client.driverOf('other'),'guest')
})

test('a projected breakable fence absorbs impact energy without altering terrain or a save',()=>{
  const {client,reference,frame,rx,simulate}=scene({speed:19})
  for(const g of [client,reference]){
    const d=g.space.get([0,0])
    const rail={a:[-2,-4],b:[2,-4],span:['rail'],r:.055,y:0,h:.94}
    d.solids.push(rail)
    g.space.index(d,[rail])
  }
  for(let i=0;i<18;i++)simulate({w:true},1)
  assert.equal(reference.breaks.size,1)
  assert.equal(client.breaks.size,0)
  applyFrame(client,frame(),rx)
  samePose(client,reference)
  assert(!client.space.get([0,0]).solids[0].snapped)
  assert.equal(client.breaks.size,0)
})

function passengerScene(options){
  const {server:driver,client}=scene(options)
  const rider=Object.assign(Object.create(driver),{driving:null,passenger:'estate'})
  const keys={...input,w:true,d:true,chat:'never forward this'}
  const tx={},rx={},motion=new PeerMotion()
  driver.cache['boot/estate']={water:11}
  const trailer=driver.vehicles.estate.tow
  if(trailer)driver.cache[trailer]={water:16}
  const send=()=>{
    const state=driveState(driver,keys)
    const batch={drivers:new Map([['estate','guest2']]),cabins:new Map([['estate',state]])}
    const f=JSON.parse(JSON.stringify(makeFrame(rider,tx,batch)))
    assert(!JSON.stringify(f.transport?.motion||{}).includes('water'))
    assert(!JSON.stringify(f.transport?.motion||{}).includes('chat'))
    applyFrame(client,f,rx)
    assert.equal(client.passenger,'estate')
    const sample={role:'guest2',seq:f.seq,...pose(driver,false,true)}
    motion.add(sample,1000+sample.stamp)
  }
  send()
  const sample=ms=>{
    const peer=motion.sample(1000+motion.delay+ms)
    assert(rx.prediction.rider.follow(client,peer,motion))
    return peer
  }
  return {client,driver,rx,motion,keys,sample,send}
}

test('a passenger replays the driver’s loaded chassis into contact, ignores local controls and stops after 90 ms',()=>{
  const {client,driver,rx,motion,keys,sample}=passengerScene({speed:30,wall:true})
  client.camYaw=1.25
  client.sound=()=>assert.fail('passenger replay played a second sound')
  for(let i=0;i<5;i++){
    rx.prediction.record(client,{s:true,a:true,jump:true},dt,i)
    driver.time+=dt;driver.motor(keys,dt)
  }
  const peer=sample(5000/60)
  assert(driver.carImpact)
  samePose(client,driver)
  assert.deepEqual(peer.p,client.p)
  assert.equal(peer.car.ride,client.vehicles.estate.ride)
  assert.equal(client.camYaw,1.25)
  assert.equal(rx.prediction.steps.length,0)
  assert.equal(client.vehicles.estate.hp,100)
  const stopped=sample(450)
  assert.equal(stopped.speed,0)
  assert.equal(client.speed,0)
  assert.deepEqual(client.velocity,[0,0])
  assert(!rx.prediction.rider.follow(client,{...peer,role:'host'},motion))
})

test('the passenger camera, car and loaded drawbar share the driver’s interpolated and extrapolated timeline',()=>{
  const {client,driver,keys,sample,send}=passengerScene({speed:15,trailer:true})
  for(let i=0;i<6;i++){driver.time+=dt;driver.motor(keys,dt)}
  send()
  const mid=sample(50),car=client.vehicles.estate,t=client.caravans[car.tow]
  assert(dist(car.p,mid.p)<1e-9)
  assert(dist(client.p,mid.p)<1e-9)
  assert(dist(hitch(car),socket(t))<1e-8)
  assert.equal(car.pitch,mid.car.pitch)
  assert.equal(car.bank,mid.car.bank)
  assert(Math.abs(car.p[1]-driver.p[1])>.5)
  for(let i=0;i<3;i++){driver.time+=dt;driver.motor(keys,dt)}
  const lead=sample(150)
  samePose(client,driver)
  assert.deepEqual(client.p,lead.p)
  assert(dist(hitch(car),socket(t))<1e-8)
  assert(dist(t.p,driver.caravans[car.tow].p)<1e-8)
  assert(Math.abs(t.ride-driver.caravans[car.tow].ride)<1e-9)
})

test('the ride offer finds a stopped driver behind a nearer pedestrian and disappears when the seat is taken',()=>{
  const {server,client}=scene({speed:0})
  server.driving=null;server.p=[2.2,0]
  server.driverOf=id=>id==='estate'?'guest2':null
  applyFrame(client,makeFrame(server),{})
  const driver={role:'guest2',car:{id:'estate'},name:'Driver'}
  const peers=[{role:'host',name:'On foot'},driver]
  assert.equal(rideCandidate(client,peers),driver)
  driver.car.trim={occupied:true}
  assert.equal(rideCandidate(client,peers),null)
  delete driver.car.trim
  assert.equal(rideCandidate(client,[...peers,{role:'guest3',passenger:'estate'}]),null)
  client.vehicles.estate.v=3
  assert.equal(rideCandidate(client,peers),null)
  client.vehicles.estate.v=0
  client.p=[8,0]
  assert.equal(rideCandidate(client,peers),null)
})

for(const key of ['citybike','sidecar'])test('replay preserves the '+key+' transmission, tilt and occupied mass',()=>{
  const server=world({mode:'explore'}),client=world({mode:'explore'})
  const v={...orderVehicle(buildOrder('10',key)),type:'car',p:[0,0],u:facing(0),y:0,yaw:0,v:4,hp:100,fuel:96,modified:true}
  server.vehicles[v.id]=v
  server.driving=v.id
  server.passengerOf=id=>id===v.id&&key==='sidecar'?'guest':null
  server.cache['boot/'+v.id]={water:5}
  server.reindex()
  const tx={},rx={ack:0},frame=()=>JSON.parse(JSON.stringify(makeFrame(server,tx)))
  client.serverReplica=true
  applyFrame(client,frame(),rx)
  const before=frame()
  for(let i=0;i<16;i++){
    const keys={...input,w:true,d:true,run:i>6}
    rx.prediction.record(client,keys,dt,i+1)
    server.time+=dt;server.motor(keys,dt)
    client.time+=dt;client.motor(keys,dt)
    rx.prediction.finish(client)
  }
  applyFrame(client,before,rx)
  const projected=client.vehicles[v.id]
  assert(dist(projected.p,v.p)<1e-8)
  for(const k of ['v','yaw','pitch','bank','lean','travel','rpm'])assert(Math.abs(projected[k]-v[k])<1e-8,k)
  assert.equal(projected.fuel,96)
})
