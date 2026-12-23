import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {validateSurvivor} from '../src/survivor-save.js'
import {items,recipeFor} from '../src/items.js'
import {preserves,cupboardStock} from '../src/food/preserves.js'
import {preserveArt} from '../src/item-art/preserves.js'
import {foodGroups} from '../src/food/nutrition.js'
import {mealChoices} from '../src/food/cookbook.js'
import {recipeList,renderCraft} from '../src/recipe-panel.js'
import {stockFor} from '../src/local-stock.js'
import {marketDay} from '../src/trade.js'
import {merchantFor} from '../src/stock/merchants.js'
import {costOf} from '../src/stock/prices.js'
import {sourceIndex,surfaceGoods} from '../src/stock/sources.js'

const heat=g=>g.structures.push({id:'camp/1',type:'fire',p:[1,0],y:0,u:[1,0],w:1.06,d:1.06,h:.44,until:g.clock+60})

test('36 preserves keep on the road and yield exactly one empty crock per jar after a save',()=>{
  const all=Object.values(preserves)
  assert.equal(all.filter(p=>p.jar).length,24)
  assert.equal(all.filter(p=>!p.jar).length,12)
  for(const {id,cost,jar} of all){
    const dish=items[id],recipe=recipeFor(id),g=world({testKit:false})
    assert(preserveArt[id]&&foodGroups(id).includes('produce'),id)
    assert.equal(dish.perish,undefined)
    assert.equal(cost.crock,jar?1:undefined)
    assert.deepEqual(recipe.cost,cost)
    assert(dish.weight<Object.entries(cost).reduce((sum,[k,n])=>sum+n*items[k].weight,0))
    if(jar)assert(dish.weight>items.crock.weight)
    else assert(dish.water<0)
    g.bag={...cost}
    assert(!g.craft(id))
    assert.deepEqual(g.bag,cost)
    heat(g)
    assert(g.craft(id))
    assert.deepEqual(g.bag,{[id]:1})
    const next=world({saved:validateSurvivor(structuredClone(g.snapshot()))})
    assert(!next.perishable[id])
    next.food=next.water=25
    assert(next.use(id))
    assert.equal(next.food,25+dish.food)
    assert.equal(next.water,25+dish.water)
    assert(!next.use(id))
    assert.deepEqual(next.bag,jar?{crock:1}:{})
  }
})

test('each producer stocks its own preserves, with six more confined to home bottling shelves',()=>{
  const locations={orchard:{venue:'press'},apiary:{venue:'honey'},cannery:{venue:'cannery'},deli:{business:'deli'},
    farm:{place:'farm'},bottling:{place:'bottling',kind:'home',counter:false}}
  const index=sourceIndex()
  assert.deepEqual(new Set(Object.values(cupboardStock).flat()),new Set(Object.keys(preserves)))
  for(const [place,keys] of Object.entries(cupboardStock)){
    const f={id:'trial/'+place,place:'grocer',kind:'shop',fitting:'shelf',counter:true,...locations[place]}
    const stocked=surfaceGoods(f).filter(k=>preserves[k])
    assert.deepEqual(new Set(stocked),new Set(keys))
    for(const fitting of ['washbasin','fridge','wardrobe','mail'])
      assert(!surfaceGoods({...f,fitting}).some(k=>preserves[k]))
    const found=new Set(),sold=new Set()
    for(let day=1;day<=512;day++){
      for(const k of Object.keys(stockFor(f,day)))if(preserves[k])found.add(k)
      if(f.counter&&day<=128)for(const k of Object.keys(marketDay({day,seedInt:246,trades:{}},f).shelf))
        if(preserves[k])sold.add(k)
    }
    assert.deepEqual(found,new Set(keys))
    assert.deepEqual(sold,new Set(f.counter?keys:[]))
    for(const k of keys){
      const guide=index.get(k)
      assert(guide.has('Make'))
      assert.equal(guide.has('For sale'),f.counter)
      if(!f.counter)continue
      assert(guide.get('For sale').has(merchantFor(f).label))
      assert(costOf(k)>(preserves[k].jar?costOf('crock'):0))
    }
  }
})

test('Preserve finds older recipes too and puts the most urgent feasible option first',()=>{
  const g=world({testKit:false})
  heat(g)
  g.bag={apple:2,pear:2,peach:1,crock:1,sugar:1}
  g.perishable={peach:g.clock+5,pear:g.clock+16,apple:g.clock+28}
  const list=search=>mealChoices(g,recipeList(g,'Cooking','',search),'preserve')
  const menu=list('')
  const ids=new Set(menu.list.map(s=>s.r.id))
  for(const k of ['jam','driedfish','raisins',...Object.keys(preserves)])assert(ids.has(k),k)
  assert(!ids.has('stew'))
  assert(menu.list.every(s=>!items[s.r.id].perish))
  assert.equal(menu.list[0].fresh.id,'pear')
  assert(menu.list[0].ready)
  assert.equal(list('apple butter').list[0].r.id,'appleButter')
  assert.match(renderCraft({group:'Cooking',mealFilter:'preserve'},g),/get its crock back/)
  assert(g.craft('pearCrisps'))
  assert.equal(list('').list[0].fresh.id,'apple')
})
