import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {items,recipeFor,weight} from '../src/items.js'
import {stockFor} from '../src/local-stock.js'
import {notions,notionIds} from '../src/wardrobe/notions.js'
import {notionArt} from '../src/item-art/notions.js'
import {counterModel} from '../src/item-models/counter.js'
import {sourceIndex,surfaceGoods} from '../src/stock/sources.js'
import {marketDay} from '../src/trade.js'
import {craftPlan} from '../src/craft-plan.js'

test('notions are sold by tailors or selected related shops, never general or food counters',()=>{
  const index=sourceIndex(),seen=new Set(),sold=new Set()
  for(const id of notionIds){
    assert(notionArt[id]&&counterModel(id)&&counterModel(id,true),id)
    assert(index.get(id).get('Specialists').has('Tailoring supplies'))
    assert(index.get(id).get('For sale').has('Tailoring supplies'))
  }
  for(const [place,business] of [['clothes','tailor'],['clothes','shoes'],['grocery','supermarket'],['general'],['bakery']]){
    const f={id:'street/1',place,business,kind:'shop',fitting:'shelf',counter:true}
    const possible=surfaceGoods(f)
    for(let day=1;day<=512;day++){
      const bag=stockFor(f,day),{shelf}=marketDay({trades:{},seedInt:43,day},f)
      for(const id of notionIds){
        if(bag[id])assert(possible.includes(id),id)
        if(business==='tailor'){
          if(bag[id])seen.add(id)
          if(shelf[id])sold.add(id)
        }else if(bag[id]||shelf[id]){
          assert.equal(business,'shoes')
          assert(['soles','laces','hidePatch','rubberRoll','buckle'].includes(id))
        }
      }
    }
  }
  assert.deepEqual(seen,new Set(notionIds))
  assert.deepEqual(sold,new Set(notionIds))
})

test('small parts that can be made have bounded weight, proper station requirements and exact costs',()=>{
  assert.equal(notionIds.length,16)
  let total=0
  for(const [id,[,,,,cost,n=1,bench=false]] of Object.entries(notions)){
    const r=recipeFor(id)
    if(!cost){assert(!r);continue}
    total++
    const g=world({testKit:false})
    g.bag={...cost}
    assert(items[id].weight*n<=weight(cost))
    assert.equal(r.bench,bench)
    assert(!craftPlan(g,r,1,false,true).reason)
    if(bench)assert(!g.craft(id))
    else assert(g.craft(id))
    assert.deepEqual(g.bag,bench?cost:{[id]:n})
  }
  assert.equal(total,12)
})
