import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {stockFor,restricted,addStock} from '../src/local-stock.js'
import {stopOdds} from '../src/stock/stop-odds.js'
import {surfaceGoods} from '../src/stock/sources.js'
import {issue,implementUse,implementsByUse} from '../src/stock/equipment.js'
import {fittings,trades,homes,fixtureStock} from '../src/stock/fixtures.js'
import {pools} from '../src/stock/supplies.js'
import {frontStock} from '../src/places.js'
import {items,contents} from '../src/items.js'
import {guns,weapons,starterIds} from '../src/field-kit.js'
import {checkSource} from '../tools/stock-audit.mjs'
import {flat,world} from './fixture.mjs'

const rows=bag=>Object.keys(bag)
const launcher=k=>guns[k]?.family==='launcher'
const combat=new Set([...starterIds,...Object.keys(weapons),'grenade','sword'])
const check=(bag,f)=>{
  assert.ok(rows(bag).length,f.id)
  for(const k of rows(bag))assert.ok(items[k]&&Number.isSafeInteger(bag[k])&&bag[k]>0,f.id+' / '+k)
}
test('ordinary sources and their independent supplements cannot issue unassigned equipment',()=>{
  for(const kind of rows(pools))for(let i=0;i<400;i++){
    const f={id:'ordinary/'+i,kind}
    const basic=contents(f.id,kind,330)
    check(basic,f)
    assert.ok(!rows(basic).some(restricted))
    assert.ok(!rows(stockFor(f,330,10)).some(restricted))
  }
  for(const place of [...rows(homes),...rows(trades)])for(const fitting of [
    'shelf','rack','market','fridge','bench','washbasin','till','industrial','displayCase',
    'bookcase','files','desk','counter','trunk','wardrobe','clothing','cabinet','pallet'
  ])for(let i=0;i<8;i++){
    const f={id:place+'/'+fitting+i,kind:i%2?'parts':'crate',place,fitting}
    const bag=stockFor(f,752),high=stockFor(f,752,10)
    check(bag,f)
    assert.deepEqual(stockFor(f,752),bag)
    const allowed=implementsByUse[implementUse(f)]??[]
    for(const k of rows(high))if(restricted(k))assert.ok(allowed.includes(k),f.id+' / '+k)
    for(const k of rows(bag))assert.ok(high[k]>=bag[k],f.id+' / '+k)
  }
  const injection=Object.fromEntries([...combat,'ammo','vaultRation','vaultSerum'].map(id=>[id,1]))
  assert.deepEqual(addStock({id:'locker',kind:'crate'},injection,1),{})
  assert.deepEqual(stockFor({id:'future',kind:'unregistered'},15),{})
  assert.deepEqual(stockFor({id:'future',kind:'constructor'},15),{})
})

test('household entrance trunks and bags add one melee weapon about 55% of the time',t=>{
  const places=rows(homes),seen=new Set()
  let armed=0
  for(let i=0;i<5000;i++){
    const room='street/'+i
    const f={id:room+'/shelf',room,fitting:'shelf',kind:'home',place:places[i%places.length]}
    const bag=stockFor(f,142),high=stockFor(f,142,10)
    const extra=rows(bag).filter(restricted)
    assert.ok(extra.length<=1&&rows(bag).length>extra.length)
    assert.deepEqual(rows(high).filter(restricted),extra)
    if(extra.length){
      const [id]=extra
      assert.equal(items[id].slot,'blade')
      assert.equal(bag[id],1)
      assert.ok(surfaceGoods(f).includes(id))
      seen.add(id);armed++
    }
  }
  t.diagnostic(armed+' armed homes in 5,000 searches')
  assert.ok(armed>2600&&armed<2900)
  assert.deepEqual(seen,new Set(implementsByUse.household))
  const f={id:'flat/shelf',room:'flat',kind:'home',fitting:'shelf',place:'meal'}
  assert.equal(stopOdds()(f)('fw108')[1],.55*2/6)
  for(const change of [{post:true},{storage:true},{fitting:'desk'},{fitting:'cabinet'},{counter:true}])
    assert.equal(implementUse({...f,...change}),undefined)
})

test('physical fittings outrank the premises even on the same seed',()=>{
  for(const [fitting,place,expect] of [
    ['fridge','butcher','chilledMeat'],['fridge','bakery','dairy'],['fridge','medical','dispensary'],
    ['desk','auto','paper'],['files','clothes','paper'],['till','hardware','till'],['bookcase','bakery','books'],
    ['fridge','electronics','cold'],['fridge','radio','pantry'],['wardrobe','butcher','clothes']
  ]){
    const f={fitting,id:'one',place,kind:'parts'}
    const allowed=fittings[expect]||pools[expect]
    assert.equal(fixtureStock(f),allowed)
    for(let seed=0;seed<100;seed++){
      const bag=stockFor(f,seed,10)
      if(fitting==='till')assert.ok(bag.coins)
      for(const k of rows(bag))assert.ok(allowed.includes(k)||expect==='clothes'&&items[k].slot,fitting+' / '+place+' / '+k)
    }
  }
  const post={id:'home/shelf',kind:'library',place:'radio',fitting:'shelf',post:true}
  for(let seed=0;seed<100;seed++)assert.ok(rows(stockFor(post,seed)).every(k=>fittings.mail.includes(k)))
})

test('the stock audit requires an empty private bread box and a stocked public bakery counter',()=>{
  const room='bakery/level/1'
  const box={room,id:room+'/breadBox',name:'Bread box',fitting:'breadBox',storage:true,capacity:6}
  checkSource(box,stockFor(box,17))
  assert.throws(()=>checkSource(box,{bread:1}),/private bread box/)
  assert.throws(()=>checkSource({...box,storage:false},{}),/invalid bread box/)
  assert.throws(()=>checkSource({id:room+'/shelf',place:'bakery',fitting:'shelf',name:'Counter'},{}),/empty/)
})

