import test from 'node:test'
import assert from 'node:assert/strict'
import {world,advance} from './fixture.mjs'
import {controls,readControls,action,keyAction,menuAction,packAction} from '../src/server-actions.js'
import {makeFrame,applyFrame} from '../src/server-frame.js'
import {infected} from '../src/horde.js'
import {makeAnimal} from '../src/habitats.js'

const wire=x=>JSON.parse(JSON.stringify(x))
function start(mode='explore'){
  const g=world({mode})
  g.readyAtSpawn()
  return g
}
test('wire controls carry bounded intentions and omit positions, health and speed',()=>{
  const g=start()
  const data=controls(g,{w:true,shove:true,p:[900,900],health:100,speed:999},false)
  assert.deepEqual(readControls(wire(data)).input,{w:true,shove:true})
  assert.deepEqual(readControls({...data,paused:true}).input,{})
  for(const input of [{w:1},{p:[8,8]},{pad:{steer:500}},{yoke:{x:1,y:1,power:2}},{speed:10}]){
    assert.equal(readControls({...data,input}),null)
  }
  assert.equal(readControls({...data,camYaw:NaN}),null)
  assert.equal(readControls({...data,pitch:4}),null)
  assert.equal(keyAction('Escape'),null)
  assert.equal(menuAction('settings'),null)
  assert.equal(action(g,{cmd:'use',k:'constructor'}),false)
  assert.equal(action(g,{cmd:'build',k:'wall'}),false)
  assert.equal(action(g,{cmd:'pack',kind:'take',k:'wall',source:'drop/camp-kit'}),false)
})

test('take the camping wall once, spend it, replicate collision and remove it',()=>{
  const server=start(),client=start(),tx={},rx={}
  const kit=server.drops.find(d=>d.id==='drop/camp-kit')
  server.p=kit.p.slice()
  assert.equal(action(server,packAction('take','wall',kit)),true)
  assert.equal(action(server,packAction('take','wall',kit)),false)
  assert.equal(action(server,packAction('use','wall')),true)
  assert.equal(action(server,packAction('use','wall')),false)
  const first=wire(makeFrame(server,tx))
  assert.equal(applyFrame(client,first,rx),true)
  const wall=client.structures.find(d=>d.type==='wall')
  assert.ok(wall)
  assert.ok(client.space.solid(wall.p,wall.y,.24,1.7))
  assert.equal(client.bag.wall,undefined)
  server.removeBuild(server.structures.find(d=>d.id===wall.id))
  const next=wire(makeFrame(server,tx))
  assert.equal(applyFrame(client,next,rx),true)
  assert.equal(client.structures.length,0)
  assert.equal(client.bag.wall,1)
  assert.ok(!client.space.solid(wall.p,wall.y,.24,1.7))
  assert.equal(applyFrame(client,first,rx),false)
  assert.equal(client.structures.length,0)
  assert.equal(makeFrame(server,tx).structures,undefined)
})

test('server-owned car starts on clear ground, drives, excludes other drivers and replicates parking',()=>{
  const server=start(),client=start(),tx={},rx={}
  const spawn=menuAction('motors','spawn',{model:5,catalog:true,preview:{scheme:0}})
  assert.ok(action(server,spawn))
  assert.ok(!action(start('survival'),spawn))
  const car=Object.values(server.vehicles)[0]
  server.p=[car.p[0]+1.6,car.p[1]]
  server.camYaw=-Math.PI/2;server.pitch=.15
  action(server,keyAction('KeyE'))
  assert.equal(server.driving,car.id)
  advance(server,2,{w:true})
  server.driverOf=id=>id===car.id?'guest':null
  const packet=wire(makeFrame(server,tx))
  applyFrame(client,packet,rx)
  assert.equal(client.driving,car.id)
  assert.equal(client.driverOf(car.id),'guest')
  assert.deepEqual(client.vehicles[car.id].p,car.p)
  assert.equal(client.vehicles[car.id].fuel,car.fuel)
  client.driving=null
  client.p=[car.p[0]+1.7,car.p[1]]
  assert.equal(client.canReachCar(client.vehicles[car.id]),false)
  car.v=car.lateral=0;car.parked=true
  server.driving=null;server.driverOf=()=>null
  applyFrame(client,wire(makeFrame(server,tx)),rx)
  assert.equal(client.driverOf(car.id),null)
  assert.ok(client.vehicles[car.id].parked)
  assert.ok(client.space.decks.has(car.id))
})

