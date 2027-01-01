import test from 'node:test'
import assert from 'node:assert/strict'
import {world,flat} from './fixture.mjs'
import {World} from '../Elsewhere/src/world.js'
import {lookUpShops} from '../src/directory-world.js'
import {directory,stampShop,bookRadius} from '../src/shopbook.js'
import {directoryPanel,shopPage,extendDirectory} from '../src/directory-panel.js'
import {tenant,companies} from '../src/companies.js'
import {items} from '../src/items.js'
import {addStock} from '../src/local-stock.js'
import {marketDay} from '../src/trade.js'
import {dist,rect} from '../src/geo.js'
import {satchelMesh} from '../src/outerwear.js'
import {slotLimit} from '../src/packing.js'

function traveller(bag={}){
  const g=world({testKit:false})
  g.bag=bag;g.equip={}
  return g
}

test('the counter and rear delivery stock complementary special orders for all eight suppliers',()=>{
  const lines=companies.flatMap(c=>c.products)
  assert.equal(new Set(lines).size,16)
  const g=traveller()
  for(const c of companies){
    assert.equal(c.products.length,2)
    for(const id of c.products)assert.ok(items[id].note&&items[id].weight>0&&Number.isFinite(items[id].value))
    const f={company:c.index,counter:true,place:c.business,room:'centre/3',fitting:'shelf',id:'centre/3/shelf'}
    const rear={company:c.index,fitting:'dispatch',id:'centre/3/dispatch'}
    const seen=new Set()
    for(let seed=0;seed<40;seed++){
      const a=addStock(f,{},seed),b=addStock(rear,{},seed)
      const pick=c.products.find(k=>a[k]);seen.add(pick)
      assert.ok(pick&&c.products.some(k=>b[k]&&k!==pick))
    }
    assert.equal(seen.size,2)
    const day=marketDay(g,f)
    assert.ok(c.products.some(k=>day.shelf[k]))
    assert.equal(Object.keys(day.shelf).length,6)
  }
})

test('unpacking is atomic, returned mail is stable across saves, each of nine parcels differs',()=>{
  const capacity={radio:108,water:1,boots:1,apple:1,rag:1,book:1,beans:1,milk:1,pie:1,bandage:1,cell:1,sugar:1}
  for(const k of ['shortbread','toolbox','toolroll','silk','parcel']){
    const g=traveller({...capacity,[k]:1})
    const before={...g.bag}
    assert.equal(g.use(k),false)
    assert.deepEqual(g.bag,before)
    assert.equal(g.stats.parcels,undefined)
    g.bag={[k]:1}
    assert.ok(g.use(k))
    assert.ok(!g.bag[k]&&Object.keys(g.bag).length>=2)
  }
  const mail=traveller(),seen=new Set()
  for(let n=0;n<9;n++){
    mail.bag={parcel:1}
    const saved=world({testKit:false,saved:structuredClone(mail.snapshot())})
    assert.ok(mail.use('parcel'))
    assert.ok(saved.use('parcel'))
    assert.deepEqual(mail.bag,saved.bag)
    seen.add(JSON.stringify(mail.bag))
  }
  assert.equal(seen.size,9)
  assert.equal(mail.stats.parcels,9)
  assert.equal(mail.finds.length,3)
})

test('opening a citrus crate does not renew its sell-by date, and a flask never consumes itself',()=>{
  const g=traveller({flask:1,water:2})
  assert.ok(g.give('citrus',1,g.clock-2304))
  const expiry=g.perishable.citrus
  assert.ok(g.use('citrus'))
  assert.equal(g.bag.orange,5)
  assert.equal(g.perishable.orange,expiry)
  assert.ok(!g.use('flask'))
  assert.equal(g.bag.water,2)
  g.give('coffee',2)
  assert.ok(g.use('flask'))
  assert.equal(g.bag.brew,1)
  g.structures.push({type:'fire',until:g.clock+20,p:[0,0]})
  assert.ok(g.use('flask'))
  assert.equal(g.bag.brew,3)
  assert.ok(g.bag.flask&&!g.bag.coffee&&!g.bag.water)
})

