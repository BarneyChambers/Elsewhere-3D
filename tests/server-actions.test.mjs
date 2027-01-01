import test from 'node:test'
import assert from 'node:assert/strict'
import {world,advance} from './fixture.mjs'
import {controls,readControls,action,keyAction,menuAction,packAction} from '../src/server-actions.js'
import {takeNearby,vicinity} from '../src/vicinity.js'
import {packing,placeStack} from '../src/packing.js'
import {makeFrame,encodeFrame,applyFrame,refreshAfterAction} from '../src/server-frame.js'
import {recoverable} from '../src/wardrobe/ratings.js'
import {infected} from '../src/horde.js'
import {makeAnimal} from '../src/habitats.js'
import {finishCare} from '../src/livestock.js'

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

test('holding breath sends only Shift and aim, with costs, recovery and sway controlled by the server',()=>{
  const client=start(),server=start(),rx={},tx={}
  client.focus=client.firstPerson=true
  const claimed={holdingBreath:true,breathLeft:8,breathRecover:0,breathPhase:0,breathAmount:1,breathLock:false,energy:100}
  const message=wire(controls(client,{run:true,...claimed},false))
  assert.deepEqual(readControls(message).input,{run:true,focus:true,firstPerson:true})
  assert.deepEqual(readControls({...message,paused:true}).input,{})
  for(const [key,value] of Object.entries(claimed)){
    assert.equal(readControls({...message,input:{...message.input,[key]:value}}),null)
    assert(!Object.hasOwn(readControls({...message,[key]:value}),key))
  }
  const first={holdingBreath:true,breathLeft:2.183,breathRecover:0,breathPhase:6.277,breathAmount:.983,breathLock:false,energy:74.115}
  Object.assign(server,first)
  const active=wire(makeFrame(server,tx))
  assert(applyFrame(client,active,rx))
  const verify=state=>{
    for(const [key,value] of Object.entries(state))assert.equal(client[key],value,key)
  }
  verify(first)
  const exhausted={holdingBreath:false,breathLeft:0,breathRecover:2.1,breathPhase:.013,breathAmount:.121,breathLock:true,energy:70}
  Object.assign(server,exhausted)
  const next=wire(makeFrame(server,tx))
  assert(!next.pack)
  assert(applyFrame(client,next,rx))
  verify(exhausted)
  assert(!applyFrame(client,active,rx))
  verify(exhausted)
  // The next authoritative sample must correct even an unchanged value.
  Object.assign(client,claimed)
  assert(applyFrame(client,wire(makeFrame(server,tx)),rx))
  verify(exhausted)
})

