import test from 'node:test'
import assert from 'node:assert/strict'
import {world,flat,aimAt} from './fixture.mjs'
import {items,recipeFor,weight,preparations} from '../src/items.js'
import {stations,atBench,maxBatch,craftPlan} from '../src/craft-plan.js'
import {checkContent,contentCatalogue} from '../tools/content-catalogue.mjs'
import {recipeList,renderCraft,followRecipe,previousRecipe} from '../src/recipe-panel.js'
import {choiceIntent,offeredChoice} from '../src/interaction-choice.js'
import {sourceIndex} from '../src/stock/sources.js'
import {dyeKey,dyeLots} from '../src/wardrobe/fabric-stack.js'
import {sewingPatterns,needlework,sewAtTable} from '../src/wardrobe/pattern-book.js'
import {validateSurvivor} from '../src/survivor-save.js'

function atelier(displayLine='sewingRoom',fitting='table'){
  const t=flat(),f={id:'seam/display',kind:'display',fitting,p:[0,-1],y:1,name:'Spare cloth',pickup:'cloth',displayLine}
  t.containers=[f]
  const g=world({testKit:false},t)
  g.cache[f.id]={}
  aimAt(g,f.p,1)
  return g
}
const jacket='found_chefJacket'
test('both sorts of sewing table stay useful after looting and can never substitute for a metal bench',()=>{
  for(const kind of ['sewingRoom','haberdashery']){
    const g=atelier(kind)
    assert(!atBench(g))
    assert.deepEqual(stations(g),{bench:false,sewing:true})
    let menu
    g.onPanel=(id,data)=>{menu=[id,data.group]}
    g.interact()
    assert.deepEqual(menu,['craft','Sewing'])
    g.bag={...recipeFor('cell').cost}
    assert(!g.craft('cell'))
    for(const id of ['buckle','buttons','zipper','safetyTape']){
      const r=recipeFor(id)
      g.bag={...r.cost}
      assert(!g.craft(id))
      assert.deepEqual(g.bag,r.cost)
    }
    const r=recipeFor(jacket)
    g.bag={cloth:10,buttons:2,thread:4}
    assert.equal(maxBatch(g,r),2)
    assert.match(renderCraft({group:'Sewing',selected:jacket},g),/Sewing table or workbench in reach/)
    g.p=[9,0]
    assert.equal(maxBatch(g,r),0)
    assert(!g.craft(jacket))
    assert.match(craftPlan(g,r).reason,/sewing table/)
    assert.deepEqual(g.bag,{cloth:10,buttons:2,thread:4})
    g.p=[0,0]
    assert(g.craft(jacket,2))
    assert.deepEqual(g.bag,{[jacket]:2})
  }
})

test('standing a little off centre still offers the cleared table with the same interaction key',()=>{
  const g=atelier()
  g.p=[-.6,.65]
  aimAt(g,[-1,-1.35],1)
  assert.equal(g.prompt,null)
  assert.equal(offeredChoice(g)?.action,'sewing')
  let opened
  g.onPanel=(id,data)=>{opened=[id,data.group]}
  g.interact(false,choiceIntent(g))
  assert.deepEqual(opened,['craft','Sewing'])
})

test('every pattern yields one wearable of its own cut and conserves material at a table or workbench',()=>{
  const index=sourceIndex(),g=atelier(),home=atelier('meal'),shop=atelier('workshop','bench')
  const ids=Object.keys(sewingPatterns)
  assert.equal(ids.length,87)
  assert.equal(ids.filter(k=>!recipeFor(k).bench).length,23)
  const page=recipeList(g,'Sewing',null,'sewing')
  assert.deepEqual(new Set(page.map(s=>s.r)),new Set(preparations.filter(needlework)))
  assert(!sewAtTable({id:jacket,custom:true}))
  for(const id of ids){
    const r=recipeFor(id),{bench,slot}=sewingPatterns[id]
    assert.equal(items[id].slot,slot,id)
    assert.equal(r.bench,bench,id)
    assert(items[id].weight<=weight(r.cost)+1e-8,id)
    if(bench)assert(index.get(id).get('Make').has('Sewing rooms and tailors'),id)
    for(const actor of [home,g,shop]){
      actor.bag={...r.cost}
      const allowed=actor!==home||!bench
      assert.equal(actor.craft(id),allowed,id)
      assert.deepEqual(actor.bag,allowed?{[id]:1}:r.cost,id)
    }
  }
})

test('making another chef jacket adds a plain spare and preserves the worn colour across a save',()=>{
  const g=atelier()
  g.readyAtSpawn()
  g.bag={[jacket]:1,...recipeFor(jacket).cost}
  g.equip={body:jacket}
  g.fabrics={[jacket]:{color:0x254674,pattern:'check'}}
  assert(g.craft(jacket))
  const next=world({saved:validateSurvivor(structuredClone(g.snapshot()))})
  const lots=dyeLots(next.fabrics[jacket],next.bag[jacket])
  assert.equal(next.equip.body,jacket)
  assert.equal(lots.length,2)
  assert.equal(dyeKey(lots[0]),'254674-check')
  assert.deepEqual(lots.map(v=>v.n),[1,1])
  assert.equal(next.prepared[jacket],1)
})

test('sections cover every project once, keep ready handheld recipes and restore a search after following a material',()=>{
  const game=atelier('meal'),app={game,group:'Sewing',sewingFilter:'machine',recipeSearch:'outerwear thread',selected:jacket}
  game.bag={...recipeFor(jacket).cost}
  const html=renderCraft(app,game)
  assert.match(html,/sewingFilter:machine" aria-pressed="true"/)
  assert.match(html,/select:found_chefJacket/)
  assert(!html.includes('select:found_toque'))
  assert(followRecipe(app,'thread',142))
  assert.equal(app.group,'All')
  assert.equal(previousRecipe(app),142)
  assert.equal(renderCraft(app,game),html)
  app.recipeSearch=''
  app.sewingFilter='ready'
  const ready=renderCraft(app,game)
  assert.match(ready,/select:found_toque/)
  assert(!ready.includes('select:found_chefJacket'))
  const keys=new Set()
  for(const sewingFilter of ['supplies','hand','machine','finishes']){
    const page=renderCraft({...app,sewingFilter},game)
    for(const [,k] of page.matchAll(/data-do="select:([^"]+)"/g)){
      assert(!keys.has(k),k)
      keys.add(k)
    }
  }
  assert.deepEqual(keys,new Set(preparations.filter(needlework).map(r=>r.key??r.id)))
})

test('the public pattern index validates standing tables, station restrictions, weight and variants',()=>{
  for(const edit of [
    d=>d.supply.fabrics.sewingTables[0]='restaurant',
    d=>d.supply.fabrics.sewingTables[0]='haberdashery',
    d=>delete d.supply.fabrics.sewing['thread-flax'],
    d=>d.supply.fabrics.sewing.buckle.table=true,
    d=>d.supply.fabrics.sewing[jacket].section='finishes',
    d=>d.recipes.find(r=>r.id===jacket).cost.cloth=1,
    d=>d.recipes.find(r=>r.id===jacket).bench=false
  ]){
    const data=contentCatalogue()
    assert(checkContent(data))
    edit(data)
    assert.throws(()=>checkContent(data),/fabrics/)
  }
})
