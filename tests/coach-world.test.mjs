import {test} from 'node:test'
import assert from 'node:assert/strict'
import {world,advance} from './fixture.mjs'
import {add,normal,dist} from '../src/geo.js'
import {series,range} from '../src/range.js'
import {pose} from '../src/coop-session.js'
import {PeerView} from '../src/peer-view.js'
import {makeFrame,applyFrame} from '../src/server-frame.js'
import {action,menuAction} from '../src/server-actions.js'
import {registration} from '../src/motor-record.js'
import {spawnCar} from '../src/exploration-cars.js'
import {motorPanel,motorInput,motorAction,studioOrder} from '../src/motor-panel.js'
import {buildOrder,orderCode,orderVehicle,factoryOrder,readOrder} from '../src/coach/catalogue.js'
import {coachPlan,doorMount,footprint} from '../src/coach/plan.js'
import {platform,shell} from '../src/vehicle-surface.js'

const explore={mode:'explore'}
const wire=x=>JSON.parse(JSON.stringify(x))
const custom=key=>({...buildOrder('Sun on snow',key),spec:{
  paint:0x0079a6,accent:0xfd8102,mask:3,profile:2,rim:8,stance:2,length:48,width:-9,base:16,tyre:23,roof:12,rake:57,
  metal:2,carrier:5,arches:1
}})
const deliver=(g,o)=>spawnCar(g,o.variant,o.scheme,orderCode(o)).v

test('the Motor Book accepts seeds and exact builds, and preserves the chassis, paint and proportions on delivery',()=>{
  const g=world(explore),order=custom('tuner')
  let closed=false
  const app={game:g,motors:{catalog:true,model:5},panelId:'journal',group:'Cars',save(){},resume(){closed=true}}
  const render=()=>motorPanel(app,g)
  assert.match(render(),/id="motorCode"/)
  const input=value=>motorInput(app,{id:'motorCode',value},render)
  input('EM1-bad')
  motorAction(app,'apply',render)
  assert.ok(app.motors.error)
  input(orderCode(order))
  motorAction(app,'apply',render)
  assert.equal(app.motors.code,orderCode(order))
  assert.equal(app.motors.model,order.variant)
  assert.deepEqual(factoryOrder(app.motors.preview),order)
  assert.match(render(),/Custom mix/)
  input('midsummer')
  motorAction(app,'apply',render)
  assert.deepEqual(factoryOrder(app.motors.preview),buildOrder('midsummer','tuner'))
  input(orderCode(order))
  motorAction(app,'apply',render)
  motorAction(app,'spawn',render)
  assert.equal(closed,true)
  const v=g.vehicles[g.arrival.id]
  assert.deepEqual(factoryOrder(v),order)
  assert.deepEqual(app.lastCar,{model:order.variant,scheme:order.scheme,code:orderCode(order)})
  assert.equal(registration(v),registration(orderVehicle(order)))
})

test('restored saves and remote drivers reconstruct the studio design from the existing identity field',()=>{
  const g=world(explore),order=custom('tuner')
  const a=deliver(g,order),b=deliver(g,order)
  assert.notEqual(a.id,b.id)
  assert.equal(registration(a),registration(b))
  const h=world({...explore,saved:wire(g.snapshot())}),v=h.vehicles[a.id]
  assert.deepEqual(factoryOrder(v),order)
  assert.equal(v.variant,order.variant)
  assert.equal(v.scheme,order.scheme)
  const view=new PeerView()
  h.driving=a.id
  const sample=wire(pose(h,false))
  const remote=view.vehicle(sample)
  assert.deepEqual(coachPlan(remote).order,order)
  assert.equal(registration(remote),registration(v))
  const second=custom('sedan')
  sample.car=orderVehicle(second,'another')
  const other=view.vehicle(sample)
  assert.equal(other,remote)
  assert.deepEqual(coachPlan(other).order,second)
})

test('room delivery validates the stamp against a real chassis and transmits it on the normal transport channel',()=>{
  const host=world(explore),client=world(explore),order=custom('ambulance')
  host.readyAtSpawn()
  const request=wire(menuAction('motors','spawn',{catalog:true,model:order.variant,preview:orderVehicle(order),code:orderCode(order)}))
  assert.equal(request.code,orderCode(order))
  const serial=host.serial
  for(const data of [{model:order.variant+1},{scheme:order.scheme+1},{code:{}},{code:request.code+'x'},{code:'x'.repeat(8192)}]){
    assert.equal(action(host,{...request,...data}),false)
    assert.equal(host.serial,serial)
  }
  assert.equal(action(host,request),true)
  const id=host.arrival.id
  const frame=wire(makeFrame(host))
  assert.ok(frame.transport.cars.find(v=>v.id===id))
  applyFrame(client,frame)
  assert.deepEqual(factoryOrder(client.vehicles[id]),order)
  assert.deepEqual(footprint(client.vehicles[id]),footprint(host.vehicles[id]))
  assert.ok(spawnCar(world(),order.variant,order.scheme,orderCode(order)).error)
})

