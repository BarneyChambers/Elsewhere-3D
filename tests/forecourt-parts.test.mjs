import test from 'node:test'
import assert from 'node:assert/strict'
import {garagePanel} from '../src/garage-panel.js'
import {garageVisit,serviceBay} from '../src/garage.js'
import {orders,amountText} from '../src/forecourt/orders.js'
import {collectParts,exchangeQuote} from '../src/forecourt/exchange.js'
import {exchangeCommand} from '../src/forecourt/commands.js'
import {sourceIndex} from '../src/stock/sources.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {markRoadCar,startRoadWork} from '../src/road-recovery.js'
import {buildOrder,orderCode} from '../src/coach/catalogue.js'
import {spawnCar} from '../src/exploration-cars.js'
import {salvageWheel} from '../src/motor-service.js'
import {advance,heavyCargo} from './fixture.mjs'
import {car,forecourt,station} from './forecourt-fixture.mjs'

const take=(g,p,key)=>collectParts(g,p.id,exchangeQuote(g,p,key)?.token)
const appFor=(g,pump)=>({game:g,panelId:'garage',data:{pump},saves:0,save(){this.saves++}})
const run=(app,cmd,k)=>exchangeCommand(app,cmd,k,garagePanel)

test('the guide names each real price and both sides withdraw from the same finite repair stock',()=>{
  for(const [key,{cost,take:bundle}] of Object.entries(orders)){
    const {g,a,b}=forecourt({bag:cost})
    g.garages[station]={repairs:1,fuel:0,paint:0,tour:true}
    const q=exchangeQuote(g,a,key)
    assert.ok(q.token,key)
    assert.deepEqual(q.after.bag,bundle)
    assert.equal(collectParts(g,b.id,q.token),false)
    assert.ok(collectParts(g,a.id,q.token))
    assert.deepEqual(g.bag,bundle)
    assert.deepEqual(g.garages[station],{repairs:0,fuel:0,paint:0,tour:true})
    assert.equal(collectParts(g,a.id,q.token),false)
    assert.equal(exchangeQuote(g,b,key).token,null)
    assert.equal(garageVisit(g,b).stock.repairs,0)
    const sheet=garagePanel(appFor(g,b))
    assert.match(sheet,/All the repair cases have gone/)
    assert.match(sheet,/pit:find/)
    assert.doesNotMatch(sheet,/counterParts:/)
    for(const id of Object.keys(bundle))assert.ok(sourceIndex().get(id).get('Parts exchange')
      .has('Map → Find a stocked parts exchange · 1 repair + '+amountText(cost)))
  }
})

test('a can and two repair orders survive a native save without resetting either pump',()=>{
  const {g,a,b}=forecourt()
  assert.ok(serviceBay(g,b,'can'))
  assert.ok(take(g,a,'lash'))
  assert.ok(take(g,b,'jack'))
  const state=validateSurvivor(JSON.parse(JSON.stringify(g.snapshot())))
  const {g:h,a:x,b:y}=forecourt({saved:state})
  assert.deepEqual(h.garages[station],{repairs:1,fuel:76,paint:1})
  assert.equal(h.bag.jack,1)
  assert.equal(h.bag.fuel,1)
  assert.equal(garageVisit(h,x).stock,garageVisit(h,y).stock)
  assert.ok(take(h,x,'lash'))
  assert.equal(take(h,y,'jack'),false)
  assert.ok(serviceBay(h,y,'can'))
  assert.equal(h.garages[station].fuel,32)
  assert.equal(h.garages[station].repairs,0)
})

test('quotes reserve nothing, reject material or bag changes and price both carry limits after the exchange',()=>{
  const {g,a}=forecourt({bag:{wire:1}})
  const wheel=exchangeQuote(g,a,'wheel')
  g.bag.wire++
  assert.equal(collectParts(g,a.id,wheel.token),false)
  g.bag={...heavyCargo,wire:1}
  assert.equal(collectParts(g,a.id,wheel.token),false)
  assert.match(exchangeQuote(g,a,'wheel').error,/Weight limit/)
  assert.deepEqual(g.bag,{...heavyCargo,wire:1})
  g.bag={cloth:1,radio:1,coffee:1,bandage:1,coins:1,ticket:1,matches:1,water:1,tape:1,parts:1,rag:1,seed:1}
  const full=exchangeQuote(g,a,'lash')
  assert.match(full.error,/Pockets full/)
  assert.equal(full.after.slots,13)
  assert.equal(collectParts(g,a.id,full.token),false)
  assert.deepEqual(g.garages,{})
  assert.equal(g.bag.cloth,1)
  delete g.bag.radio
  assert.ok(take(g,a,'lash'))
  assert.equal(g.bag.cloth,undefined)
  assert.equal(g.bag.wire,1)
  assert.equal(g.bag.scrap,2)
})

