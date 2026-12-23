import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {items,recipeFor} from '../src/items.js'
import {stockFor} from '../src/local-stock.js'
import {dyes,transfers,dyeIds,printIds} from '../src/wardrobe/dyestuff.js'
import {patterns} from '../src/wardrobe/catalogue.js'
import {dyeArt} from '../src/item-art/dyestuff.js'
import {counterModel} from '../src/item-models/counter.js'
import {sourceIndex,surfaceGoods} from '../src/stock/sources.js'
import {marketDay} from '../src/trade.js'
import {craftPlan} from '../src/craft-plan.js'
import {displayFor} from '../src/stock/displays.js'

const ids=[...dyeIds,...printIds]
test('each dye or transfer has a living source, a separate recipe, a drawing and two counter meshes',()=>{
  const guide=sourceIndex()
  assert.equal(dyeIds.length,12)
  assert.equal(printIds.length,8)
  assert.equal(new Set(Object.values(dyes).map(r=>r[1])).size,dyeIds.length)
  assert.equal(new Set(Object.values(transfers).map(r=>r[1])).size,printIds.length)
  for(const id of ids){
    assert(dyeArt[id]&&counterModel(id)&&counterModel(id,true),id)
    for(const line of ['On tables','For sale','Specialists'])
      assert(guide.get(id).get(line).has('Tailoring supplies'),id)
    assert.equal(items[id].group,'Supplies')
    const g=world({testKit:false}),recipe=recipeFor(id)
    const ink=dyeIds.includes(id)
    if(!ink)assert(patterns.includes(transfers[id][1]))
    assert.equal(recipe.fire,ink)
    assert.equal(recipe.bench,!ink)
    const parts=(dyes[id]||transfers[id])[3]
    assert.deepEqual(recipe.cost,parts)
    g.bag={...parts}
    assert(!g.craft(id))
    assert.deepEqual(g.bag,parts)
    assert(!craftPlan(g,recipe,1,ink,!ink).reason)
    assert.deepEqual(craftPlan(g,recipe,1,ink,!ink).delta,
      {...Object.fromEntries(Object.entries(parts).map(([k,n])=>[k,-n])),[id]:2})
  }
})

test('tailors trade, display and store the whole range and no dye leaks into restaurant or domestic kitchen cabinets',()=>{
  const room={id:'sewing',business:'tailor',store:true}
  const f={...room,place:'clothes',id:'sewing/1',fitting:'shelf',kind:'shop',counter:true}
  const stocked=new Set(),sold=new Set(),seen=new Set()
  const possible=surfaceGoods(f)
  const pools=['restaurant','meal','medical','garage','letters','radio']
  for(const place of pools){
    const goods=surfaceGoods({id:'site/1',place,kind:'home',fitting:'cabinet'})
    assert(!ids.some(k=>goods.includes(k)),place)
  }
  for(let day=1;day<=512;day++){
    const bag=stockFor(f,day)
    const offer=marketDay({seedInt:31,trades:{},day},f)
    const display=displayFor({...room,salt:day},f.place)
    for(const k of ids){
      assert(possible.includes(k),k)
      if(bag[k])stocked.add(k)
      if(offer.shelf[k])sold.add(k)
      if(display.item===k)seen.add(k)
    }
  }
  for(const found of [stocked,sold,seen])assert.deepEqual(found,new Set(ids))
})
