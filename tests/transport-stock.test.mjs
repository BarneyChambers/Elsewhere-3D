import test from 'node:test'
import assert from 'node:assert/strict'
import {range} from '../src/range.js'
import {companies} from '../src/companies.js'
import {cycles} from '../src/cycles/catalogue.js'
import {bodies,buildOrder,orderVehicle} from '../src/coach/catalogue.js'
import {coachPlan} from '../src/coach/plan.js'
import {weight,items} from '../src/items.js'
import {luggageLimit} from '../src/garage.js'
import {manifest,wreckShipment,loadCargo} from '../src/delivery.js'
import {parkedShell} from '../src/parking.js'
import {stockFor,restricted} from '../src/local-stock.js'
import {surfaceGoods} from '../src/stock/sources.js'
import {vehicleLine,transportFor,vehicleStock,cycleLoads,bodyLoads,companyRuns} from '../src/stock/transport.js'
import {contentCatalogue,checkContent} from '../tools/content-catalogue.mjs'
import {checkSource} from '../tools/stock-audit.mjs'
import {flat,world} from './fixture.mjs'

const built=(key,seed=205)=>orderVehicle(buildOrder(seed,key),'stock/'+key)
test('the actual body distinguishes two vans and two cycles on the same chassis',()=>{
  for(const [key,expected] of Object.entries({ambulance:'ambulance',reefer:'refrigerated',camper:'camper',post:'freight',fire:'brigade',
    medic:'ambulance',wrecker:'salvage',food:'catering',farm:'ranch',baker:'bakerCycle',postie:'dispatchBike',delivery:'dispatchBike',
    citybike:'errands',response:'bikeResponse',mx:'dirtBike',randonneur:'bikeTour',roadcycle:'roadRace'})){
    const v=built(key)
    assert.equal(coachPlan(v).key,key)
    const f=manifest(v)
    assert.equal(transportFor(f),expected,key)
    assert.equal(vehicleStock[expected].kind,f.kind)
    assert.deepEqual(manifest({...v,p:[3,40],finish:4,livery:3,rack:true}),f)
  }
  const choices=key=>surfaceGoods(manifest(built(key)))
  assert.ok(choices('reefer').includes('milk')&&!choices('reefer').includes('fieldPad'))
  assert.ok(choices('ambulance').includes('fieldPad')&&!choices('ambulance').includes('milk'))
  assert.ok(choices('wrecker').includes('jack')&&!choices('roadcycle').includes('jack'))
  assert.ok(!choices('citybike').includes('vest')&&!choices('baker').includes('postbag'))
  assert.equal(transportFor({kind:'car',roadStock:'constructor'}),undefined)
  assert.equal(transportFor({kind:'bag',roadStock:'ambulance'}),undefined)
  assert.equal(transportFor({kind:'car',fitting:'counter',roadStock:'ambulance'}),undefined)
})

function check(v,seen,count=36){
  const f=manifest(v),capacity=luggageLimit(v)
  const options=new Set(surfaceGoods(f))
  const table=transportFor(f),shop=companies[v.operator]
  assert.ok(table,v.id)
  seen.add(table)
  for(let seed=0;seed<count;seed++){
    const base=stockFor(f,seed,0),skilled=stockFor(f,seed,10)
    assert.ok(Object.keys(base).length)
    assert.ok(weight(skilled)<=capacity,v.id)
    if(shop){
      assert.ok(shop.stock.some(id=>base[id]))
      assert.ok(shop.products.some(id=>base[id]))
    }
    for(const [id,n] of Object.entries(base))assert.ok(skilled[id]>=n,id)
    for(const id of Object.keys(skilled)){
      assert.ok(options.has(id),v.id+' missing '+id)
      assert.ok(items[id]&&!items[id].souvenir&&!restricted(id),v.id+' unexpected '+id)
    }
  }
}
test('all production lines, ordered bodies and company vehicles fit their luggage and respect source hints',()=>{
  const seen=new Set()
  assert.deepEqual(new Set(Object.keys(bodyLoads)),new Set(bodies.map(t=>t.key)))
  assert.deepEqual(new Set(Object.keys(cycleLoads)),new Set(cycles.map(t=>t.key)))
  for(const r of range){
    const v={id:'showroom/'+r.number,model:r.model,variant:r.number}
    assert.equal(vehicleLine(v),bodyLoads[coachPlan(v).key])
    check(v,seen)
  }
  for(const type of [...bodies,...cycles]){
    const v=built(type.key)
    assert.equal(vehicleLine(v),bodyLoads[type.key]??cycleLoads[type.key])
    check(v,seen)
  }
  for(const c of companies)for(let model=0;model<4;model++){
    const v={id:'freight/'+c.name,model,operator:c.index}
    assert.equal(transportFor(manifest(v)),companyRuns[c.index])
    check(v,seen)
  }
  assert.deepEqual(seen,new Set(Object.keys(vehicleStock)))
})

