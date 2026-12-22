import test from 'node:test'
import assert from 'node:assert/strict'
import {flat,world} from './fixture.mjs'
import {World} from '../Elsewhere/src/world.js'
import {Land} from '../src/tiles.js'
import {Batch} from '../src/mesh.js'
import {stockFor} from '../src/local-stock.js'
import {gatheringFor,harvests,bushHarvest,treeHarvest,fieldHarvest} from '../src/stock/gathering.js'
import {tableRates} from '../src/stock/drop-table.js'
import {sourceIndex,surfaceGoods,supplyLeads} from '../src/stock/sources.js'
import {specialtyFor} from '../src/stock/specialties.js'
import {wildDishes,berryTones,nutKinds,wildFruit} from '../src/food/wild.js'
import {drawBerries} from '../src/food/picking.js'
import {rationBatch} from '../src/food-props.js'
import {newGrowth} from '../src/fieldwork.js'
import {items,preparations,recipeFor} from '../src/items.js'
import {takeNearby} from '../src/vicinity.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {contentCatalogue,checkContent} from '../tools/content-catalogue.mjs'

test('climate and model species select only local harvests without a second draw at search time',()=>{
  const species=new Set()
  for(const [env,cover,choices] of [
    [{temperature:.6},'taiga',['currant','blueberry','berry','cloudberry']],
    [{temperature:.46},'garden',['berry','blueberry','blackberry','raspberry','currant']],
    [{temperature:.63},'rainforest',['mulberry','blackberry','berry']],
    [{moisture:.14},'steppe',['mulberry','berry']]
  ]){
    const grown=new Set()
    for(let i=0;i<220;i++){
      const key=bushHarvest('bush/'+i,123,env,cover)
      grown.add(key)
      const [id]=Object.keys(harvests[key].stock)
      species.add(id)
      assert.ok(stockFor({id:'bush/'+i,kind:'berry',gathering:key},787)[id]>=2)
    }
    assert.deepEqual(grown,new Set(choices))
  }
  assert.deepEqual(species,new Set(Object.keys(berryTones)))
  const orchard=latitude=>new Set(Array.from({length:120},(_,i)=>fieldHarvest({
    id:'fruit/'+i,p:[[0,latitude]],tags:{landuse:'orchard'}
  },117,'row',false)))
  assert.deepEqual(orchard(20),new Set(['orange','lemon','pear','guava','fig']))
  assert.deepEqual(orchard(-4200000),new Set(['apple','pear','plum','peach']))
  assert.equal(treeHarvest('test',0,'date'),'dates')
  assert.equal(treeHarvest('test',0,'palm'),'coconut')
  assert.equal(treeHarvest('test',0,'pine'),'pine')
  assert.equal(treeHarvest('test',0,'bare'),'copse')
})

test('a streamed street pallet is a one-time source of timber and cannot regrow as a plant',()=>{
  const w=new World('Halcyon'),land=new Land(w)
  const coarse=land.generate(1,0,0,'survival','coarse'),full=land.generate(1,0,0,'survival')
  const pallet=full.containers.find(f=>f.stock==='pallet')
  assert.equal(specialtyFor(pallet),'pallet')
  assert.equal(gatheringFor(pallet),undefined)
  for(let i=0;i<200;i++){
    const bag=stockFor(pallet,i)
    assert.ok(bag.wood>=1)
    for(const key of Object.keys(bag))assert.ok(['wood','thread','scrap'].includes(key))
  }
  const d=flat(),f={...pallet,p:[0,-1.3],y:.3}
  d.containers.push(f)
  const g=world({testKit:false},d)
  g.cache[f.id]={wood:1}
  assert.equal(takeNearby(g,f.id,'wood',1),1)
  g.clock+=60*120
  assert.deepEqual(g.harvest.regrowth,{})
  assert.deepEqual(g.peekLoot(f),{})
  const [a,b]=full.containers.filter(c=>c.sprays)
  assert.equal(a.gathering,'raspberry')
  assert.equal(b.gathering,'blackberry')
  for(const f of [a,b,pallet])assert.deepEqual(coarse.containers.find(c=>c.id===f.id),f)
})

