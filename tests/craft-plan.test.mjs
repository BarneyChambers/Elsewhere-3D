import test from 'node:test'
import assert from 'node:assert/strict'
import {world,flat,aimAt,heavyCargo} from './fixture.mjs'
import {atBench,maxBatch,craftPlan} from '../src/craft-plan.js'
import {recipeList,recipeFor,renderCraft,followRecipe,previousRecipe,revealRecipe} from '../src/recipe-panel.js'
import {items,preparations} from '../src/items.js'

test('search covers outputs and ingredients, filters by tab and escapes text',()=>{
  const g=world()
  assert(recipeList(g,'All',null,'HERBS fish').some(s=>s.r.id==='driedfish'))
  assert(recipeList(g,'Cooking',null,'oatcakes').some(s=>s.r.id==='trailcakes'))
  assert(!recipeList(g,'Equipment',null,'oatcakes').length)
  assert.match(renderCraft({recipeSearch:'<x>'},g),/&lt;x&gt;/)
})
test('preserving with substitutes charges only the chosen mix and saves the original food',()=>{
  const g=world({testKit:false})
  g.structures.push({type:'fire',p:[0,0],until:g.clock+90})
  const variants=preparations.filter(r=>r.variant)
  const keys=variants.map(r=>r.key)
  for(const key of ['orchard-apple','orchard-pear','trailcakes-apple','trailcakes-pear','driedfish-lemon','relish-carrot'])
    assert(keys.includes(key),key)
  assert.equal(new Set(keys).size,keys.length)
  for(const r of variants){
    g.bag=Object.fromEntries(Object.entries(r.cost).map(([key,n])=>[key,2*n]))
    const count=g.prepared?.[r.id]||0
    assert(recipeList(g,'Available').some(s=>s.r===r))
    assert.equal(maxBatch(g,r),2)
    assert.match(renderCraft({selected:r.key},g),new RegExp('batch:'+r.key+'"'))
    assert(g.craft(r.key,2))
    assert.deepEqual(g.bag,{[r.id]:r.n*2})
    assert.equal(g.prepared[r.id],count+r.n*2)
    assert(!g.prepared[r.key])
  }
  g.bag={pear:2,apple:1}
  assert(!g.craft('orchard-apple'))
  assert(!g.craft('orchard-lemon'))
  assert.deepEqual(g.bag,{pear:2,apple:1})
  assert(g.craft('orchard-pear'))
  assert.deepEqual(g.bag,{apple:1,orchard:1})
  assert(g.use('orchard'))
  assert(g.wellbeing.produce>g.clock)
})
test('bulk cooking prices the entire batch once and cannot mint food or skill from invalid counts',()=>{
  const g=world({testKit:false})
  g.bag={berries:6,cereal:3}
  const r=recipeFor('trailcakes')
  assert.equal(maxBatch(g,r),0)
  g.structures.push({type:'fire',p:[0,0],until:g.clock+90})
  assert.equal(maxBatch(g,r),3)
  assert.match(renderCraft({selected:r.id},g),/3 batches · 6 total/)
  for(const n of [0,-1,4,13,1.5,Infinity,'1'])assert.equal(g.craft(r.id,n),false)
  assert.deepEqual(g.bag,{berries:6,cereal:3})
  assert.equal(g.stats.crafted,0)
  assert(g.craft(r.id,3))
  assert.deepEqual(g.bag,{trailcakes:6})
  assert.equal(g.stats.crafted,3)
  assert.equal(g.prepared.trailcakes,6)
  assert.equal(g.skills.cook,12)
  assert(!g.craft(r.id,3))
  g.advance(300)
  assert.equal(g.bag.trailcakes,6)
  assert.equal(items.trailcakes.perish,undefined)
})
test('spoilage overflow still delivers a whole batch when it does not increase the excess',()=>{
  const g=world({testKit:false})
  g.bag={radio:108,water:30,berries:6,cloth:6}
  g.perishable.berries=g.clock+1
  g.advance(1)
  assert(!g.bag.berries)
  assert.equal(maxBatch(g,recipeFor('thread')),3)
  assert(g.craft('thread',3))
  assert.equal(g.bag.cloth,undefined)
  assert.equal(g.bag.thread,6)
  assert.equal(g.stats.crafted,3)
  assert.equal(g.prepared.thread,6)
})
test('rain barrels deliver the refill before decrementing stored water',()=>{
  const g=world({testKit:false})
  const barrel={id:'camp/1',type:'collector',litres:2,p:[0,-1],y:0}
  g.structures.push(barrel)
  g.bag={radio:120,empty:1}
  g.useBuild(barrel)
  assert.deepEqual(g.bag,{radio:120,water:1})
  assert.equal(barrel.litres,1)
  g.bag={radio:120,empty:2}
  g.useBuild(barrel)
  assert.deepEqual(g.bag,{radio:120,empty:2})
  assert.equal(barrel.litres,1)
})
test('emptying a real bench leaves a crafting action, checking distance again at the moment of use',()=>{
  const t=flat(),bench={id:'Tools',kind:'tools',fitting:'bench',p:[0,-1],y:1,name:'Workbench'}
  t.containers=[bench]
  const g=world({testKit:false},t)
  g.bag={parts:2,wire:1,scrap:1}
  g.cache.Tools={}
  aimAt(g,bench.p,1)
  assert(atBench(g))
  let menu
  g.onPanel=(id,data)=>{menu=[id,data.group]}
  g.interact()
  assert.deepEqual(menu,['craft','Workbench'])
  assert.match(renderCraft({group:'Workbench',selected:'cell'},g),/Workbench in reach/)
  g.p=[10,0]
  assert(!g.craft('cell'))
  assert.deepEqual(g.bag,{parts:2,wire:1,scrap:1})
  g.p=[0,0]
  assert(g.craft('cell'))
  assert.deepEqual(g.bag,{cell:1})
})
test('crafting rejects an overweight exchange before taking any materials',()=>{
  const g=world({testKit:false})
  g.bag={...heavyCargo,wire:1,cloth:4,thread:4}
  const r=recipeFor('satchel'),before={...g.bag}
  assert.match(craftPlan(g,r,2).reason,/Weight limit/)
  assert(!g.craft('satchel',2))
  assert.deepEqual(g.bag,before)
})