test('noise follows the bell site, winding costs energy, optics and radio require the right items',()=>{
  const g=traveller({bell:1,dynamo:1,valve:1,lens:1,parts:1,wire:1})
  g.charge=25
  assert.ok(g.use('bell'))
  const noise=g.horde.noise
  assert.ok(noise.decoy&&noise.radius>48)
  g.p[0]=13
  assert.deepEqual(noise.p,[0,0])
  assert.ok(!g.use('bell'))
  const energy=g.energy
  assert.ok(g.use('dynamo'))
  assert.equal(g.charge,60)
  assert.equal(g.energy,energy-5)
  assert.equal(g.horde.noise,noise)
  assert.ok(!g.use('dynamo'))
  g.time+=10;g.energy=3
  assert.ok(!g.use('dynamo'))
  assert.equal(g.charge,60)
  assert.ok(g.use('valve'))
  assert.ok(g.bag.radio&&!g.bag.valve&&!g.bag.wire&&!g.bag.parts)
  assert.ok(!g.use('lens'))
  g.give('camera',1)
  let selected
  g.onPanel=(panel,data)=>{selected=[panel,data]}
  assert.ok(g.use('lens'))
  assert.deepEqual(selected,['photo',{telephoto:true}])
})

test('postal and flight bags have distinct storage, recipes, and fitted bodies for all three survivors',()=>{
  const g=traveller({silk:1,thread:2,cloth:2,postbag:1})
  assert.ok(g.craft('flightbag'))
  assert.ok(g.use('flightbag'))
  assert.equal(g.capacity,270)
  assert.equal(slotLimit(g.equip),300)
  assert.ok(g.use('postbag'))
  assert.equal(g.capacity,230)
  assert.equal(slotLimit(g.equip),240)
  for(const name of ['female-mechanic','hiker','fisherman']){
    const counts=new Set()
    for(const id of ['satchel','flightbag','postbag']){
      const mesh=satchelMesh(name,id)
      mesh.computeBoundingBox()
      const {min,max}=mesh.boundingBox
      assert.ok(min.y>.7&&max.y<1.7)
      assert.ok(min.x>-.35&&max.x<.38&&min.z>-.45)
      assert.ok(mesh.index.count<15000)
      counts.add(mesh.index.count)
      mesh.dispose()
    }
    assert.equal(counts.size,3)
  }
})

test('road atlas resolves the actual Kirkbridge doors without taking over venues or generating 3D tiles',()=>{
  const w=new World('Hollow-18PWFT0')
  const p=[-3721083.26,8773124.57]
  const shops=lookUpShops(w,p)
  assert.ok(shops.length>20&&shops.length<=48)
  const sunray=shops.find(s=>s.address==='35 Kirkbridge Close')
  assert.equal(sunray.company,0)
  const tileSet=w.query([p[0]-200,p[1]-200,p[0]+200,p[1]+200],19)
  const door=tileSet.find(f=>f.id===sunray.id+'/door')
  assert.ok(dist(sunray.p,door.p[0])<.01)
  assert.ok(shops.every(s=>dist(s.p,p)<=bookRadius))
  const lot={id:'bay',tags:{building:'industrial'},kind:'area',box:[-7,-7,7,7],p:rect([0,0],[1,0],14,14)}
  assert.ok(tenant(lot,42))
  assert.deepEqual(lookUpShops({s:42,query:()=>[lot,{id:'owner',kind:'point',tags:{shop:'clothes'},box:[2,2,2,2],p:[[2,2]]}]},[0,0]),[])
})

test('visits survive leaving town. Seeing map listings or a stale worker reply never grants stamps',async()=>{
  const d=flat()
  const room={id:'a',company:0,name:'<13> West Street',door:[1,2],box:[-2,2,2,6],p:rect([0,4],[1,0],4,4)}
  d.rooms.push(room,{...room,id:'b',door:[-15,2]})
  const g=world({testKit:false},d)
  const app={game:g,panelId:'journal',group:'Shops'}
  const cards=directoryPanel(app,g)
  assert.ok(cards.includes('&lt;13&gt; West Street'))
  assert.equal(shopPage(app,0).id,'a')
  assert.equal(shopPage(app,0).name,'Sunray Motors')
  assert.equal(shopPage(app,0,true).id,'b')
  assert.equal(shopPage(app,0,true).id,'a')
  stampShop(g,{...room,level:1})
  assert.equal(Object.keys(g.shopVisits).length,0)
  stampShop(g,room);stampShop(g,room)
  const after=world({saved:structuredClone(g.snapshot())})
  assert.equal(directory(after)[0][0].id,'a')
  assert.equal(after.records.filter(e=>e.text.includes('Visited Sunray')).length,1)
  let updates=0,finish
  app.world={ask:()=>new Promise(r=>{finish=r})}
  g.bag.roadbook=1
  const wait=extendDirectory(app,()=>updates++)
  app.shopBook=null;app.panelId='map'
  finish([]);await wait
  assert.equal(updates,1)
  assert.equal(app.shopBook,null)
})

