import {preparations} from './items.js'

// Use only permanent recipes. A player may explicitly choose a substitute
// at the root. Components use their ordinary recipe so that the required
// materials do not change as supplies move in and out of the pack.
const allowed=(r,mode)=>r&&!(mode==='horde'&&r.trade)
// The pack forecast reprices a list after each proposed exchange. Index
// permanent recipes once, including products with only a named method.
const byKey=new Map(),byProduct=new Map()
for(const r of preparations){
  byKey.set(r.key??r.id,r)
  if(!r.key||!byProduct.has(r.id))byProduct.set(r.id,r)
}
function component(id,mode){
  const r=byProduct.get(id)
  return allowed(r,mode)&&r.id===id?r:null
}

export function canExpand(row,mode){
  if(row.kind==='item')return !!component(row.id,mode)
  const r=byKey.get(row.id)
  return !!allowed(r,mode)&&Object.keys(r.cost).some(id=>component(id,mode))
}

function orderSteps(orders){
  const made=new Map(),sorted=[],seen=new Set()
  for(const step of orders.values()){
    const id=step.recipe.id
    if(!made.has(id))made.set(id,[])
    made.get(id).push(step)
  }
  function before(step){
    if(seen.has(step))return
    seen.add(step)
    for(const id of Object.keys(step.recipe.cost))for(const supplier of made.get(id)??[])before(supplier)
    sorted.push(step)
  }
  for(const step of orders.values())before(step)
  return sorted
}

// Reserve ordinary list targets before spending held components. A batch
// produces whole units, so carry surplus across all the other branches.
// Never grant a result, assume a salvage operation or read a hidden roll.
export function materialPlan(g,rows,need,add,shortcuts,worn){
  const orders=new Map(),spare=new Map(),path=new Set()
  const credit=(id,n)=>spare.set(id,(spare.get(id)||0)+n)
  function schedule(recipe,count){
    const key=recipe.key??recipe.id
    const step=orders.get(key)??{key,recipe,count:0}
    step.count+=count
    orders.set(key,step)
  }
  function inputs(r,n){
    path.add(r.id)
    for(const [id,cost] of Object.entries(r.cost))request(id,cost*n)
    path.delete(r.id)
  }
  function request(id,n){
    if(path.has(id))return add(id,n)
    const held=(g.bag[id]||0)-(need.get(id)?.wanted??Number(!!worn?.has(id)))
    const take=Math.min(Math.max(0,held),n)
    if(take)add(id,take)
    n-=take
    const stock=Math.min(spare.get(id)||0,n)
    if(stock)credit(id,-stock)
    n-=stock
    if(!n)return
    const r=component(id,g.mode)
    if(!r)return add(id,n)
    shortcuts.add(id)
    const batches=Math.ceil(n/r.n)
    schedule(r,batches)
    inputs(r,batches)
    credit(id,batches*r.n-n)
  }
  for(const {kind,id,n} of rows)if(kind==='recipe'){
    const r=byKey.get(id)
    schedule(r,n)
    credit(r.id,n*r.n)
  }
  for(const row of rows)if(row.expand){
    if(row.kind==='item')request(row.id,row.n)
    else inputs(byKey.get(row.id),row.n)
  }
  return orderSteps(orders)
}