test('a handful left on the branch, a harvested bush and renewed fruit each match the saved inventory',()=>{
  const d=flat(),id='bush/17/8',f={id,kind:'berry',p:[0,-1.3],y:.45,gathering:'currant',
    sprays:[[.31,.87,0],[0,.7,.3],[-.2,.5,-.3]]}
  d.containers.push(f)
  const g=world({testKit:false},d)
  const visible=g=>g.renderObjects().find(o=>o.type==='fruit')
  assert.equal(visible(g).crop,'currant')
  const m=new Batch()
  drawBerries(m,visible(g))
  const geo=m.bake()
  assert.ok(geo.indices.length&&geo.data.every(Number.isFinite))
  assert.deepEqual(g.cache,{})
  assert.equal(supplyLeads(g).get('currant').name,'Pick redcurrants')
  g.cache[id]={currant:2,herbs:1}
  assert.equal(takeNearby(g,id,'currant',1),1)
  assert.ok(visible(g))
  assert.equal(takeNearby(g,id,'currant',1),1)
  assert.equal(visible(g),undefined)
  assert.deepEqual(g.harvest.regrowth,{})
  assert.equal(takeNearby(g,id,'herbs',1),1)
  const h=world({testKit:false,saved:validateSurvivor(structuredClone(g.snapshot()))},d)
  h.clock=h.harvest.regrowth[id]-1
  assert.equal(visible(h),undefined)
  h.clock++
  assert.equal(visible(h).crop,'currant')
  assert.deepEqual(h.peekLoot(f),{currant:2})
  assert.deepEqual(h.cache[id],{})
  assert.deepEqual(surfaceGoods(f,true),['currant'])
  h.cache[id]={berries:1}
  assert.equal(visible(h),undefined)
  assert.deepEqual(h.peekLoot(f),{berries:1})
})

test('woodland rates, skill exclusion, regrowth and local guide match even with a fruit bundle',()=>{
  for(const [key,t] of Object.entries(harvests))if(t.kind==='woodland'){
    const f={id:'test/'+key,kind:'woodland',gathering:key}
    assert.deepEqual(tableRates(t,0),tableRates(t,10))
    assert.equal(tableRates(t).wood.units,2.5)
    for(let seed=0;seed<40;seed++){
      const bag=stockFor(f,seed)
      assert.deepEqual(bag,stockFor(f,seed,10))
      assert.ok(bag.wood>=2)
      assert.ok(Object.keys(bag).every(k=>surfaceGoods(f).includes(k)))
    }
    assert.deepEqual(Object.keys(newGrowth(f)),surfaceGoods(f,true))
  }
  assert.deepEqual(newGrowth({kind:'woodland',gathering:'windfall'}),{wood:1})
  assert.deepEqual(newGrowth({kind:'woodland',gathering:'pine'}),{wood:1,pineNuts:1})
  const data=contentCatalogue()
  data.supply.harvests.pine.regrowth.herbs=1
  assert.throws(()=>checkContent(data),/pine.regrowth.herbs/)
})

test('all new foods have a findable source, a distinct serving and a use in the kitchen',()=>{
  const raw=[...wildFruit.map(([id])=>id),...nutKinds]
  const ids=[...raw,...wildDishes.map(([id])=>id)],shapes=new Set()
  for(const id of ids){
    assert.ok(sourceIndex().has(id),id)
    if(raw.includes(id))assert.ok(preparations.some(r=>r.cost[id]),id)
    const {data,indices}=rationBatch(id)
    assert.ok(indices.length&&data.every(Number.isFinite),id)
    assert.ok(!shapes.has(data.join(',')),id)
    shapes.add(data.join(','))
  }
  const products=new Set([...wildDishes.map(([id])=>id),'jam','nuts','trailcakes','orchard'])
  for(const {id,key} of preparations)if(products.has(id)){
    const g=world({testKit:false}),r=recipeFor(key??id)
    assert.ok(items[r.id])
    g.bag={...r.cost}
    if(r.fire)g.structures.push({type:'fire',p:[0,0],until:g.clock+30})
    assert.ok(g.craft(key??id),key??id)
    assert.deepEqual(g.bag,{[id]:r.n})
  }
})
