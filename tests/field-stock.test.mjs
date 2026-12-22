import test from 'node:test'
import assert from 'node:assert/strict'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {hash,tile,centroid} from '../src/geo.js'
import {stockFor} from '../src/local-stock.js'
import {fieldHarvest,gatheringFor,harvests} from '../src/stock/gathering.js'
import {stockName} from '../src/stock/specialties.js'
import {supplyLeads,surfaceGoods} from '../src/stock/sources.js'
import {checkSource} from '../tools/stock-audit.mjs'
import {contentCatalogue,checkContent} from '../tools/content-catalogue.mjs'
import {flat,world} from './fixture.mjs'
import {validateSurvivor} from '../src/survivor-save.js'
import {items,recipeFor} from '../src/items.js'
import {takeNearby} from '../src/vicinity.js'
import {fieldGoods,millMeals} from '../src/food/milling.js'

const patch=(gathering,meta={})=>({id:'patch/'+gathering,kind:'crops',p:[0,-1.3],y:.38,gathering,...meta})
const parcel=(landuse,crop)=>({id:'field',p:[[17,4800000]],tags:{landuse},polder:crop&&{crop}})
test('the same field or orchard keeps its assigned crop and every mapped lowland crop wins over the generic appearance',()=>{
  for(const [tag,id] of Object.entries({wheat:'wheat',barley:'rawBarley',sugar_beet:'sugarBeet',potato:'potato',flax:'flax',rapeseed:'rapeseed'})){
    for(const grain of [true,false]){
      const key=fieldHarvest(parcel('farmland',tag),72,'here',grain)
      assert.ok(stockFor(patch(key),72)[id]>=2,tag)
    }
  }
  for(let i=0;i<100;i++){
    assert.equal(fieldHarvest(parcel('vineyard'),i,'here',false),'grapes')
    for(const land of ['orchard','farmland']){
      const f=parcel(land)
      const a=fieldHarvest(f,i,'north',true)
      assert.equal(a,fieldHarvest(f,i,'south',true))
      if(land==='orchard')assert.ok(['apple','pear','plum','peach'].includes(a))
      else assert.ok(['barley','oats','rye','wheat'].includes(a))
    }
  }
})
test('actual grain and leafy parcels stream identical labels and only yield their assigned table',()=>{
  for(const [name,x,z,n] of [['Halcyon',6608036,3252608,28],['Snowdrops',6766964,2880172,22]]){
    const land=new Land(new World(name)),i=tile(x),j=tile(z)
    const d=land.generate(i,j,0,'survival')
    const crops=d.containers.filter(f=>f.kind==='crops')
    assert.equal(crops.length,n)
    const reload=land.generate(i,j,0,'survival','coarse')
    for(const f of crops){
      const table=gatheringFor(f)
      assert.equal(stockName(f),table.name)
      assert.equal(stockName(reload.containers.find(g=>g.id===f.id)),table.name)
      const bag=stockFor(f,hash(name))
      checkSource(f,bag)
      const expected=Object.keys(table.stock)
      assert.ok(expected.some(k=>bag[k]>=2))
      assert.ok(Object.keys(bag).every(k=>surfaceGoods(f).includes(k)))
    }
  }
})
test('all six reclaimed coast crops are pickable on their own rows, including flax and sugar beet',()=>{
  const w=new World('Halcyon'),land=new Land(w),seen=new Set()
  for(const f of w.lowlands().plots){
    const tag=f.polder.crop
    if(seen.has(tag))continue
    const [i,j]=centroid(f.p).map(tile)
    const d=land.generate(i,j,0,'survival')
    const rows=d.containers.filter(c=>c.id.startsWith(f.id+'/harvest/'))
    assert.ok(rows.length,tag)
    assert.equal(new Set(rows.map(r=>r.id)).size,rows.length)
    for(const row of rows){
      assert.equal(row.gathering,fieldHarvest(f,0,'unused',false))
      assert.deepEqual(row.p.map(tile),[i,j])
      checkSource(row,stockFor(row,hash('Halcyon')))
    }
    seen.add(tag)
  }
  assert.equal(seen.size,6)
})

