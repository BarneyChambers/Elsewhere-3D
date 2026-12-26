import {items,recipeFor} from './items.js'
import {nightKit} from './stock/night-kit.js'
import {materialPlan,canExpand} from './material-plan.js'
import {presets} from './wardrobe/catalogue.js'
import {recoverable} from './wardrobe/ratings.js'

// Item goals are quantities to keep on hand. Recipe goals count batches
// still to make. The list holds no inventory or information about a roll.
export const listLimit=12
export const targetLimit=kind=>kind==='recipe'?12:99
const match=(row,kind,id)=>row.kind===kind&&row.id===id
export const targetCount=(g,kind,id)=>g.shopping?.find(row=>match(row,kind,id))?.n??0

export function validList(rows,mode){
  if(!Array.isArray(rows)||rows.length>listLimit)return false
  const seen=new Set()
  for(const row of rows){
    if(!row||typeof row!=='object'||Array.isArray(row)||Object.keys(row).length!==(row.expand===true?4:3)||
      !['id','kind','n'].every(k=>Object.hasOwn(row,k)))return false
    const {kind,id,n}=row
    if(typeof id!=='string'||!Number.isInteger(n)||n<1||n>targetLimit(kind))return false
    if(kind==='recipe'){
      // Only permanent recipe keys survive a change of trail pack.
      const r=recipeFor(id)
      if(!r||mode==='horde'&&r.trade)return false
    }else if(kind!=='item'||!Object.hasOwn(items,id))return false
    if(row.expand===true&&(!Object.hasOwn(row,'expand')||!canExpand(row,mode)))return false
    const key=kind+'~'+id
    if(seen.has(key))return false
    seen.add(key)
  }
  return true
}

export function listOutfit(name){
  const preset=presets.find(p=>p.name===name&&!p.stagewear)
  if(!preset)return
  const ids=preset.items.map(k=>recoverable.get(k)?.id).filter(Boolean)
  if(ids.length>1)return {index:preset.id,ids}
}
function addSet(g,value){
  const preset=presets.find(p=>String(p.id)===value&&!p.stagewear)
  const set=preset&&listOutfit(preset.name)
  if(!set)return false
  const more=set.ids.filter(id=>!targetCount(g,'item',id))
  if(!more.length)return false
  const rows=[...g.shopping??[],...more.map(id=>({kind:'item',id,n:1}))]
  if(!validList(rows,g.mode)){
    g.message('Make room for '+more.length+' items on your list')
    return false
  }
  g.shopping=rows
  return true
}

// Rebuild the proposal from the host’s current supplies and shelter. It
// adds only the displayed shortages, leaving unrelated goals in place.
function addNight(g,code){
  const plan=shoppingPlan(g),kit=nightKit(g,plan)
  if(!kit?.token||kit.token!==code)return false
  const rows=plan.rows.slice()
  for(const {kind,id,n} of kit.goals){
    const at=rows.findIndex(row=>match(row,kind,id))
    if(at===-1)rows.push({kind,id,n})
    else rows[at]={...rows[at],n}
  }
  if(!validList(rows,g.mode)){
    g.message('Make room on your shopping list first')
    return false
  }
  g.shopping=rows
  return true
}

function replace(g,kind,id,n){
  const list=g.shopping??[]
  const row=list.find(r=>match(r,kind,id))
  if(!row&&list.length>=listLimit){
    g.message('List full · remove an entry first')
    return false
  }
  const next=row?list.flatMap(r=>r!==row?r:n?[{...row,n}]:[]):[...list,{kind,id,n}]
  if(!validList(next,g.mode))return false
  if(next.length)g.shopping=next
  else delete g.shopping
  return true
}

function expand(g,fields){
  const [,kind,id,n,enable]=fields
  const row=g.shopping?.find(r=>match(r,kind,id))
  if(fields.length!==5||!row||String(row.n)!==n||enable!==(row.expand?'0':'1')||!canExpand(row,g.mode))return false
  g.shopping=g.shopping.map(r=>r!==row?r:row.expand?{kind,id,n:row.n}:{...row,expand:true})
  return true
}

// Preview exactly the list that will replace the current one. Other jobs
// share components, so quoting this recipe in isolation can underprice it.
export function planOrder(g,id,n){
  if(!Number.isInteger(n)||n<1||n>targetLimit('recipe'))return
  const rows=(g.shopping??[]).slice()
  const index=rows.findIndex(row=>match(row,'recipe',id)),prior=rows[index]
  const row={kind:'recipe',id,n}
  if(canExpand(row,g.mode))row.expand=true
  if(prior)rows[index]=row
  else rows.push(row)
  if(!validList(rows,g.mode))return
  const token=prior?.n===n&&prior.expand===row.expand?null:
    ['order',id,prior?.n??0,Number(!!prior?.expand),n].join('~')
  return {token,rows,prior,row}
}

// Include the old count so that a delayed double click cannot remove a
// newly tracked batch or restore one already completed at the bench.
export function editList(g,code){
  if(g.dead||g.health<=0||typeof code!=='string'||code.length>160)return false
  const fields=code.split('~')
  if(fields[0]==='night')return addNight(g,code)
  if(fields[0]==='expand')return expand(g,fields)
  if(fields[0]==='order'){
    const order=planOrder(g,fields[1],Number(fields[4]))
    if(order?.token!==code)return false
    g.shopping=order.rows
    return true
  }
  if(fields[0]==='set'&&fields.length===2)return addSet(g,fields[1])
  const [kind,id,old,n]=fields
  if(fields.length!==4||!/^(0|[1-9]\d?)$/.test(n)||old===n||
    String(targetCount(g,kind,id))!==old)return false
  return replace(g,kind,id,Number(n))
}
export function madeForList(g,recipe,count){
  const id=recipe.key??recipe.id,n=targetCount(g,'recipe',id)
  if(n)replace(g,'recipe',id,Math.max(0,n-count))
}

export function shoppingPlan(g,rows=g.shopping??[]){
  const need=new Map()
  // An equipped piece already counts towards a keep-on-hand target. With
  // no such target it still needs protecting when another recipe uses it.
  const worn=new Set(Object.values(g.equip??{}))
  for(const row of rows)if(row.kind==='item')worn.delete(row.id)
  function add(id,n){
    const entry=need.get(id)??{id,held:g.bag[id]||0,wanted:Number(worn.has(id))}
    entry.wanted+=n
    need.set(id,entry)
  }
  let making=false
  for(const {kind,id,n,expand} of rows){
    if(expand||kind==='recipe')making=true
    if(expand)continue
    if(kind==='item')add(id,n)
    else for(const [key,cost] of Object.entries(recipeFor(id).cost))add(key,n*cost)
  }
  const shortcuts=new Set()
  const steps=making?materialPlan(g,rows,need,add,shortcuts,worn):[]
  let missing=0
  for(const entry of need.values()){
    entry.left=Math.max(0,entry.wanted-entry.held)
    if(entry.left)missing++
  }
  return {rows,need,missing,steps,shortcuts}
}

export function listMatch(plan,id){
  if(!plan)return
  const exact=plan.need.get(id)
  if(exact?.left)return {id,n:exact.left,direct:true}
  if(plan.shortcuts?.has(id))return {id,component:true}
  if(!plan.missing)return
  const salvage=items[id]?.salvage
  if(!salvage)return
  for(const [key,n] of Object.entries(salvage)){
    if(plan.need.get(key)?.left)return {id:key,n,direct:false}
  }
}