test('a campfire link can return to the automatic first match for Spring water',()=>{
  const game=world({mode:'explore'}),app={game,group:'Ingredient',data:{ingredient:'water'}}
  const before=renderCraft(app,game)
  assert.match(before,/Lit campfire.*data-do="recipe:fire".*<span>Recipe<\/span>/)
  assert(followRecipe(app,'fire',0))
  assert.equal(app.group,'All')
  assert.match(renderCraft(app,game),/data-do="recipeBack".*Back to Camp stew/)
  assert.equal(previousRecipe(app),0)
  assert.equal(app.selected,'stew')
  assert.equal(renderCraft(app,game),before)
  assert.equal(previousRecipe(app),undefined)
})

test('ingredient links preserve matching searches and stack the previous filter, selection and scroll position',()=>{
  const game=world({mode:'explore'}),app={game,group:'All',recipeSearch:'Twine',selected:'satchel'}
  const before=renderCraft(app,game)
  assert(followRecipe(app,'thread',26))
  assert.equal(app.recipeSearch,'Twine')
  assert.match(renderCraft(app,game),/Back to Canvas satchel/)
  assert.equal(previousRecipe(app),26)
  assert.equal(renderCraft(app,game),before)

  assert(game.craft('thread',1))
  app.selected='ruck'
  const pack=renderCraft(app,game)
  assert(followRecipe(app,'thread',190))
  const twine=renderCraft(app,game)
  assert.match(twine,/data-do="recipe:cloth"/)
  assert(followRecipe(app,'cloth',12))
  assert.equal(app.recipeSearch,'')
  assert.equal(previousRecipe(app),12)
  assert.equal(renderCraft(app,game),twine)
  assert.equal(previousRecipe(app),190)
  assert.equal(renderCraft(app,game),pack)
})

test('after making Twine the selected detail and revealed list row agree even when supplies reorder results',()=>{
  const game=world({mode:'explore'}),app={game,group:'All',selected:'thread'}
  const position=()=>recipeList(game,'All').findIndex(s=>s.r.id==='thread')
  const before=position()
  assert(game.craft('thread',1))
  assert(position()>before)
  const html=renderCraft(app,game)
  assert.match(html,/class="item chosen [^"]*" data-do="select:thread"/)
  assert.match(html,/<h3>Twine × 2<\/h3>/)
  const actions=[]
  const row={parentElement:{scrollTop:0},focus:opts=>actions.push(opts.preventScroll),
    scrollIntoView:opts=>actions.push([opts.block,row.parentElement.scrollTop])}
  revealRecipe({querySelector:key=>key==='.recipes .item.chosen'?row:null},65)
  assert.deepEqual(actions,[true,['nearest',65]])
})