test('release audit reports the path and item that breached the rules',()=>{
  const ordinary={id:'south/drawer',fitting:'cabinet',place:'office',name:'Desk'}
  assert.throws(()=>checkSource(ordinary,{letter:1,comet:1}),/south\/drawer.*Desk.*comet/)
  assert.throws(()=>checkSource({...ordinary,metro:true,reserve:'lab',stock:'arsenal',depth:32},{fw180:1}),/fw180/)
  assert.throws(()=>checkSource({...ordinary,metro:true,stock:'vaultArms'},{fw164:1}),/fw164/)
  assert.throws(()=>checkSource(ordinary,{missing:1}),/missing/)
  assert.throws(()=>checkSource(ordinary,{water:0}),/water/)
})

test('the full field collection is obtainable through actual issue, trade, work and reserve paths',()=>{
  const seen=new Set(),sources=[
    ...['police','weapons','fire_station'].map(business=>({fitting:'shelf',...frontStock({business})})),
    ...['restaurant','butcher','medical','salon','hardware','auto','florist','farm','pavilion','pub'].map(place=>({place,fitting:'shelf'})),
    {place:'auto',business:'bicycle',fitting:'bench'},{company:0,fitting:'dispatch'},
    ...['response','civilDefence','vaultRescue','vaultArms'].map(stock=>({stock,metro:true})),
    ...[16,24,32,40].map(depth=>({stock:'arsenal',metro:true,reserve:'military',depth}))
  ]
  for(const source of sources)for(let i=0;i<640;i++){
    const f={id:'spot/'+i,kind:'crate',...source}
    const bag=stockFor(f,180)
    checkSource(f,bag)
    for(const k of rows(bag)){
      if(combat.has(k))seen.add(k)
      if(launcher(k))assert.ok(f.metro&&f.stock==='arsenal'&&f.depth>=32,f.id+' / '+k)
      if(issue.bottom.includes(k))assert.equal(f.depth,40)
      if(issue.deep.includes(k))assert.ok(f.depth>=32)
      if(issue.demolition.includes(k))assert.ok(f.depth>=24)
    }
  }
  assert.deepEqual([...combat].filter(k=>!seen.has(k)),[])
})

test('a reserve requires both a known branch and the right type of sealed case',()=>{
  const f={id:'case',metro:true,stock:'arsenal',kind:'crate',depth:40,reserve:'depot'}
  for(const change of [{metro:false},{stock:'unknown'},{depth:41},{reserve:'mystery'},{reserve:'constructor'}])
    assert.deepEqual(stockFor({...f,...change},45),{})
  for(const stock of ['aid','supply','relic','arsenal'])for(let i=0;i<32;i++){
    const box={...f,stock},bag=stockFor(box,i)
    assert.deepEqual(bag,stockFor(box,i,10))
    if(stock!=='arsenal')assert.ok(!rows(bag).some(launcher))
  }
})

test('authored, cached, emptied and deposited contents survive the new stock rules',()=>{
  const f={id:'house/drawer',kind:'parts',fitting:'cabinet',place:'coffee'}
  const g=world({testKit:false})
  assert.deepEqual(g.peekLoot({...f,pickup:'latte'}),{latte:1})
  assert.deepEqual(g.peekLoot({...f,storage:true}),{})
  const old={comet:1,ammo:14,wire:2}
  g.cache[f.id]=old
  assert.deepEqual(g.peekLoot(f),old)
  const h=world({saved:structuredClone(g.snapshot())})
  assert.deepEqual(h.peekLoot(f),old)
  h.cache[f.id]={}
  assert.deepEqual(h.peekLoot(f),{})
  const t=flat()
  t.containers.push({...f,p:[0,-8],y:.74},{id:'wash',kind:'wash',p:[0,-12],y:.7})
  const mission=world({testKit:false},t)
  mission.readyAtSpawn()
  assert.equal(mission.mission.cache,'signal/box')
  assert.equal(mission.mission.shipment,true)
  assert.ok(!mission.peekLoot(f).warden)
  // A saved mission may still name a pre-overhaul cabinet.
  mission.mission.cache=f.id
  delete mission.mission.shipment
  const postal=mission.peekLoot(f)
  assert.ok(postal.cell&&postal.fuse&&!postal.warden&&!postal.ammo)
})

test('the atlas supplies real storefronts and only their signed ground-floor display carries issued gear',()=>{
  const land=new Land(new World('Halcyon',{cacheScale:.25}))
  for(const [x,z,business,key] of [[7,702,'weapons','sporting'],[0,2,'police','police'],[22,614,'fire_station','rescue']]){
    const d=land.generate(x,z,0,'survival')
    const room=d.rooms.find(r=>r.business===business)
    assert.ok(room,business)
    const fixtures=d.containers.filter(f=>f.room===room.id)
    const tagged=fixtures.filter(f=>f.issue)
    assert.equal(tagged.length,1)
    const [front]=tagged
    assert.equal(front.fitting,'shelf')
    assert.equal(front.issue,key)
    assert.equal(front.name,room.name)
    assert.equal(front.issueName,frontStock(room).issueName)
    assert.equal(frontStock({...room,level:1}),undefined)
    for(const f of fixtures)for(let seed=1;seed<=8;seed++){
      const bag=stockFor(f,seed)
      const armed=f===front&&key!=='rescue'
      assert.equal(rows(bag).some(k=>Object.hasOwn(guns,k)),armed)
      assert.equal(!!bag.ammo,armed)
      assert.ok(!rows(bag).some(launcher))
    }
  }
})
