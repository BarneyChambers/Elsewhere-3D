import test from 'node:test'
import assert from 'node:assert/strict'
import {makeFrame,applyFrame} from '../src/server-frame.js'
import {validateFrame} from '../src/frame-contract.js'
import {boarding} from '../src/boarding.js'
import {passengerBoard} from '../src/passenger.js'
import {toggleFlight} from '../src/flight.js'
import {boardAircraft} from '../src/aircraft.js'
import {facing} from '../src/geo.js'
import {infected} from '../src/horde.js'
import {world} from './fixture.mjs'

const wire=f=>JSON.parse(JSON.stringify(f))
function player(){
  const g=world({mode:'explore',nonce:8})
  g.readyAtSpawn()
  const v={id:'estate',type:'car',p:[0,0],y:0,yaw:0,u:facing(0),model:0,v:0,hp:100,fuel:96,modified:true}
  g.vehicles[v.id]=v
  g.reindex()
  return g
}

test('vehicle and actor updates are checked before the frame advances or a live object changes',()=>{
  const server=player(),client=player(),tx={},rx={}
  const first=wire(makeFrame(server,tx))
  assert(applyFrame(client,first,rx))
  const good=wire(makeFrame(server))
  good.seq=2
  const car=good.transport.cars[0].id
  good.transport.cars[0].p[0]+=4
  good.actor.health=73
  const prior=structuredClone(client.vehicles[car]),p=client.p.slice(),health=client.health
  const corrupt=[
    f=>{f.p[0]=Infinity},
    f=>{f.velocity=[0]},
    f=>{f.actor.health=NaN},
    f=>{f.actor.stamina=false},
    f=>{f.actor.crouch='standing'},
    f=>{f.clock=-1},
    f=>{f.pressure=null},
    f=>{f.doors=[['a',false,5]]},
    f=>{f.doors=[['__proto__',false,3]]},
    f=>{f.doors=[['a',false,0,10,.3,-2]]},
    f=>{f.doors=[['a',false,0,NaN,.3,2]]},
    f=>{f.doors=Array(89).fill(['a',false])},
    f=>{f.pack.bag.ammo=-3},
    f=>{f.pack.actionBar[0]={}},
    f=>{f.transport.drivers[car]='missing'},
    f=>{f.flight={origin:f.p,y:10,clock:0,scale:10}},
    f=>{f.transport.driving=f.transport.passenger=car},
    f=>{f.transport.passenger='gone'},
    f=>{f.transport.pilot='missing'},
    f=>{f.transport.cars.push(structuredClone(f.transport.cars[0]))},
    f=>{f.transport.cars[0].p[1]=NaN},
    f=>{f.transport.board={id:car,p:[1]}},
    f=>{f.transport.rideBoard={id:car,path:[null]}},
    f=>{f.transport.driving=car;f.dead=true},
    f=>{f.transport.motion={load:Infinity}},
    f=>{f.transport.motion={input:{pad:{gas:Infinity,steer:0}}}}
  ]
  for(const damage of corrupt){
    const bad=structuredClone(good)
    damage(bad)
    assert.throws(()=>applyFrame(client,bad,rx),/Invalid actor/)
    assert.equal(rx.last,1)
    assert.equal(client.health,health)
    assert.deepEqual(client.p,p)
    assert.deepEqual(client.vehicles[car],prior)
  }
  assert.throws(()=>applyFrame(client,{...good,appearance:'[]'},rx),/appearance/)
  assert.equal(rx.last,1)
  assert.equal(client.health,health)
  assert.deepEqual(client.vehicles[car],prior)
  assert(applyFrame(client,good,rx))
  assert.equal(client.health,73)
  assert.equal(rx.last,2)
  assert(!applyFrame(client,good,rx))
})

