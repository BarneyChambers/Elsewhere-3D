import test from 'node:test'
import assert from 'node:assert/strict'
import {world} from './fixture.mjs'
import {items} from '../src/items.js'
import {conditionPanel} from '../src/wellbeing-panel.js'
import {recipeList,renderCraft,followRecipe,previousRecipe} from '../src/recipe-panel.js'
import {mealChoices,keepsFor} from '../src/food/cookbook.js'
import {nutrients,foodGroups} from '../src/food/nutrition.js'

function kitchen(){
  const g=world({testKit:false})
  g.bag={cheese:1,kraut:1,raisins:1,nuts:1,rye:1,yeast:1,flour:1,cream:1}
  g.perishable={cheese:g.clock+431,cream:g.clock+38}
  return g
}
const list=(g,which,search='')=>mealChoices(g,recipeList(g,'Cooking','',search),which)
const contains=(s,id)=>s.list.some(p=>(p.r.key??p.r.id)===id)
const lightFire=g=>g.structures.push({type:'fire',p:[0,0],until:g.clock+90})

test('ready and one ingredient short react to the fire, inventory and exact search',()=>{
  const g=kitchen()
  assert(contains(list(g,'ready'),'trailMix'))
  assert(!contains(list(g,'ready'),'ryeBread'))
  assert(contains(list(g,'short'),'krautPocket'))
  lightFire(g)
  assert(contains(list(g,'ready'),'ryeBread'))
  assert(g.craft('ryeBread'))
  assert(!contains(list(g,'short'),'krautPocket'))
  assert(contains(list(g,'ready','rye kraut'),'krautPocket'))
  assert(!contains(list(g,'ready','nuts'),'krautPocket'))
  assert(g.craft('krautPocket'))
  assert(!contains(list(g,'ready'),'krautPocket'))
  assert.equal(list(g,'ready','xyzzy').choices.reduce((n,c)=>n+c.count,0),0)
})

test('the soonest expiry wins and the view changes as food leaves the pack',()=>{
  const g=kitchen()
  const first=list(g,'first')
  assert.match(first.hint,/Pouring cream within 38 min/)
  assert.equal(first.list[0].fresh.id,'cream')
  assert(first.list.some(s=>s.fresh.id==='cheese'))
  assert(first.list.every((s,i)=>!i||first.list[i-1].fresh.time<=s.fresh.time))
  assert.match(renderCraft({group:'Cooking',mealFilter:'first'},g),/Use within 38 min/)
  delete g.bag.cream
  assert.match(list(g,'first').hint,/Waxed cheddar within 7 h 11 min/)
  g.clock+=431
  assert.equal(list(g,'first').list.length,0)
  assert.equal(keepsFor(90.1),'1 h 31 min')
  assert.equal(keepsFor(.03),'1 min')
})

test('the journal leads to dishes that complete the current diet and omit raw ingredients',()=>{
  const g=kitchen()
  assert.match(conditionPanel(g),/data-do="planMeal"/)
  assert(!contains(list(g,'balance'),'dillCrisp'))
  assert(contains(list(g,'balance'),'krautPocket'))
  g.wellbeing.produce=g.clock+30
  assert(contains(list(g,'balance'),'dillCrisp'))
  for(const key of nutrients)g.wellbeing[key]=g.clock+40
  const meals=list(g,'balance')
  assert.match(meals.hint,/balanced/)
  assert(meals.list.every(({r})=>!items[r.id].ingredient&&foodGroups(r.id).length===3))
  assert.equal(list(g,'__proto__').filter,'all')
})

test('a missing ingredient link and back preserve the cooking filter, search and chosen recipe',()=>{
  const game=kitchen(),app={game,group:'Cooking',mealFilter:'short',recipeSearch:'pocket',selected:'krautPocket'}
  const html=renderCraft(app,game)
  assert.match(html,/mealFilter:short" aria-pressed="true"/)
  assert.match(html,/recipe:ryeBread/)
  assert(followRecipe(app,'ryeBread',67))
  assert.equal(app.group,'All')
  assert.equal(app.recipeSearch,'')
  assert.equal(previousRecipe(app),67)
  assert.equal(app.selected,'krautPocket')
  assert.equal(app.mealFilter,'short')
  assert.equal(app.recipeSearch,'pocket')
  assert.equal(renderCraft(app,game),html)
})