test('natural tables preserve baseline yields with more skill and cannot take over other fixtures',()=>{
  for(const [key,table] of Object.entries(harvests)){
    const f=patch(key,{kind:table.kind})
    for(const extra of [{metro:true},{storage:true},{reserve:true},{fitting:'shelf'},{pickup:'beans'},{kind:'home'}])
      assert.ok(!gatheringFor({...f,...extra}))
    const possible=new Set(surfaceGoods(f))
    for(let seed=0;seed<60;seed++){
      const low=stockFor(f,seed),high=stockFor(f,seed,10)
      checkSource(f,low);checkSource(f,high)
      for(const [id,n] of Object.entries(low))assert.ok(possible.has(id)&&high[id]>=n)
    }
  }
  assert.equal(gatheringFor(patch('constructor')),undefined)
  assert.throws(()=>checkSource(patch('grapes'),{grapes:2,wheat:1}),/wheat/)
})
test('partly picked sites keep saved contents and only regrown units can become fresh map leads',()=>{
  const field=patch('grapes'),d=flat()
  d.containers.push(field)
  const g=world({testKit:false},d)
  assert.equal(supplyLeads(g).get('grapes').name,'Pick grapes')
  assert.deepEqual(g.cache,{})
  // A cache created in a previous release can still hold the old mixed harvest.
  g.cache[field.id]={greens:2}
  assert.equal(takeNearby(g,field.id,'greens',1),1)
  assert.deepEqual(g.peekLoot(field),{greens:1})
  assert.ok(!supplyLeads(g).has('grapes'))
  assert.equal(takeNearby(g,field.id,'greens',1),1)
  const h=world({saved:validateSurvivor(structuredClone(g.snapshot()))},d)
  h.clock=h.harvest.regrowth[field.id]-1
  assert.ok(!supplyLeads(h).has('grapes'))
  h.clock++
  assert.ok(supplyLeads(h).has('grapes'))
  assert.ok(!supplyLeads(h).has('herbs')&&!supplyLeads(h).has('worms'))
  assert.deepEqual(h.peekLoot(field),{grapes:2})
  assert.deepEqual(h.cache[field.id],{})
  assert.equal(takeNearby(h,field.id,'grapes',1),1)
  assert.equal(h.perishable.grapes,h.clock+items.grapes.perish)
  assert.equal(h.harvest.regrowth[field.id],undefined)
})
test('bench, hand and fire processing charge the chosen raw crop and deliver a complete batch',()=>{
  const bench={id:'Mill',kind:'tools',fitting:'bench',p:[0,-1],y:1,name:'Workbench'}
  const used=new Set()
  for(const key of ['flour','barley','sugar','oil','cereal','raisins','thread-flax',...millMeals.map(([id])=>id)]){
    const d=flat(),g=world({testKit:false},d)
    const r=recipeFor(key)
    g.bag={...r.cost}
    for(const k of Object.keys(r.cost))used.add(k)
    if(r.bench||r.fire)assert.ok(!g.craft(key))
    if(r.bench)d.containers.push(bench)
    if(r.fire)g.structures.push({type:'fire',p:[0,0],until:g.clock+30})
    assert.ok(g.craft(key),key)
    assert.deepEqual(g.bag,{[r.id]:r.n},key)
  }
  for(const id of [...fieldGoods.map(([k])=>k),'grapes','flax'])assert.ok(used.has(id),id)
})
test('the authoring check rejects swaps, unrelated supplements, quantity inflation and illegal regrowth',()=>{
  for(const [path,change] of [
    [/grapes.kind/,s=>s.grapes.kind='library'],
    [/wheat.stock/,s=>s.wheat.stock.grapes=4],
    [/wheat.extra/,s=>s.wheat.extra.choices[0].items.ammo=1],
    [/wheat.draws/,s=>s.wheat.draws[1]=200],
    [/wheat.regrowth/,s=>s.wheat.regrowth.rye=2],
    [/wheat.regrowth/,s=>s.wheat.regrowth.wheat=4]
  ]){
    const data=contentCatalogue()
    change(data.supply.harvests)
    assert.throws(()=>checkContent(data),path)
  }
})