test('a future channel or actor field stays isolated while known and optional fields still reconcile',()=>{
  const g=player(),other=player(),tx={},rx={}
  const first=wire(makeFrame(g,tx))
  const seed=other.seed,space=other.space
  Object.assign(first.actor,{health:62,driving:'future seat',seed:'Unrelated',futureHabit:{id:1}})
  Object.assign(first.pack,{clock:-20,space:{},futureAction:'unknown'})
  first.extraChannel={p:[3,2]}
  assert(applyFrame(other,first,rx))
  assert.equal(other.space,space)
  assert.equal(other.seed,seed)
  assert.equal(other.driving,null)
  assert.equal(other.clock,first.clock)
  assert.equal(other.health,62)
  for(const key of ['extraChannel','futureHabit','futureAction'])assert(!Object.hasOwn(other,key))
  const delta=wire(makeFrame(g,tx))
  delete delta.actor.breathPhase
  assert(!delta.pack&&!delta.transport)
  assert.doesNotThrow(()=>validateFrame(delta))
  assert(applyFrame(other,delta,rx))
  assert.equal(other.health,g.health)
})

test('dedicated metro membership survives deltas and snapshots but does not follow a recycled handle',()=>{
  const server=world({mode:'survival'}),client=world({mode:'survival'}),tx={},rx={}
  server.readyAtSpawn()
  client.serverReplica=true
  const below=Object.assign(infected('metro/guard',[2,2],server.seedInt),{metro:'metro',floorY:-16})
  const above=infected('street',[2,2],server.seedInt)
  server.enemies=[below,above]
  const first=wire(makeFrame(server,tx))
  const [enter,street]=first.hordeDelta.enter
  assert.equal(enter[5],true)
  assert.equal(street.length,5)
  assert.equal(first.hordeDelta.rows.length,2*32)
  assert(applyFrame(client,first,rx))
  assert.equal(rx.members.get(enter[0]).metro,true)
  assert(!rx.members.get(street[0]).metro)
  below.hp=12
  const next=wire(makeFrame(server,tx))
  assert.deepEqual(next.hordeDelta.enter,[])
  assert(applyFrame(client,next,rx))
  const saved=client.snapshot().enemies.find(z=>z.id===below.id)
  assert.equal(saved.metro,true)
  assert.equal(saved.floorY,-16)
  assert.equal(saved.hp,12)
  server.enemies=[above,infected('replacement',[3,2],server.seedInt)]
  const last=wire(makeFrame(server,tx))
  assert.equal(last.hordeDelta.enter[0][0],enter[0])
  assert(applyFrame(client,last,rx))
  assert(!rx.members.get(enter[0]).metro)
})

test('a rejected infected update leaves both the old actor and its handle available for retry',()=>{
  const server=player(),client=player(),tx={},rx={}
  server.enemies=[infected('first',[2,2],server.seedInt)]
  assert(applyFrame(client,wire(makeFrame(server,tx)),rx))
  const prior=client.enemies[0],p=prior.p.slice()
  server.enemies=[infected('next',[3,2],server.seedInt)]
  const next=wire(makeFrame(server,tx))
  const {enter,remove}=next.hordeDelta
  assert.equal(enter[0][0],remove[0])
  for(const corrupt of [
    d=>{d.enter.push(d.enter[0])},
    d=>{d.enter[0][2]='not an outfit'},
    d=>{d.enter[0][3]=['pack']},
    d=>{d.enter[0][4]={}},
    d=>{d.enter[0].push('true')},
    d=>{d.enter[0].push(true,1)},
    d=>{d.rows='-'.repeat(32)},
    d=>{d.remove.push(65535)},
    d=>{d.count++},
    d=>{d.rows=''},
    d=>{d.rows='AAAA'},
    d=>{
      const row=Buffer.from(d.rows,'base64')
      row[22]=201
      d.rows=row.toString('base64')
    },
    d=>{
      const row=Buffer.from(d.rows,'base64')
      row.writeFloatBE(NaN,12)
      d.rows=row.toString('base64')
    }
  ]){
    const bad=structuredClone(next)
    corrupt(bad.hordeDelta)
    assert.throws(()=>applyFrame(client,bad,rx),/infected/)
    assert.equal(rx.last,1)
    assert.equal(client.enemies[0],prior)
    assert.equal(rx.members.get(remove[0]),prior)
    assert.deepEqual(prior.p,p)
  }
  assert(applyFrame(client,next,rx))
  assert.equal(client.enemies.length,1)
  assert.equal(client.enemies[0].id,'next')
})

