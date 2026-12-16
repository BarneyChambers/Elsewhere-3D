import test from 'node:test'
import assert from 'node:assert/strict'
import {world,flat,aimAt} from './fixture.mjs'
import {atBench,maxBatch,craftPlan} from '../src/craft-plan.js'
import {recipeList,recipeFor,renderCraft} from '../src/recipe-panel.js'
import {items} from '../src/items.js'

test('search covers outputs and ingredients, filters by tab and escapes text',()=>{
  const g=world()
  assert(recipeList(g,'All',null,'HERBS fish').some(s=>s.r.id==='driedfish'))
  assert(recipeList(g,'Cooking',null,'oatcakes').some(s=>s.r.id==='trailcakes'))
  assert(!recipeList(g,'Equipment',null,'oatcakes').length)
  assert.match(renderCraft({recipeSearch:'<x>'},g),/&lt;x&gt;/)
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
  g.bag={cloth:4,thread:4,water:32}
  const r=recipeFor('satchel'),before={...g.bag}
  assert(craftPlan(g,r,2).reason)
  assert(!g.craft('satchel',2))
  assert.deepEqual(g.bag,before)
})
