import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {stockFor} from '../src/local-stock.js'
import {items,recipeFor} from '../src/items.js'
import {marketDay} from '../src/trade.js'
import {houseSpecials,kitchenRecipes,specialMenus} from '../src/food/kitchens.js'
import {markets} from '../src/food/seasonings.js'
import {kitchenArt} from '../src/item-art/kitchens.js'
import {counterModel} from '../src/item-models/counter.js'
import {fixtureStock} from '../src/stock/fixtures.js'
import {merchantFor} from '../src/stock/merchants.js'
import {kitchenStock,restaurants} from '../src/stock/kitchens.js'
import {sourceIndex,surfaceGoods} from '../src/stock/sources.js'
import {supplyRegion,localDish,regionalTables} from '../src/stock/regional-food.js'
import {displayFor} from '../src/stock/displays.js'
import {validateSurvivor} from '../src/survivor-save.js'
import {contentCatalogue,checkContent} from '../tools/content-catalogue.mjs'

test('each of the four restaurant signs determines the entire table menu and the six daily offers',()=>{
  const index=sourceIndex()
  assert.deepEqual(Object.keys(restaurants),Object.keys(specialMenus))
  for(const [cuisine,r] of Object.entries(restaurants)){
    const id='shop/'+cuisine
    const room={id,cuisine,marketRegion:'ru',store:true}
    const region=supplyRegion(room,'restaurant')
    const shelf={id:id+'/shelf',place:'restaurant',region,cuisine,counter:true,fitting:'shelf'}
    assert.notEqual(region,'ru')
    assert.equal(merchantFor(shelf),r.seller)
    assert.deepEqual(localDish(shelf),r.plates)
    assert(specialMenus[cuisine].every(([k])=>r.plates.includes(k)))
    const loose=new Set(),sold=new Set(),requests=new Set()
    for(let day=1;day<=128;day++){
      const table=displayFor({...room,salt:day},'restaurant')
      assert.equal(table.line,'menu_'+cuisine)
      loose.add(table.item)
      const {shelf:wares,wanted}=marketDay({day,seedInt:71,trades:{}},shelf)
      assert.equal(Object.keys(wares).length,6)
      assert(r.plates.some(k=>wares[k]))
      assert(!wares[wanted])
      requests.add(wanted)
      for(const k of Object.keys(wares))sold.add(k)
    }
    assert.deepEqual(loose,new Set(r.plates))
    assert.deepEqual(sold,new Set([...markets[region],...r.seller.wares]))
    assert.deepEqual(requests,new Set(r.seller.wanted))
    for(const k of loose)assert(index.get(k).get('On tables').has(r.seller.label))
    for(const k of sold)assert(index.get(k).get('For sale').has(r.seller.label))
  }
})

test('delivered seasonings, chilled food, cupboard stores and prep ingredients stay on their own fittings',()=>{
  const sites={shelf:'shelf',bench:'bench',cabinet:'store',fridge:'chilled'}
  for(const [cuisine,r] of Object.entries(restaurants)){
    const region=supplyRegion({id:'test',store:true,marketRegion:'ar',cuisine},'restaurant')
    for(const [fitting,kind] of Object.entries(sites)){
      const f={id:'dinner/'+fitting,kind:'shop',place:'restaurant',region,cuisine,fitting}
      assert.equal(fixtureStock(f),r[kind])
      const list=surfaceGoods(f),rolled=new Set()
      for(let seed=0;seed<128;seed++)for(const [k,n] of Object.entries(stockFor(f,seed))){
        assert(list.includes(k),k)
        if(items[k].group!=='Provisions')continue
        if(markets[region].includes(k)){
          assert.notEqual(fitting,'fridge')
          assert.equal(n,1)
        }else rolled.add(k)
      }
      assert.deepEqual(rolled,new Set(r[kind]))
    }
    const f={region,cuisine,fitting:'cabinet',place:'restaurant'}
    for(const extra of [{place:'meal'},{company:1},{cuisine:'local'},{fitting:'mail'},{workwear:'kitchen'},
      {post:true},{stall:'fish'},{pickup:'margherita'},{reserve:true},{storage:true},{metro:true},{cuisine:'__proto__'}])
      assert.equal(kitchenStock({...f,...extra}),undefined)
  }
})

test('every home special and every signed dish can be cooked, saved, served and eaten anywhere',()=>{
  assert.equal(new Set(kitchenRecipes.map(([id])=>id)).size,32)
  assert.deepEqual(Object.keys(houseSpecials).sort(),Object.keys(markets).sort())
  for(const [region,[k]] of Object.entries(houseSpecials))
    assert.equal(regionalTables['dining_'+region].ids[1],k)
  for(const [id,,,,,,cost,n] of kitchenRecipes){
    assert(kitchenArt[id]&&counterModel(id)&&counterModel(id,true),id)
    const g=world({testKit:false}),recipe=recipeFor(id)
    assert.deepEqual(recipe.cost,cost)
    g.bag={...cost}
    assert(!g.craft(id))
    assert.deepEqual(g.bag,cost)
    g.structures.push({id:'camp/1',type:'fire',p:[1,0],y:0,u:[1,0],w:1.06,d:1.06,h:.44,until:g.clock+60})
    assert(g.craft(id),id)
    assert.deepEqual(g.bag,{[id]:n})
    const next=world({saved:validateSurvivor(structuredClone(g.snapshot()))})
    const dish=items[id]
    assert.equal(next.perishable[id],g.clock+dish.perish)
    next.food=next.water=next.warmth=25
    assert(next.use(id),id)
    assert.equal(next.food,25+dish.food)
    assert.equal(next.water,25+dish.water)
    assert.equal(next.warmth,25+(dish.warmth||0))
    assert.equal(next.bag[id],n-1)
  }
})

test('the export rejects desynchronised, duplicated or restricted restaurant stock',()=>{
  for(const edit of [m=>delete m.pizza,m=>m.pizza.seller.wares.shift(),m=>m.pizza.plates.pop(),
    m=>m.asian.seller.wanted.push('potstickers'),m=>m.italian.store.push('ammo'),m=>m.pizza.shelf.push('ghee'),
    m=>m.indian.bench.push('potato'),m=>m.indian.chilled.push('turmeric')]){
    const data=contentCatalogue()
    edit(data.supply.markets.restaurants)
    assert.throws(()=>checkContent(data),/markets/)
  }
})
