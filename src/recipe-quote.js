import {items,recipesFor,recipeFor,weight,level,skills} from './items.js'
import {packingAfter} from './packing.js'
import {skillProgress} from './skills.js'
import {learning} from './wellbeing.js'
import {craftStock,craftLimit,craftPlan,craftXP,maxBatch,stations} from './craft-plan.js'
import {firstExpiry,splitExpiry,packAt} from './food/freshness.js'
import {phrase} from './message-format.js'

// A second click, a changed stack or an add-on swapped under the same
// pack key must never turn the displayed amount into a different order.
export function batchToken(g,r,n){
  const fields=[r.key??r.id,n,g.prepared?.[r.id]||0]
  if(r.custom)fields.push(r.id,r.n,r.bench?'bench':r.fire?'heat':'hand',...Object.entries(r.cost).flat())
  return fields.concat(Object.keys(r.cost).map(id=>craftStock(g,id))).join('~')
}

export function confirmRecipe(g,cmd,token){
  if(typeof token!=='string'||token.length>256||!['make','batch'].includes(cmd))return false
  const [key,amount]=token.split('~')
  const r=recipeFor(key,g)
  if(!r)return false
  // Retain the original one / maximum commands for older room clients.
  if(amount===undefined)return !!g.craft(key,cmd==='make'?1:maxBatch(g,r))
  const count=Number(amount)
  if(!Number.isInteger(count)||count<1||count>craftLimit||(cmd==='make')!==(count===1))return false
  if(batchToken(g,r,count)!==token){
    const stale=Object.keys(r.cost).find(id=>firstExpiry(g.perishable?.[id])<=g.clock)
    g.message?.(stale?phrase('food.recipe.lost','{food} spoiled · check the recipe again',{food:items[stale].name}):
      'Supplies changed · check the recipe again')
    return false
  }
  return !!g.craft(key,count)
}

export function trainingQuote(g,r,n){
  const key=r.skill,xp=g.skills?.[key]||0
  const gain=craftXP(n)*(g.wellbeing?learning(g,key):1)
  const before=level(xp),after=level(xp+gain)
  const {effect,remaining,train}=skillProgress(key,xp+gain,after)
  return {key,label:skills[key],before,after,gain,effect,remaining,train}
}

// Return the exact mix for the selected salvage offer, including spares.
// When stock is missing the weight change is still known but a future pack
// layout depends on which stacks the player eventually brings back.
export function recipeQuote(g,r,count=1,salvage){
  const price=salvage??craftPlan(g,r,count,g.atFire,undefined,undefined,true)
  if(!price.r||salvage&&count!==1)return
  const {delta,reason,total}=price
  const after=salvage?(price.missing?null:packingAfter(g,delta)):price.after
  const skill=trainingQuote(g,r,count)
  const mass=weight(delta)
  const token=!salvage&&!reason?batchToken(g,r,count):null
  const reserved=[]
  for(const {kind,id,n} of g.shopping??[]){
    if(kind!=='item'||!(delta[id]<0))continue
    const used=Math.min(g.bag[id]||0,n)-Math.max(0,(g.bag[id]||0)+delta[id])
    if(used>0)reserved.push(items[id].name+' × '+used)
  }
  return {r,count,reason,total,after,skill,mass,token,reserved}
}

export function remainingExpiry(g,id,used){
  g=packAt(g)
  const expiry=g.perishable?.[id],stock=g.bag[id]
  if(!expiry||!items[id].perish||!(stock>used))return
  return firstExpiry(splitExpiry(expiry,stock,used).left)
}

export const batchNeed=(g,r,needed)=>Math.max(1,Math.min(craftLimit,Math.ceil((needed-craftStock(g,r.id))/r.n)))

// Compare at the chosen batch count. Following a shortage instead prices
// enough whole batches of each method to cover just the missing amount.
export function methodsFor(g,id,count=1,needed){
  const fire=g.atFire,bench=stations(g)
  return recipesFor(g).filter(r=>r.id===id&&(g.mode!=='horde'||!r.trade)).map(r=>{
    const n=needed===undefined?count:batchNeed(g,r,needed)
    const {reason,missing,total}=craftPlan(g,r,n,fire,bench)
    return {r,n,reason,missing,total,key:r.key??r.id}
  }).sort((a,b)=>Number(!!a.reason)-Number(!!b.reason)||a.missing-b.missing)
}
