import {nutKinds,wildFruit} from './wild.js'
import {cultivars} from './garden.js'
import {recipes} from '../items.js'

export const foods={
  protein:['Protein','beans fish freshfish cookedfish steak milk eggs cheese sausage lentils splitPeas chickpeas nutSpread nuts bacon chicken tuna cream miso saltCod tahini '+nutKinds.join(' ')],
  produce:['Fruit and veg','apple pear orange lemon tomato onion carrot mushroom berries greens herbs peaches paste raisins sweetcorn grapes kraut greenOlives lingonberryJam nori ginger tamarind pickledMushrooms pepperPaste '+[...Object.keys(cultivars),...wildFruit.map(([id])=>id)].join(' ')],
  starch:['Starches','cereal crackers bread rice potato flour pasta barley cornmeal rye rawBarley wheat oats basmati buckwheat bulgur semolina']
}

export const nutrients=Object.keys(foods)
const ingredients=new Map(Object.entries(foods).flatMap(([group,[,ids]])=>ids.split(' ').map(id=>[id,Object.freeze([group])])))
const empty=Object.freeze([])

// Stacks only carry the product ID. Every variant shares a base recipe.
// Follow that recipe through earlier preparations (for instance rye,
// crispbread, then dill crisps), independently of registration order.
export function nutritionFor(rows){
  const costs=new Map(rows.filter(r=>r.skill==='cook'&&!r.key).map(r=>[r.id,Object.keys(r.cost)]))
  const cooked=new Map(),pending=new Set()
  function groups(id){
    if(cooked.has(id))return cooked.get(id)
    if(!costs.has(id))return ingredients.get(id)||empty
    if(pending.has(id))throw Error('Circular cooking recipe for '+id)
    pending.add(id)
    const found=new Set(costs.get(id).flatMap(groups))
    const meal=Object.freeze(nutrients.filter(k=>found.has(k)))
    cooked.set(id,meal)
    pending.delete(id)
    return meal
  }
  for(const id of costs.keys())groups(id)
  return {groups,cooked}
}
const meals=nutritionFor(recipes)
export const foodGroups=meals.groups
export const preparedFood=id=>!!meals.cooked.get(id)?.length

export function missingGroups(g){
  return nutrients.filter(k=>!(g.wellbeing?.[k]>g.clock))
}