test('a second live handle cannot adopt the identity of a retained actor',()=>{
  const server=player(),client=player(),tx={},rx={}
  server.enemies=[infected('first',[2,2],server.seedInt)]
  assert(applyFrame(client,wire(makeFrame(server,tx)),rx))
  server.enemies.push(infected('second',[2,3],server.seedInt))
  const next=wire(makeFrame(server,tx)),bad=structuredClone(next)
  bad.hordeDelta.enter[0][1]='first'
  assert.throws(()=>applyFrame(client,bad,rx),/infected/)
  assert.equal(rx.last,1)
  assert.deepEqual(client.enemies.map(a=>a.id),['first'])
  assert(applyFrame(client,next,rx))
  assert.deepEqual(client.enemies.map(a=>a.id),['first','second'])
})

test('a car exit, passenger delay, interrupted exit and noclip all reconcile on the first update',()=>{
  const g=player(),client=player(),tx={},rx={}
  const send=()=>assert(applyFrame(client,wire(makeFrame(g,tx)),rx))
  const v=g.vehicles.estate
  g.p=[-1.66,0]
  g.board=boarding(g,v)
  assert(g.board)
  g.driving=v.id
  send()
  assert.equal(client.board.id,v.id)
  g.driving=null;g.board=boarding(g,v,true)
  send()
  assert(client.board.exit&&!client.driving)
  g.board=null
  g.rideBoard=passengerBoard(g,v,false,{side:-1,elapsed:.25,duration:1,travel:.2})
  assert(g.rideBoard&&g.rideBoard.elapsed<0)
  g.passenger=v.id
  send()
  assert(client.rideBoard.elapsed<0)
  assert.equal(client.passenger,v.id)
  g.passenger=null
  g.rideBoard=passengerBoard(g,v,true)
  send()
  assert(client.rideBoard.exit)
  toggleFlight(g)
  send()
  assert(client.flight&&!client.rideBoard)
  g.flight=null
  send()
  assert.equal(client.flight,null)
})

test('the local exit and pilot are retained when there are more nearby vehicles than slots',()=>{
  const g=player(),v=g.vehicles.estate
  g.p=[-1.66,0]
  g.board=boarding(g,v,true)
  for(let i=0;i<55;i++){
    const id='fleet/'+i
    g.vehicles[id]={...v,id,p:g.p.slice()}
  }
  const exit=wire(makeFrame(g))
  assert.equal(exit.transport.cars.length,48)
  assert(exit.transport.cars.some(c=>c.id===v.id))
  validateFrame(exit)
  g.board=null
  for(let n=0;n<10;n++){
    const id='jet/'+n
    g.planes.set(id,{id,p:[0,0],type:'lark',paint:0,yaw:0,y:0,u:facing(0),modified:true,v:0,
      pitch:0,bank:0,climb:0,throttle:0})
  }
  const plane=g.planes.get('jet/9')
  boardAircraft(g,plane)
  const f=wire(makeFrame(g)),client=player()
  assert.equal(f.transport.planes.length,8)
  assert(applyFrame(client,f))
  assert.equal(client.pilot.id,plane.id)
})

test('an overloaded vehicle page keeps the driver and never deletes unconfirmed parked cars',()=>{
  const g=player(),client=player(),v=g.vehicles.estate
  const id='explore/car/retained'
  client.vehicles[id]={...v,id,p:[10,9]}
  g.vehicles[id]={...v,id,p:[10,9],history:'x'.repeat(76000)}
  g.driving=v.id
  const f=wire(makeFrame(g))
  assert(f.transport.partial)
  assert.equal(f.transport.cars.length,1)
  assert(applyFrame(client,f))
  assert.equal(client.driving,v.id)
  assert(client.vehicles[id])
})