test('taking a street, garage or legacy car back to the studio preserves its stations and fittings',()=>{
  for(const {model,number} of range)for(const id of ['street','home/garage-car','old']){
    const v={id,model,variant:id==='old'?undefined:number,scheme:36}
    const p=coachPlan(v)
    const order=readOrder(orderCode(studioOrder(v)))
    const preview=coachPlan(orderVehicle(order))
    for(const key of ['key','hip','front','crown','rear','cabEnd','roof','w','L','axles','kit']){
      assert.deepEqual(preview[key],p[key],number+' '+key)
    }
  }
})
test('untouched household and lay-by cars stay out of the driver’s own garage',()=>{
  const g=world(explore)
  g.vehicles={bay:{id:'bay/garage-car',model:3,variant:3,parked:true,generated:true,p:[0,0]}}
  const app={game:g}
  assert.match(motorPanel(app,g),/My cars · 0/)
  assert.equal(app.motorCount,0)
  g.vehicles.bay.tripTime=3
  assert.match(motorPanel(app,g),/My cars · 1/)
  assert.equal(app.motorCount,1)
})
test('a fleet car keeps its body, operator, wheel and livery on the peer and resets on the next one',()=>{
  const g=world(explore),view=new PeerView()
  const v=g.vehicles.fleet={id:'fleet',model:3,variant:23,operator:5,finish:4,livery:10,v:3,rack:true,headlights:true,
    wheelAngle:.13,travel:12}
  g.driving=v.id
  const remote=view.vehicle(wire(pose(g,false)))
  assert.deepEqual(coachPlan(remote).order,coachPlan(v).order)
  for(const k of ['operator','finish','livery','rack','headlights','travel','wheelAngle'])assert.equal(v[k],remote[k])
  view.vehicle({car:{id:'another',model:0,variant:0,scheme:0},yaw:0})
  assert.equal(remote.operator,undefined)
  assert.equal(remote.rack,false)
  assert.equal(remote.travel,0)
})
test('standing on roof or pickup loads follows the generated fittings',()=>{
  const car=spec=>orderVehicle({...buildOrder('2','pickup'),spec})
  for(const payload of [4,5,6]){
    const v=car({payload}),p=coachPlan(v)
    const deck=platform(v)
    const height=shell(deck,(p.R+p.rear)*.5,0)
    assert.ok(height>p.bedY+.28&&height<=p.payload.top)
  }
  const v=car({carrier:9}),p=coachPlan(v)
  assert.ok(shell(platform(v),p.hip[0],0)>p.roof+.092)
})
test('short, long, open and single-seat commissions board, drive and leave on their donor drivetrains',()=>{
  for(const key of ['sedan','pickup','kei','supercar','brass','military','limousine','cart','formula','trike','ladder','citybus','airport']){
    const g=world(explore),order=buildOrder('River',key)
    const v=deliver(g,order)
    assert.ok(v,key)
    const p=coachPlan(v)
    assert.equal(series(v),range[order.variant])
    g.p=add(add(v.p,v.u,p.doorB-.129),normal(v.u),Math.max(1.58,p.w+.65))
    assert.equal(g.canReachCar(v),true,key)
    g.drive(v)
    assert.equal(g.driving,v.id,key)
    if(g.board)assert.deepEqual(g.board.mount,doorMount(p))
    advance(g,2.1)
    assert.ok(!g.board,key)
    const start=v.p.slice()
    advance(g,1.1,{w:true})
    assert.ok(dist(v.p,start)>.3,key+' could not move')
    assert.ok([...v.p,v.y,v.v,v.yaw].every(Number.isFinite),key)
    v.v=v.lateral=g.speed=0
    g.drive(v)
    assert.equal(g.driving,null,key)
    assert.ok(!g.space.solid(g.p,g.y,.308,1.71),key+' exit obstructed')
  }
})

test('tall equipment reserves clear ground and carries a walkable load profile at the right height',()=>{
  for(const key of ['airport','ladder','mixer','tanker','linesman','motorhome']){
    const order=buildOrder('Loft',key),v=orderVehicle(order),p=coachPlan(v)
    const {h,w}=footprint(v)
    assert.equal(w,p.L)
    assert.ok(h>=p.payload.top,key)
    const deck=platform(v)
    const x=key==='airport'?p.crown:key==='ladder'?0:(p.rear+p.R)*.5
    assert.ok(shell(deck,x,0)>p.sill,key)
    const g=world(explore),ceil=h-.11
    g.space.solid=(point,y,radius,height)=>height+y>ceil
    assert.equal(deliver(g,order),undefined,key)
  }
})
