import test from 'node:test'
import assert from 'node:assert/strict'
import {flat,world} from './fixture.mjs'
import {assignFleet,loadCargo,manifest,shipment} from '../src/delivery.js'
import {paintCode} from '../src/garage.js'
import {companies} from '../src/companies.js'
import {isPaper} from '../src/finds.js'
import {items,weight} from '../src/items.js'
import {addStock} from '../src/local-stock.js'

function traffic(seed){
  const sector=flat()
  sector.seed=seed
  sector.rooms.push({company:3,door:[0,3]})
  for(let i=0;i<1000;i++){
    sector.vehicles.push({id:'road/'+i,p:[0,0],model:i%4})
    sector.wrecks.push({id:'rust/'+i,p:[0,0],model:i%4})
    sector.containers.push({id:'rust/'+i,kind:'car',name:'Car boot'})
  }
  assignFleet(sector)
  return sector
}

test('delivery traffic follows the local businesses and road vehicle class with stable supply points',()=>{
  const a=traffic(123456)
  assert.deepEqual(a,traffic(123456))
  assert.notDeepEqual(a.vehicles,traffic(654321).vehicles)
  for(const [fleet,van] of [[a.vehicles,2],[a.wrecks,3]]){
    const trades=fleet.filter(c=>c.operator!=null)
    assert.ok(trades.length>110&&trades.length<450)
    assert.ok(trades.filter(v=>v.model===van).length>trades.filter(v=>v.model===0).length*3)
    assert.ok(trades.filter(v=>v.operator===3).length>trades.length*.55)
    for(const v of trades)assert.ok(companies[v.operator])
  }
  for(const [i,c] of a.containers.entries()){
    assert.equal(c.operator,a.wrecks[i].operator)
    assert.equal(c.name,shipment(c.operator).name)
    if(c.operator==null)continue
    const contents=addStock(c,{},a.seed)
    assert.ok(companies[c.operator].stock.some(k=>contents[k]))
  }
})
function motor(g,operator,id='bikeCourier'){
  const v=g.vehicles[id]={id,model:2,operator,p:[0,0],y:0,u:[1,0],yaw:Math.PI/2,v:0,fuel:50,hp:100,type:'car',modified:true}
  g.driving=v.id
  return v
}
const explore=saved=>world({mode:'explore',testKit:false,saved})
test('loaded but unsearched boots retain their original orders, count once and age across travel',()=>{
  for(const company of companies){
    const g=explore(),v=motor(g,company.index),f=g.bootSource()
    const seen=g.peekLoot(f)
    assert.ok(!g.cache[f.id])
    assert.ok(company.products.some(id=>seen[id]))
    assert.ok(company.stock.some(id=>seen[id]))
    assert.equal(paintCode(v),19+company.index)
    const before=g.stats.searched
    loadCargo(g,v)
    assert.deepEqual(g.cache[f.id],seen)
    assert.ok(weight(seen)>0)
    v.finish=3;v.livery=3+(company.index+1)%8
    assert.notEqual(paintCode(v),19+company.index)
    const h=explore(structuredClone(g.snapshot()))
    const car=h.vehicles[v.id],source=h.bootSource()
    assert.equal(source.name,f.name)
    assert.equal(paintCode(car),paintCode(v))
    assert.equal(h.stats.searched,before)
    loadCargo(h,car);h.reveal(source);h.reveal(source)
    assert.deepEqual(h.cache[f.id],seen)
    assert.equal(h.stats.searched,before+1)
    h.cache[f.id]={}
    loadCargo(h,car)
    assert.deepEqual(h.cache[f.id],{})
  }
  const g=explore(),v=motor(g,6),f=manifest(v)
  g.cache[f.id]={orange:2}
  assert.ok(items.orange.perish)
  g.storeUntil(f.id,'orange',g.clock-1)
  loadCargo(g,v)
  assert.deepEqual(g.cache[f.id],{spoiled:2})
})
test('original mail produces one lead and redeposited notes never generate parcels',()=>{
  const g=explore()
  g.bag={};g.equip={}
  let f,note,v
  for(let i=0;i<80;i++){
    v=motor(g,5,'post/'+i)
    f=g.bootSource()
    note=Object.keys(g.peekLoot(f)).find(isPaper)
    if(note)break
  }
  assert.ok(note)
  g.reveal(f)
  assert.ok(v.papers.includes(note))
  const before=g.finds.length
  assert.equal(g.transfer(f,note),1)
  assert.equal(g.finds.length,before+1)
  assert.ok(!v.papers?.includes(note))
  motor(g,3)
  const next=g.bootSource()
  g.cache[next.id]={}
  assert.equal(g.transfer(next,note,1,true),1)
  assert.equal(g.transfer(next,note,1),1)
  assert.equal(g.finds.length,before+1)
})
