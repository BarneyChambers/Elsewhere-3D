import assert from 'node:assert/strict'
import test from 'node:test'
import {flat,advance,input,aimAt,world} from './fixture.mjs'
import {Game} from '../src/game.js'
import {SharedState} from '../src/shared-state.js'
import {action} from '../src/server-actions.js'
import {prepareHorde} from '../src/horde.js'
import {listen} from '../src/infected-hearing.js'
import {impact} from '../src/car-impact.js'
import {buildOrder,orderVehicle} from '../src/coach/catalogue.js'
import {makeBoat} from '../src/boats/motion.js'
import {boatOrder} from '../src/boats/catalogue.js'
import {syncHelm} from '../src/boats/gameplay.js'
import {boardAircraft} from '../src/aircraft.js'
import {motorReach} from '../src/vehicle-noise.js'
import {trackPeer} from '../src/peer-motion.js'
import {board,crew} from './crew-fixture.mjs'

const config={seed:'Unit',mode:'explore',nonce:17}
function driver(state,role='host'){
  const g=new Game({seed:config.seed,town:'Field',p:[0,0],centre:[0,0],yaw:0},config)
  state?.bind(role,g)
  const d=flat()
  d.vehicles.push({id:'ride',model:0,p:[0,0],yaw:0,y:0})
  g.integrate(d);g.readyAtSpawn()
  g.p=[role==='host'?1.79:-1.79,0];g.y=0
  aimAt(g,[0,0],.96)
  return g
}

test('turning back before the latch stays quiet, reversing an open leaf closes it exactly once',()=>{
  for(const rate of [30,60,120])for(const opened of [false,true]){
    const g=driver(),v=g.vehicles.ride,sounds=g.horde.sounds,heard=[]
    g.sound=(id,p)=>heard.push({id,p})
    const remote=new Map()
    trackPeer(g)
    g.drive(v)
    const tick=n=>{
      for(let i=0;i<Math.round(n*rate);i++){
        g.update(1/rate,input)
        for(const [seq,,kind] of trackPeer(g))remote.set(seq,kind)
      }
    }
    tick(opened?.52:.1)
    assert.ok(g.board&&!sounds.step)
    if(opened){
      assert.ok(g.board.door>0)
      assert.equal(sounds.events[0].vehicle,v.id)
      assert.deepEqual(sounds.events[0].p,heard[0].p)
    }
    g.drive(v)
    tick(opened?.53:.11)
    assert.deepEqual(heard.map(s=>s.id),opened?['carOpen','carClose']:[])
    assert.deepEqual([...remote.values()],heard.map(s=>s.id))
    assert.ok(!g.board&&!g.driving&&!sounds.step)
    if(opened){
      const e=sounds.events.at(-1)
      assert.deepEqual(e.p,heard[1].p)
      assert.ok(e.p[0]>.75&&e.radius>10)
    }else assert.equal(sounds.events.length,0)
  }
})

test('a dedicated guest must reach the actual passenger door, and both seats share one engine',()=>{
  const state=new SharedState(config),host=driver(state),guest=driver(state,'guest')
  const v=host.vehicles.ride,games=[host,guest]
  host.otherSimulation=guest.otherSimulation=new Set()
  host.drive(v)
  const spot=guest.p
  guest.p=[-18,0]
  const ride={cmd:'rideAlong',source:v.id}
  const heard=[]
  guest.sound=(id,p)=>heard.push({id,p})
  assert.equal(action(guest,ride),false)
  assert.ok(!guest.rideBoard&&!guest.passenger&&!guest.horde.sounds.events.length)
  assert.deepEqual(heard,[])
  guest.p=spot
  assert.equal(action(guest,ride),true)
  const guestDoor=new Set()
  let motor=false
  for(let i=0;i<140;i++){
    prepareHorde(games,[])
    const {sounds}=host.horde.shared
    for(const e of sounds)if(e.impact&&e.p[0]<0)guestDoor.add(e)
    const running=sounds.filter(e=>e.motion)
    assert.ok(running.length<=1)
    if(running.length){
      assert.equal(running[0].vehicle,v.id)
      motor=true
    }
    for(const g of games){g.update(1/60,input);state.sync()}
  }
  assert.ok(motor&&!guest.horde.sounds.step)
  assert.deepEqual(heard.map(s=>s.id),['carOpen','carClose'])
  assert.deepEqual([...guestDoor].map(e=>e.p),heard.map(s=>s.p))
  for(const e of guestDoor)assert.ok(e.vehicle===v.id&&e.p[0]<-.75&&e.y===v.y)
})

test('idling, load, tyre contact and disabled coasting use one bounded motor slot',()=>{
  const g=driver(),v=g.vehicles.ride
  g.driving=v.id
  const idle=motorReach(g)
  Object.assign(v,{load:.8,rpm:4100,burnout:.83})
  const spin=motorReach(g)
  assert.ok(idle>17&&spin>2*idle)
  Object.assign(v,{load:.52,rpm:3300,burnout:0,v:17,surface:'asphalt'})
  const road=motorReach(g)
  v.surface='gravel'
  assert.ok(motorReach(g)>road)
  v.surface='snow'
  assert.ok(motorReach(g)<road)
  v.v=64;v.load=v.slip=1;v.rpm=7200
  const fast=motorReach(g)
  assert.ok(fast>road&&fast<=128)
  v.hp=0
  assert.ok(motorReach(g)<fast)
  v.v=v.slip=0
  assert.equal(motorReach(g),0)
})