test('loot panel messages are one-shot and stale withdrawals cannot reach a distant boot',()=>{
  const g=start(),client=start(),events=[]
  action(g,{cmd:'spawnCar',model:4})
  const v=Object.values(g.vehicles)[0]
  g.p=[v.p[0]+1.6,v.p[1]]
  g.camYaw=-Math.PI/2;g.pitch=.15
  action(g,keyAction('KeyO'))
  const target='boot/'+v.id
  g.cache[target]={water:1}
  const first=wire(makeFrame(g))
  assert.equal(first.panel?.data.id,target)
  applyFrame(client,first,{panel:(id,data)=>events.push([id,data.id])})
  assert.deepEqual(events,[['loot',target]])
  assert.equal(makeFrame(g).panel,undefined)
  const take=menuAction('take','water',{id:target})
  assert.ok(action(g,take))
  assert.ok(!action(g,take))
  g.p=[34,38]
  g.cache[target]={water:1}
  assert.equal(action(g,take),false)
  assert.equal(g.cache[target].water,1)
})

test('passenger handoff uses the occupied vehicle pose without granting driving or inventory commands',()=>{
  const server=start(),client=start(),tx={},rx={}
  assert.ok(action(server,{cmd:'spawnCar',model:5,scheme:0}))
  const v=Object.values(server.vehicles)[0]
  server.driverOf=id=>id===v.id?'host':null
  server.rideAlong=()=>{
    server.passenger=server.passenger?null:v.id
    server.p=server.passenger?v.p.slice():[v.p[0]+2,v.p[1]]
    return true
  }
  assert.ok(action(server,{cmd:'rideAlong'}))
  assert.equal(action(server,keyAction('KeyE')),false)
  assert.equal(action(server,packAction('drop','water')),false)
  assert.equal(action(server,{cmd:'shift',k:'1'}),false)
  assert.deepEqual(controls(server,{w:true,tap:true,run:true},false).input,{})
  applyFrame(client,wire(makeFrame(server,tx)),rx)
  assert.equal(client.passenger,v.id)
  assert.equal(client.driving,null)
  assert.equal(client.canReachCar(client.vehicles[v.id]),false)
  server.speed=18
  v.p=[5.123456,-19.654321]
  server.p=v.p.slice()
  applyFrame(client,wire(makeFrame(server,tx)),rx)
  assert.deepEqual(client.p,v.p)
  assert.notEqual(client.p,client.vehicles[v.id].p)
  assert.ok(action(server,{cmd:'rideAlong'}))
  applyFrame(client,wire(makeFrame(server,tx)),rx)
  assert.equal(client.passenger,null)
  assert.equal(client.driverOf(v.id),'host')
  assert.ok(Math.abs(client.p[0]-v.p[0]-2)<.001)
})

test('crowds, weather, glazing and nearby drops reconcile within the live frame budget',()=>{
  const server=start('survival'),client=start('survival')
  server.enemies=Array.from({length:180},(_,n)=>infected('street/'+n,[n,4],server.seedInt))
  server.wildlife.animals=[makeAnimal('mountain-hare',[1,2],.1,56)]
  server.brokenPanes['street/market@1']=true
  server.clock=876
  server.health=72
  action(server,packAction('drop','water'))
  const f=wire(makeFrame(server))
  assert.ok(Buffer.byteLength(JSON.stringify(f))<25000)
  assert.equal(f.enemies.length,56)
  applyFrame(client,f)
  assert.equal(client.health,72)
  assert.equal(client.clock,876)
  assert.equal(client.enemies.length,56)
  assert.equal(client.wildlife.animals[0].kind,'mountain-hare')
  assert.equal(client.glassChanges.get('street/market'),1)
  assert.equal(client.drops.at(-1).kind,'dropped')
  assert.equal(client.cache[client.drops.at(-1).id].water,1)
})
