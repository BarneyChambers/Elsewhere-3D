import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {items,recipes,preparations} from '../src/items.js'
import {foods,foodGroups,nutrients,missingGroups,nutritionFor} from '../src/food/nutrition.js'
import {benefitLine} from '../src/recipe-panel.js'
import {balanced,staminaRecovery} from '../src/wellbeing.js'
import {validateSurvivor} from '../src/survivor-save.js'

test('recipe registration order cannot erase a baked or milled ingredient',()=>{
  const reversed=nutritionFor(preparations.toReversed())
  assert.deepEqual(reversed.cooked,nutritionFor(recipes).cooked)
  assert.deepEqual(foodGroups('forestToast'),nutrients)
  assert.deepEqual(foodGroups('krautPocket'),nutrients)
  assert.deepEqual(foodGroups('dillCrisp'),['protein','starch'])
  assert.deepEqual(foodGroups('sugar'),[])
  assert.deepEqual(foodGroups('lemon'),['produce'])
  assert.deepEqual(foodGroups('constructor'),[])
  const cook=(id,part)=>({id,cost:{[part]:1},skill:'cook'})
  assert.throws(()=>nutritionFor([cook('one','two'),cook('two','one')]),/Circular cooking recipe/)
  assert.deepEqual(nutritionFor([cook('third','second'),cook('second','first'),cook('first','milk')]).groups('third'),['protein'])
})

test('a shared stack always represents the same food groups across ingredient substitutions',()=>{
  for(const [group,[,ids]] of Object.entries(foods))
    for(const id of ids.split(' ')){
      assert(items[id],id)
      assert.deepEqual(foodGroups(id),[group],id)
    }
  for(const r of preparations.filter(r=>r.skill==='cook')){
    const viaIngredients=new Set(Object.keys(r.cost).flatMap(foodGroups))
    assert.deepEqual(new Set(foodGroups(r.id)),viaIngredients,r.key||r.id)
  }
})

test('the pack, cooking page and guide use the same labels as the actual food',()=>{
  for(const i of Object.values(items)){
    const groups=i.group==='Provisions'?foodGroups(i.id):[]
    for(const guide of [false,true]){
      const label=benefitLine(i,guide)
      assert.equal(label.includes('class="dietLine"'),groups.length>0,i.name)
      for(const key of groups)assert(label.includes(foods[key][0]),i.name)
      assert.equal(label.includes('<strong>Balanced</strong>'),!i.ingredient&&groups.length===3,i.id)
      if(groups.length&&i.ingredient)assert.match(label,/In recipes/)
    }
  }
})

test('diet timers survive reload and each of the three food groups can expire independently',()=>{
  const g=world({testKit:false})
  g.food=g.water=1
  g.give('dillCrisp')
  assert.deepEqual(missingGroups(g),nutrients)
  assert(g.use('dillCrisp'))
  assert.deepEqual(missingGroups(g),['produce'])
  g.clock+=17
  g.give('apple')
  assert(g.use('apple'))
  assert(balanced(g))
  const next=world({saved:validateSurvivor(structuredClone(g.snapshot()))})
  assert.deepEqual(missingGroups(next),[])
  assert.equal(staminaRecovery(next),1.2)
  next.clock+=703
  assert.deepEqual(missingGroups(next),['protein','starch'])
  assert.equal(staminaRecovery(next),1)
  next.food=10
  next.give('krautPocket')
  assert(next.use('krautPocket'))
  assert(balanced(next))
  next.clock+=720
  assert.deepEqual(missingGroups(next),nutrients)
})