test('the existing pedal and electric bike curves stay quieter than the petrol drivetrain',()=>{
  const reach=[]
  for(const key of ['utility','electric','superbike']){
    const g=world({mode:'explore'})
    const order=orderVehicle(buildOrder('Pace',key),'qa')
    const v={...order,p:[0,0],type:'car',yaw:0,v:7,u:[0,-1],y:0,hp:100,fuel:60,modified:true}
    g.vehicles[v.id]=v;g.driving=v.id;g.speed=7;g.cache['boot/'+v.id]={};g.reindex()
    advance(g,.12)
    const e=g.horde.sounds.step
    assert.equal(e.vehicle,v.id)
    reach.push(e.radius)
  }
  assert.ok(reach[0]<reach[1]&&reach[1]<12&&reach[2]>32)
})

test('luggage, side scrapes and a crash follow the vehicle instead of a distant observer deck',()=>{
  const g=driver(),v=g.vehicles.ride,c={x:.2,z:-.8,nx:0,nz:1}
  const heard=[]
  g.sound=(id,p,amp,y)=>heard.push({id,p,y})
  const boot=g.boot()
  assert.deepEqual(g.horde.sounds.events[0].p,boot.p)
  assert.equal(heard[0].id,'boot')
  g.p=[6,18];g.y=14
  impact(g,v,c,1,10,1)
  impact(g,v,c,1,10,1)
  const scrape=g.horde.sounds.events.at(-1)
  assert.deepEqual(scrape.p,[-.8,-.2])
  assert.equal(scrape.y,v.y)
  assert.equal(heard.filter(e=>e.id==='scrape').length,1)
  impact(g,v,c,15,1,1)
  const crash=g.horde.noise
  assert.equal(crash.vehicle,v.id)
  assert.equal(crash.y,v.y)
  assert.equal(heard.at(-1).y,v.y)
  assert.deepEqual(crash.p,heard.at(-1).p)
  assert.ok(crash.radius>scrape.radius)
})

test('a failed repair is silent and a successful one belongs to the serviced vehicle',()=>{
  const g=driver(),v=g.vehicles.ride
  g.bag={wrench:1,scrap:1}
  assert.ok(!g.serviceVehicle('wrench'))
  assert.equal(g.horde.sounds.events.length,0)
  v.hp=30
  assert.ok(g.serviceVehicle('wrench'))
  const [e]=g.horde.sounds.events
  assert.deepEqual(e.p,v.p)
  assert.equal(e.vehicle,v.id)
  assert.equal(e.y,v.y)
})

test('two Claymoor pier arrivals splash once each without creating a second engine',()=>{
  const {pilot,rider,b}=crew()
  board(pilot)
  board(rider)
  for(const g of [pilot,rider]){
    const s=g.horde.sounds
    s.sample(g)
    assert.equal(s.events.length,1)
    assert.ok(s.events[0].vehicle===b.id&&s.events[0].y===b.waterY)
    assert.equal(!!s.step,g===pilot)
  }
})

test('a boat and its passengers produce one waterline sample, with separate wash and electric idle',()=>{
  const atRest=[]
  for(const key of ['punt','skiff']){
    const g=world(),b=g.helm=makeBoat({id:'boat',order:boatOrder(57,{key}),p:[1,2],water:'sea',site:'mooring',yaw:0,y:4})
    g.volume=25
    syncHelm(g,b)
    const s=g.horde.sounds
    s.sample(g)
    assert.equal(s.step.vehicle,b.id)
    assert.equal(s.step.y,b.waterY)
    atRest.push(s.step.radius)
    b.v=b.plan.speed*.65;b.throttle=.8
    syncHelm(g,b)
    g.time+=1;s.sample(g)
    assert.ok(s.step.radius>atRest.at(-1))
    b.fuel=0
    assert.ok(motorReach(g)>0&&motorReach(g)<s.step.radius)
    g.helmSeat=1;g.time+=1;s.sample(g)
    assert.ok(!s.step)
  }
  assert.ok(atRest[0]<5&&atRest[1]>20)
})

test('a passing aircraft carries farther under power, with true height limiting what reaches the ground',()=>{
  const g=world(),v={id:'plane',type:'tern',p:[0,0],yaw:0,u:[0,-1],v:0,y:0,throttle:0,pitch:0}
  boardAircraft(g,v)
  const s=g.horde.sounds,z={p:[0,-16]}
  s.sample(g)
  const low=s.step
  assert.equal(low.vehicle,v.id)
  assert.equal(listen(g,z,0,[],low),low)
  g.time+=1;v.throttle=.9;g.y=v.y=124;s.sample(g)
  assert.ok(s.step.radius>low.radius)
  assert.equal(s.step.y,124)
  assert.equal(listen(g,z,0,[],s.step),undefined)
})