test('a dedicated inventory frame keeps an arranged stack in the last expedition slot',()=>{
  const server=start('survival'),client=start('survival')
  for(const id of ['jacket','cargo','ruck']){
    assert.ok(server.give(id))
    assert.ok(server.use(id))
  }
  const {order,limit}=packing(server)
  assert.equal(limit,540)
  const from=order.indexOf('water')
  assert.ok(placeStack(server,'water',539,from))
  assert.ok(applyFrame(client,JSON.parse(encodeFrame(server,{}).raw),{}))
  const received=packing(client)
  assert.equal(received.limit,540)
  assert.equal(received.order[539],'water')
  assert.equal(received.order[from],null)
  assert.deepEqual(client.bag,server.bag)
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

test('a visible pile beyond reach keeps its fabric on export and a pending shell cannot reroll',()=>{
  const g=start('survival'),client=start('survival')
  client.serverReplica=true
  const pos=[g.p[0],g.p[1]+8]
  const pile=g.addDrop(pos,'dropped',null,{found_jeans:1})
  const other=g.addDrop(pos,'dropped',null,{water:1})
  g.storedFabrics[pile.id]={found_jeans:{color:0x335599,pattern:'plain'}}
  assert(applyFrame(client,makeFrame(g)))
  const copy=client.snapshot()
  assert.deepEqual(copy.cache[pile.id],{found_jeans:1})
  assert.deepEqual(copy.storedFabrics[pile.id],g.storedFabrics[pile.id])
  assert.deepEqual(copy.cache[other.id],{})
  assert(!Object.hasOwn(client.cache,other.id))
})

test('a camp full of clothes sends the open crate first and delivers complete nearby rows within budget',()=>{
  const g=start('survival'),client=start('survival'),tx={},rx={}
  const cuts=[...recoverable.values()].slice(0,42)
  client.serverReplica=true
  g.p=[0,0]
  for(let i=0;i<8;i++){
    g.camYaw=i*Math.PI/4
    assert(g.build('stash'))
    const {id}=g.structures.at(-1)
    g.cache[id]=Object.fromEntries(cuts.map(c=>[c.id,1]))
    g.storedFabrics[id]=Object.fromEntries(cuts.map(c=>[c.id,{color:0x4f6655+i,pattern:'plain'}]))
  }
  const source=g.structures.at(-1)
  action(g,{cmd:'pack',kind:'bind',k:'water',index:0})
  g.openLoot(source)
  const receive=()=>{
    const frame=JSON.parse(encodeFrame(g,tx).raw)
    if(frame.stock){
      assert(Buffer.byteLength(JSON.stringify(frame.stock))<=22000)
      for(const [id,bag,,,,,fabric] of frame.stock){
        assert.deepEqual(bag,g.cache[id])
        assert.deepEqual(fabric,g.storedFabrics[id])
      }
    }
    assert(applyFrame(client,frame,rx))
    return frame
  }
  const first=receive()
  assert.equal(first.panel.data.id,source.id)
  assert.equal(first.stock[0][0],source.id)
  assert(first.stock.length<8)
  assert.deepEqual(client.cache[source.id],g.cache[source.id])
  const pending=vicinity(client).filter(({f})=>!Object.hasOwn(client.cache,f.id)&&f.type==='stash')
  assert(pending.length)
  for(const {bag} of pending)assert.deepEqual(bag,{})
  assert.deepEqual(client.peekLoot({id:'drop/1',kind:'crate'}),{})
  refreshAfterAction(tx,{cmd:'pack',kind:'bind',k:'water',index:0})
  const rest=receive().stock
  assert.equal(first.stock.length+rest.length,8)
  for(const {id} of g.structures){
    assert.deepEqual(client.cache[id],g.cache[id])
    assert.deepEqual(client.storedFabrics[id],g.storedFabrics[id])
  }
  assert(!receive().stock,'do not retransmit unchanged pages on movement')
  const id=cuts[0].id
  g.storedFabrics[source.id][id].color++
  assert.deepEqual(receive().stock.map(([key])=>key),[source.id])
  assert.deepEqual(client.storedFabrics[source.id],g.storedFabrics[source.id])
  // The predicted take succeeds locally, but the server has moved
  // outside interaction range. Its rejection must restore both stores.
  const target=g.structures[0].id
  const take={cmd:'pack',kind:'take',source:target,k:id,one:true}
  assert.equal(takeNearby(client,target,id,1),1)
  g.p=[0,.85]
  assert.equal(action(g,take),false)
  refreshAfterAction(tx,take)
  assert.deepEqual(receive().stock.map(([key])=>key),[target])
  assert.equal(client.bag[id],g.bag[id])
  assert.deepEqual(client.cache[target],g.cache[target])
  assert.deepEqual(client.storedFabrics[target],g.storedFabrics[target])
  for(const cmd of ['take','stow','all']){
    client.cache[target]={}
    refreshAfterAction(tx,{cmd,source:target})
    assert.deepEqual(receive().stock.map(([key])=>key),[target])
    assert.deepEqual(client.cache[target],g.cache[target])
  }
  client.cache[rest[0][0]]={}
  while(tx.seq<18)receive()
  assert.deepEqual(client.cache[rest[0][0]],g.cache[rest[0][0]])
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
  assert.equal(f.hordeDelta.count,93)
  applyFrame(client,f)
  assert.equal(client.health,72)
  assert.equal(client.clock,876)
  assert.equal(client.enemies.length,93)
  assert.equal(client.wildlife.animals[0].kind,'mountain-hare')
  assert.equal(client.glassChanges.get('street/market'),1)
  assert.equal(client.drops.at(-1).kind,'dropped')
  assert.equal(client.cache[client.drops.at(-1).id].water,1)
})

test('companion motion and departure reconcile while skipped frames preserve the last pose',()=>{
  const server=start(),client=start(),tx={},rx={}
  const send=()=>applyFrame(client,wire(makeFrame(server,tx)),rx)
  server.partner={id:'crew/25',p:[3,2],trail:[{p:[2,1]}],joined:true}
  send()
  assert.deepEqual(client.partner?.p,[3,2])
  assert.deepEqual(client.partner.trail,[])
  server.partner.p=[3,4]
  send()
  assert.deepEqual(client.partner.p,[3,4])
  server.partner=null
  send()
  assert.deepEqual(client.partner.p,[3,4])
  send()
  assert.equal(client.partner,null)
})

test('street frames interpolate, then transfer a recovered car to a single persistent deck',()=>{
  const server=start(),client=start(),tx={},rx={}
  const pose={p:[...server.p],u:[0,1],y:server.y,yaw:0,v:3,travel:4}
  const car={...pose,id:'street/70',type:'car',traffic:true,model:1,variant:11,gear:1,hp:100,fuel:35,wheelAngle:.1}
  server.traffic.cars.set(car.id,car)
  server.traffic.people.set('street/71',{...pose,id:'street/71',walk:true,seed:123})
  const send=()=>applyFrame(client,wire(makeFrame(server,tx)),rx)
  send()
  const copy=client.traffic.cars.get(car.id)
  assert.equal(copy.variant,11)
  assert.equal(client.traffic.people.get('street/71').seed,123)
  const x=copy.p[0]
  car.p=[x+1,car.p[1]]
  server.traffic.people.clear()
  send()
  assert.equal(client.traffic.cars.get(car.id),copy)
  client.traffic.advanceReplica(.05)
  assert.ok(Math.abs(client.traffic.pose(copy).p[0]-x-.5)<.001)
  assert.equal(client.traffic.people.size,0)
  server.traffic.recover(server,car,'collision')
  send()
  assert.ok(!client.traffic.cars.has(car.id))
  assert.equal(client.vehicles[car.id].incident,'collision')
  assert.equal(client.space.decks.get(car.id).v,client.vehicles[car.id])
})

test('journal actions spend real materials and reconcile garment care, study, shelter release and glazing',()=>{
  const g=start('survival'),client=start('survival'),tx={},rx={}
  g.bag={bedroll:1,boots:1,book:1,soap:2,water:2}
  g.garments.boots={wet:0,dirt:80,wear:12}
  assert.ok(action(g,menuAction('trade','read/pottery')))
  assert.ok(!action(g,menuAction('trade','read/pottery')))
  assert.ok(action(g,menuAction('garment','wash/boots')))
  assert.ok(action(g,menuAction('use','bedroll')))
  assert.ok(action(g,menuAction('shelter','claim')))
  g.brokenPanes['house@1']=true
  applyFrame(client,wire(makeFrame(g,tx)),rx)
  assert.equal(client.garments.boots.dirt,0)
  assert.equal(client.bag.soap,1)
  assert.deepEqual(client.tradeskills.known,['pottery'])
  assert.equal(client.shelter[0].id,g.structures[0].id)
  assert.ok(action(g,menuAction('shelter','release/0')))
  delete g.brokenPanes['house@1']
  applyFrame(client,wire(makeFrame(g,tx)),rx)
  assert.equal(client.shelter,undefined)
  assert.equal(client.brokenPanes['house@1'],undefined)
  for(const cmd of ['trade','shelter','herd','garment'])assert.equal(action(g,{cmd}),false)
})

test('herd actions recheck parents and replicate inherited size and colours',()=>{
  const g=start(),client=start()
  const a=makeAnimal('sheep',[0,-2.3],0,1),b=makeAnimal('sheep',[2,0],0,2)
  g.equip={}
  g.bag={cloth:2,thread:2,greens:5,empty:4,water:2}
  g.wildlife.animals.push(a,b)
  const pair=menuAction('herd','pair/1/2')
  assert.equal(action(g,pair),false)
  finishCare(g,a);finishCare(g,b);finishCare(g,a)
  assert.ok(action(g,pair))
  assert.equal(action(g,pair),false)
  const family=g.livestock.families[0]
  const lamb=makeAnimal('sheep',[2,-2],0,family.id)
  lamb.family=family;lamb.size=.61
  g.wildlife.animals.push(lamb)
  applyFrame(client,wire(makeFrame(g)))
  assert.deepEqual(client.livestock.families,g.livestock.families)
  assert.equal(client.wildlife.animals.at(-1).size,.61)
  assert.deepEqual(client.wildlife.animals.at(-1).tint,family.tint)
})

test('the dedicated world validates and reconciles sight choices without trading or issuing items',()=>{
  const server=start(),client=start(),tx={},rx={}
  const source=wire([server.bag,server.equip,server.loaded])
  const fit=(k,optic)=>action(server,{cmd:'optic',k,optic})
  assert(!server.bag.fw045)
  for(const [k,key] of [['constructor','iron'],['fw101','reflex'],['fw176','precision'],['fw045',false],['fw045','invalid'],['fw999',null]]){
    assert(!fit(k,key))
  }
  assert.deepEqual(server.gunOptics,{})
  assert(fit('fw045','scope'))
  applyFrame(client,wire(makeFrame(server,tx)),rx)
  assert.deepEqual(client.gunOptics,{fw045:'scope'})
  assert(!makeFrame(server,tx).gunOptics)
  assert(fit('fw045',null))
  applyFrame(client,wire(makeFrame(server,tx)),rx)
  assert.deepEqual(client.gunOptics,{})
  assert.deepEqual(wire([server.bag,server.equip,server.loaded]),source)
})

test('authoritative packs reconcile predicted loans, rerouted keys and an empty rack',()=>{
  const server=start(),client=start(),tx={},rx={}
  const sync=()=>applyFrame(client,wire(makeFrame(server,tx)),rx)
  const pick=id=>packAction('selectGun',id)
  assert(action(client,pick('fw176')))
  assert(action(server,pick('fw106')))
  sync()
  assert.equal(client.loan,'fw106')
  assert.equal(client.equip.blade,'fw106')
  assert.equal(client.lastGun,'fw106')
  assert(!client.bag.fw176)
  assert.deepEqual(client.loaded,server.loaded)
  assert(action(server,pick('fw151')))
  sync()
  assert.equal(client.loan,'fw151')
  assert.equal(client.loanCount,3)
  assert.equal(client.actionBar.at(-1),'fw151')
  assert(action(server,packAction('drop','fw151')))
  sync()
  assert(!client.loan&&!client.loanCount&&!client.bag.fw151)
  assert.equal(client.load,server.load)
  const plain=world({testKit:false,mode:'explore'})
  plain.readyAtSpawn()
  assert(action(client,pick('fw005')))
  assert(!action(plain,pick('fw005')))
  applyFrame(client,wire(makeFrame(plain)))
  assert(!client.testKit&&!client.loan&&!client.loanCount&&!client.lastGun)
  assert.deepEqual(client.bag,plain.bag)
})

test('Shift+R and bound dressing slots share the same no-effect guard on the host',()=>{
  const g=start('survival')
  Object.assign(g.bag,{bandage:1,wrap:1,kit:1})
  Object.assign(g,{health:92,bleed:1,pain:0})
  g.actionBar.splice(0,3,'kit','wrap','bandage')
  const heal=()=>action(g,keyAction('KeyR',true))
  heal()
  assert.equal(g.heldItem,'bandage')
  assert.equal(g.health,92)
  heal();heal()
  assert.equal(g.health,100)
  assert.equal(g.bleed,0)
  assert(!g.bag.bandage)
  assert(action(g,keyAction('Digit2')))
  assert.equal(g.heldItem,'wrap')
  assert(action(g,keyAction('Digit1')))
  assert.equal(g.heldItem,'kit')
  assert.equal(g.bag.wrap,1)
  assert.equal(g.bag.kit,1)
  g.wellbeing.legs=12
  heal();heal()
  assert.equal(g.wellbeing.legs,0)
  assert(!g.bag.wrap)
  assert.equal(g.bag.kit,1)
  g.pain=3
  heal();heal()
  assert.equal(g.pain,0)
  assert(!g.bag.kit)
})
