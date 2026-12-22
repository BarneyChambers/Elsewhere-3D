import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {items,recipeFor,preparations} from '../src/items.js'
import {stockFor} from '../src/local-stock.js'
import {surfaceGoods,sourceIndex} from '../src/stock/sources.js'
import {marketDay} from '../src/trade.js'
import {groceries,pantryMeals} from '../src/food/pantry.js'
import {rationBatch,sip} from '../src/food-props.js'
import {pantryArt} from '../src/item-art/pantry.js'
import {balanced} from '../src/wellbeing.js'
import {contentCatalogue,checkContent} from '../tools/content-catalogue.mjs'

const goods=groceries.map(([k])=>k),dishes=pantryMeals.map(([k])=>k)
test('all pantry ingredients are stocked, listed at an eligible door and used by at least one meal',()=>{
  const available=new Set(),sold=new Set()
  for(const place of ['grocery','restaurant','coffee','butcher','bakery','pub','meal']){
    for(const fitting of ['shelf','bench','cabinet','fridge','rack']){
      for(let n=0;n<120;n++){
        const f={id:'pantry/'+n,place,fitting,kind:'food'}
        const possible=new Set(surfaceGoods(f))
        for(const id of Object.keys(stockFor(f,245))){
          if(!goods.includes(id))continue
          assert.ok(possible.has(id),place+' '+fitting+' '+id)
          available.add(id)
        }
      }
    }
    for(let day=1;day<=50;day++)for(const id of Object.keys(marketDay({day,trades:{},seedInt:5},{place,id:'vendor'}).shelf))sold.add(id)
  }
  for(const id of goods){
    assert.ok(available.has(id),id)
    assert.ok(sold.has(id),id)
    assert.ok(preparations.some(r=>r.skill==='cook'&&r.cost[id]),id)
    assert.ok(sourceIndex().has(id),id)
  }
  assert.ok(sourceIndex().get('honey').get('Specialists').has('Apiary'))
})
test('packets cannot be eaten raw, and a full meal restores the food groups of its ingredients',()=>{
  const g=world({testKit:false})
  for(const id of goods.filter(k=>items[k].ingredient)){
    g.bag={[id]:1}
    assert.equal(g.use(id),false,id)
    assert.equal(g.bag[id],1)
  }
  g.bag={...recipeFor('tunaRice-fish').cost}
  assert.ok(g.craft('tunaRice-fish'))
  assert.deepEqual(g.bag,{tunaRice:2})
  g.food=10
  assert.ok(g.use('tunaRice'))
  assert.equal(g.food,38)
  assert.ok(balanced(g))
  assert.equal(g.illness,0)
})
test('cold and hot recipes honor heat, deliver whole servings and round-trip the expiry, batch count and eating gesture',()=>{
  let cold=0
  for(const id of [...dishes,'bread']){
    const g=world({testKit:false})
    const r=recipeFor(id)
    g.bag={...r.cost}
    if(r.fire){
      assert.equal(g.craft(id),false,id)
      assert.deepEqual(g.bag,r.cost)
      g.structures.push({type:'fire',p:[0,0],until:g.clock+40})
    }else cold++
    assert.ok(g.craft(id),id)
    assert.deepEqual(g.bag,{[id]:r.n},id)
    const next=world({saved:structuredClone(g.snapshot())})
    assert.equal(next.prepared[id],r.n)
    if(items[id].perish)assert.equal(next.perishable[id],g.clock+items[id].perish,id)
    else assert.equal(next.perishable[id],undefined)
    next.food=next.water=20
    assert.ok(next.use(id),id)
    assert.equal(next.gesture.item,id)
    assert.equal(next.gesture.drink,sip(id))
    assert.equal(next.illness,0)
  }
  assert.equal(cold,7)
})
test('the held models have unique finite geometry and every pantry entry has its own ink drawing',()=>{
  const meshes=new Set(),ids=[...goods,...dishes]
  assert.deepEqual(new Set(Object.keys(pantryArt)),new Set(ids))
  for(const id of ids){
    const {data,indices}=rationBatch(id)
    assert.ok(indices.length&&data.every(Number.isFinite),id)
    const buffer=Buffer.from(data.buffer,data.byteOffset,data.byteLength).toString('base64')
    assert.ok(!meshes.has(buffer),id)
    meshes.add(buffer)
  }
})
test('nutrition checks reject non-numeric hydration, impossible risk, timers and inaccessible effects',()=>{
  for(const [id,key,value] of [['salt','food',1],['cream','water',null],['bacon','risk',130],
    ['broth','warmth',Infinity],['dal','perish',0],['salt','ingredient',1],['pasta','ingredient',false]]){
    const data=contentCatalogue()
    data.items[id][key]=value
    assert.throws(()=>checkContent(data),new RegExp('items\\.'+id))
  }
})
