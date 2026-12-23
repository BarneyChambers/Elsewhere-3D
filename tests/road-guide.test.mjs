import assert from 'node:assert/strict'
import test from 'node:test'
import {range,series} from '../src/range.js'
import {bodies,buildOrder,orderVehicle,factoryOrder} from '../src/coach/catalogue.js'
import {cycles} from '../src/cycles/catalogue.js'
import {manifest,loadCargo} from '../src/delivery.js'
import {companies} from '../src/companies.js'
import {surfaceGoods,supplyFinder,supplyLeads} from '../src/stock/sources.js'
import {guideItems,matchingGoods,sourceGroups} from '../src/stock/guide.js'
import {roadMatches} from '../src/stock/road-guide.js'
import {vehicleStock,transportFor} from '../src/stock/transport.js'
import {world} from './fixture.mjs'

const built=(key,x=12,seed=921)=>({...orderVehicle(buildOrder(seed,key),'supply/'+key),p:[x,0],y:0,u:[1,0],hp:100})
const lot=(...cars)=>({
  p:[0,0],cache:{},vehicles:Object.fromEntries(cars.map(v=>[v.id,v])),
  space:{get:p=>p[0]>=0,nearby:()=>[]},
  get seedInt(){throw Error('used a private seed')},
  peekLoot(){assert.fail('used a private roll')},stockContainer(){assert.fail('issued stock')}
})

test('the guide recognises all vehicle names and uses every member of a production series',()=>{
  const check=(query,v)=>{
    const {matches,exact}=roadMatches(query)
    assert.ok(exact,query)
    const line=vehicleStock[transportFor(manifest(v))]
    for(const id of [...Object.keys(line.stock),...line.extra.choices.flatMap(c=>Object.keys(c.items))])
      assert.ok(matches.has(id),query+' missing '+id)
  }
  for(const t of [...bodies,...cycles]){
    const v=built(t.key)
    check(t.name,v)
    if(!t.kind)check(series(v).name,v)
  }
  for(const r of range)for(const id of ['visitor','kerb','hill','road']){
    check(r.name,{id,model:r.model,variant:r.number})
  }
  const find=query=>matchingGoods({query}).map(r=>r.id)
  assert.ok(find('bakers bicycle').includes('bread'))
  assert.ok(find('Ambulance').includes('fieldPad')&&!find('Ambulance').includes('milk'))
  assert.ok(find('polar run').includes('milk')&&find('polar run').includes('fieldPad'))
  assert.ok(find('road bicy').includes('boostGel'))
  assert.ok(find('Mistral GT').includes('flask'))
  const row=guideItems().find(r=>r.id==='bread')
  const old=sourceGroups(row)
  assert.equal(sourceGroups(row,'bakers bicycle')[0].list[0],'Baker’s bicycle')
  assert.deepEqual(sourceGroups(row),old)
})

test('prefer the queried physical vehicle and never send someone to a pantry for an ambulance',()=>{
  const a=built('ambulance',25),b=built('reefer',11,4),g=lot(a,b)
  assert.equal(factoryOrder(a).key,'ambulance')
  let visits=0
  g.space.nearby=()=>{visits++;return [{id:'glass',p:[1,0],name:'Worktop',pickup:'water'}]}
  const find=supplyFinder(g)
  assert.equal(find().get('water').name,'Worktop')
  const water=find('ambulance').get('water')
  assert.equal(water.name,'Polar Run · Ambulance')
  assert.equal(water.vehicle,'boot')
  assert.deepEqual(water.p,[25,0])
  assert.equal(find('refri').get('water').key,'boot/'+b.id)
  assert.equal(find('polar run').get('fieldPad').key,water.key)
  assert.equal(find('polar run').get('milk').key,'boot/'+b.id)
  assert.equal(visits,1)
  a.p[0]=34
  assert.equal(water.p[0],25)
  assert.equal(supplyLeads(g,'ambulance').get('water').distance,34**2)
  delete g.vehicles[a.id]
  assert.ok(!supplyLeads(g,'ambulance').has('water'))
  assert.equal(supplyLeads(g).get('water').key,'glass')
})

test('opened storage, motion, other drivers and unstreamed or distant cars are excluded',()=>{
  for(const change of [{rolling:true},{v:1},{lateral:-.36},{fall:true},{traffic:true},{wreck:true},{p:[481,0]},{p:[-4,0]}]){
    assert.equal(supplyLeads(lot({...built('baker'),...change})).size,0,JSON.stringify(change))
  }
  const v=built('baker',480),g=lot(v)
  for(const state of [{driving:v.id},{passenger:v.id},{board:{id:v.id}},{driverOf:()=> 'guest'}]){
    assert.equal(supplyLeads(Object.assign(lot(v),state)).size,0)
  }
  const key=manifest(v).id
  assert.equal(supplyLeads(g).get('bread').key,key)
  assert.equal(supplyLeads(g).get('bread').vehicle,'luggage')
  v.basket='old/basket';g.cache[v.basket]={}
  assert.equal(supplyLeads(g).size,0)
  delete g.cache[v.basket]
  Object.defineProperty(g.cache,key,{get(){throw Error('read the bag')}})
  assert.equal(supplyLeads(g).size,0)
  v.sealed=true
  assert.deepEqual(new Set(supplyLeads(g).keys()),new Set(surfaceGoods(manifest(v))))
})

test('a live delivery reveals its supplier and actual line without creating, reading or reopening cargo',()=>{
  const g=world({testKit:false}),v={...built('panel',2),operator:6}
  g.vehicles[v.id]=v
  const key=manifest(v).id
  g.p=[0,0];g.y=0
  const pins=()=>supplyLeads(g)
  assert.ok(!Object.hasOwn(g.cache,key))
  for(const id of companies[6].products){
    assert.equal(pins().get(id).key,key)
    assert.match(pins().get(id).name,/Daybreak Fruit/)
  }
  assert.ok(!Object.hasOwn(g.cache,key))
  loadCargo(g,v)
  const stored=structuredClone(g.cache[key])
  assert.ok(v.sealed)
  assert.equal(pins().get('citrus').key,key)
  assert.deepEqual(g.cache[key],stored)
  assert.ok(v.sealed)
  assert.equal(g.boot().id,key)
  assert.ok(!v.sealed)
  assert.ok(!pins().has('citrus'))
  assert.deepEqual(g.cache[key],stored)
})