test('a real, reachable and settled pump is required, including when presented with a genuine earlier token',()=>{
  const {g,a}=forecourt({bag:{cloth:2}})
  const q=exchangeQuote(g,a,'lash')
  assert.equal(exchangeQuote(g,{...a},'lash'),undefined)
  const reject=()=>assert.equal(collectParts(g,a.id,q.token),false)
  for(const key of ['board','driving','flight','swimming','support','passenger','evading','vault','air','seat','room','rideBoard','roadWork']){
    const old=g[key];g[key]=true
    reject()
    g[key]=old
  }
  const blocked=forecourt({wall:true,bag:g.bag})
  assert.equal(collectParts(blocked.g,a.id,q.token),false)
  g.y=2.65;reject()
  g.y=0;g.p=[3.2,0];reject()
  g.p=[0,0]
  for(const bad of [null,{},'kit',q.token+'.','constructor','__proto__','lash.999.1'])
    assert.equal(collectParts(g,a.id,bad),false)
  assert.equal(collectParts(g,'mx/fuel/A/pump',q.token),false)
  a.station='mx/fuel/A';a.id='mx/fuel/A/pump'
  reject()
  assert.doesNotMatch(garagePanel(appFor(g,a)),/pit:open|pitSheet|counterParts/)
  assert.deepEqual(g.bag,{cloth:2})
  assert.deepEqual(g.garages,{})
})

test('a stale panel and a rapid duplicate cannot accept a different order or spend twice',()=>{
  const {g,a,b}=forecourt({bag:{cloth:3,wire:1}})
  const app=appFor(g,a)
  run(app,'pit','lash')
  const original=app.data.partsChoice.token
  assert.ok(take(g,b,'wheel'))
  run(app,'counterParts',original)
  assert.match(garagePanel(app),/Stock or pack changed/)
  assert.equal(g.bag.cloth,3)
  assert.equal(app.saves,0)
  run(app,'pit','lash')
  const fresh=app.data.partsChoice.token
  assert.notEqual(fresh,original)
  run(app,'counterParts',fresh)
  run(app,'counterParts',fresh)
  assert.equal(app.saves,1)
  assert.match(garagePanel(app),/Packed Scrap metal × 2/)
  assert.equal(g.bag.cloth,2)
  assert.equal(g.garages[station].repairs,1)
  run(app,'pit','again')
  run(app,'pit','lash')
  app.panelId='journal'
  run(app,'counterParts',app.data.partsChoice.token)
  assert.equal(g.garages[station].repairs,1)
})

test('drivers keep full service and their own boot contents. A moving or changed occupant cancels the exchange',()=>{
  const {g,a}=forecourt({bag:{scrap:1,tape:1}})
  const v=car(g),boot=g.cache['boot/driver']={parts:2,scrap:1,wire:1}
  g.driving=v.id
  const app=appFor(g,a)
  g.garages[station]={repairs:1,fuel:82,paint:1}
  assert.match(garagePanel(app),/bay:repair/)
  assert.match(garagePanel(app),/pit:open/)
  run(app,'pit','open')
  assert.match(garagePanel(app),/Last case/)
  assert.match(exchangeQuote(g,a,'wheel').error,/Need Wire/)
  const token=exchangeQuote(g,a,'kit').token
  for(const field of ['v','lateral','spin','airborne','rolling','tumble','fall','burnout']){
    v[field]=1
    assert.equal(collectParts(g,a.id,token),false,field)
    delete v[field]
  }
  g.driving=null
  assert.equal(collectParts(g,a.id,token),false)
  g.driving=v.id
  assert.ok(take(g,a,'kit'))
  assert.deepEqual(boot,{parts:2,scrap:1,wire:1})
  assert.deepEqual(g.bag,{service:1})
  assert.equal(v.hp,45)
  assert.equal(serviceBay(g,a,'repair'),false)
  assert.ok(g.serviceVehicle('service'))
  assert.equal(v.hp,90)
  assert.deepEqual(g.bag,{})
})

test('a disabled return car gets an honest repair check and a warning before spending its only wire',()=>{
  const {g,a}=forecourt({bag:{cloth:2}})
  const v=car(g,[0,-9])
  v.hp=0;v.nick='<tender>'
  g.p=[0,-6.5]
  assert.ok(markRoadCar(g,g.boot()))
  g.p=[0,0]
  const app=appFor(g,a)
  assert.match(garagePanel(app),/Disabled/)
  assert.doesNotMatch(garagePanel(app),/road:plan|<tender>/)
  assert.equal(app.data.partsChoice.key,'lash')
  run(app,'counterParts',app.data.partsChoice.token)
  const paid=garagePanel(app)
  assert.match(paid,/Field repair ready/)
  assert.match(paid,/road:plan/)
  assert.match(paid,/&lt;tender&gt;/)
  assert.equal(v.hp,0)
  run(app,'pit','again')
  run(app,'pit','wheel')
  assert.match(garagePanel(app),/spends repair materials/)
  v.fuel=0
  assert.match(garagePanel(app),/Take a fuel can/)
  assert.doesNotMatch(garagePanel(app),/road:plan/)
  v.fuel=45
  g.p=[0,-6.5]
  assert.ok(startRoadWork(g,g.boot(),'patch'))
  advance(g,5.6)
  assert.equal(v.hp,12)
  assert.deepEqual(g.bag,{cloth:1})
})