test('wrecks reuse the same visible shell and freight after moving and never turn into a fresh car',()=>{
  for(let i=0;i<64;i++){
    const tile=flat()
    tile.wrecks=[]
    const v={id:'shunt/'+i,model:i%4,operator:i%2?i%8:undefined,p:[2,0],u:[1,0],y:0}
    parkedShell(tile,v)
    const f=tile.containers[0]
    const moved={id:v.id,kind:'car',...wreckShipment({...v,p:[9,7],wreck:true})}
    assert.equal(f.roadStock,bodyLoads[coachPlan(v,true).key])
    assert.deepEqual(stockFor(moved,5),stockFor(f,5))
    assert.deepEqual(surfaceGoods(moved),surfaceGoods(f))
    const g=world({testKit:false})
    g.cache[v.id]={}
    assert.deepEqual(g.peekLoot(moved),{})
  }
})

test('every advertised row occurs, including the separate recording, bundle and company rolls',()=>{
  const lines=new Map()
  for(const type of [...bodies,...cycles]){
    const f=manifest(built(type.key))
    lines.set(transportFor(f),f)
  }
  for(const c of companies){
    const f=manifest({model:2,operator:c.index,id:'delivery/'+c.index})
    lines.set(transportFor(f),f)
  }
  for(const [line,f] of lines){
    const expected=new Set(surfaceGoods(f)),found=new Set()
    for(let i=0;i<12000&&expected.size!==found.size;i++){
      for(const id of Object.keys(stockFor(f,i)))found.add(id)
    }
    assert.deepEqual(found,expected,line)
  }
})

test('carrying a previous basket, changing paint and emptying a boot cannot issue a second order',()=>{
  const g=world({testKit:false})
  const v=built('roadcycle')
  const f=manifest(v)
  g.cache[f.id]={vest:1,apple:2}
  loadCargo(g,v)
  assert.deepEqual(g.cache[f.id],{vest:1,apple:2})
  g.cache[f.id]={}
  v.scheme=4
  loadCargo(g,v)
  assert.deepEqual(g.cache[f.id],{})
})

test('the finished cargo audit checks its line and load after every supplement',()=>{
  const bike=built('baker')
  const f={...manifest(bike),capacity:luggageLimit(bike)}
  checkSource(f,stockFor(f,47))
  assert.throws(()=>checkSource({...f,roadStock:null},{bread:1}),/unknown vehicle/)
  assert.throws(()=>checkSource(f,{jack:1}),/unlisted load/)
  assert.throws(()=>checkSource(f,{bread:Math.ceil((f.capacity+1)/items.bread.weight)}),/too heavy/)
})

test('draft checks reject substituted bodies, suppliers, illegal freight and cargo that cannot fit',()=>{
  for(const [edit,pattern] of [
    [x=>x.bodyLoads.ambulance='refrigerated',/wrong vehicle/],
    [x=>x.cycleLoads.baker='roadBike',/wrong vehicle/],
    [x=>x.companyRuns[1]='partsRun',/supplier/],
    [x=>x.personalCargo[2].push('milk'),/owner/],
    [x=>x.vehicleStock.ambulance.stock.comet=1,/restricted item/],
    [x=>x.vehicleStock.roadRace.stock.spare=1,/exceed luggage/],
    [x=>x.vehicleStock.cargoCycle.draws[1]=3,/exceed luggage/],
    [x=>x.vehicleStock.refrigerated.extra.choices[0].items.jack=10,/many units|exceed luggage/]
  ]){
    const data=contentCatalogue()
    edit(data.supply.transport)
    assert.throws(()=>checkContent(data),pattern)
  }
})