test('a disabled and empty return vehicle needs a bundle and a can, with one confirmation for each',()=>{
  const {g,a}=forecourt({bag:{cloth:1,wire:1}})
  const v=car(g,[0,-9])
  v.hp=v.fuel=0
  g.p=[0,-6.5]
  assert.ok(markRoadCar(g,g.boot()))
  g.p=[0,0]
  g.garages[station]={fuel:44,repairs:1,paint:1}
  const app=appFor(g,a)
  assert.match(garagePanel(app),/Field repair bundle → Fuel can/)
  assert.equal(app.data.partsChoice.key,'lash')
  run(app,'pit','wheel')
  assert.match(garagePanel(app),/cannot cover the return/)
  run(app,'pit','lash')
  run(app,'counterParts',app.data.partsChoice.token)
  const paid=garagePanel(app)
  assert.match(paid,/No repair case needed/)
  assert.doesNotMatch(paid,/road:plan/)
  assert.ok(serviceBay(g,a,'can'))
  assert.match(garagePanel(app),/road:plan/)
  assert.deepEqual(g.garages[station],{fuel:0,repairs:0,paint:1})
  assert.deepEqual(g.bag,{wire:2,scrap:2,fuel:1})
  assert.equal(v.hp+v.fuel,0)
})

test('a flat electric bike can use the first bundle to supply its next battery and still cover a patch',()=>{
  const {g,a}=forecourt({bag:{cloth:1,wire:1,parts:1}})
  const order=buildOrder('Light rain','electric')
  const {v}=spawnCar(g,order.variant,order.scheme,orderCode(order),'stand')
  v.p=[0,-9];v.hp=v.fuel=0
  g.reindex()
  g.p=[1,-9]
  assert.ok(markRoadCar(g,g.boot()))
  g.p=[0,0]
  g.garages[station]={fuel:0,repairs:2,paint:1}
  const app=appFor(g,a)
  assert.match(garagePanel(app),/Field repair bundle → Battery/)
  assert.equal(app.data.partsChoice.key,'lash')
  run(app,'counterParts',app.data.partsChoice.token)
  assert.match(garagePanel(app),/Needs a battery/)
  run(app,'pit','again')
  assert.equal(app.data.partsChoice.key,'cell')
  run(app,'counterParts',app.data.partsChoice.token)
  assert.match(garagePanel(app),/Battery ready/)
  assert.match(garagePanel(app),/road:plan/)
  assert.doesNotMatch(garagePanel(app),/pit:again/)
  assert.match(garagePanel(app),/pit:find/)
  assert.deepEqual(g.bag,{cell:1,scrap:2,wire:1})
  assert.equal(v.hp+v.fuel,0)
})

test('wheel, jack and electric battery all work at their real targets, with no automatic fitting',()=>{
  {
    const {g,a}=forecourt({bag:{wire:2,scrap:1},wreck:true})
    assert.ok(take(g,a,'jack'))
    assert.ok(take(g,a,'wheel'))
    const v=car(g,[0,-6])
    v.flats=[.5,.1,0,0]
    g.p=[0,-4]
    assert.ok(g.serviceVehicle('spare'))
    assert.deepEqual(v.flats,[0,.1,0,0])
    g.p=[0,9]
    assert.ok(salvageWheel(g))
    assert.equal(salvageWheel(g),false)
    assert.deepEqual(g.bag,{jack:1,spare:1})
  }
  {
    const {g,a}=forecourt({bag:{wire:1,parts:1}})
    const order=buildOrder('Light rain','electric')
    const {v}=spawnCar(g,order.variant,order.scheme,orderCode(order),'stand')
    assert.ok(v)
    v.fuel=0
    const app=appFor(g,a)
    run(app,'pit','cell')
    assert.match(garagePanel(app),/Fit battery/)
    assert.ok(take(g,a,'cell'))
    assert.equal(v.fuel,0)
    g.p=[v.p[0]+1,v.p[1]]
    assert.ok(g.serviceVehicle('cell',g.boot()))
    assert.equal(v.fuel,100)
    assert.deepEqual(g.bag,{})
  }
})
