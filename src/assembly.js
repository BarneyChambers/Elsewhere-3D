import {items,preparations} from './items.js'
import {stations,stationFor,craftPlan,craftLimit} from './craft-plan.js'
import {shoppingPlan,madeForList,planOrder} from './shopping.js'

// Only the first exchange may be confirmed. The rest are a dry run with
// detached packs, no experience, new food dates or simulated salvage.
function offer(g,{key,recipe:r,count},n){
  const token=[key,count,n,g.prepared?.[r.id]||0].join('~')
  return {key,id:r.id,count:n,total:n*r.n,cost:Object.entries(r.cost).map(([id,q])=>[id,n*q]),token}
}

function workshop(g,plan){
  const hold=new Map()
  for(const row of plan.rows)if(row.kind==='item')hold.set(row.id,row.n)
  for(const id of Object.values(g.equip??{}))if(id&&!hold.has(id))hold.set(id,1)
  return {hold,fire:g.atFire,bench:stations(g)}
}

function ceiling(g,r,count,hold){
  let n=Math.min(craftLimit,count)
  for(const [id,q] of Object.entries(r.cost))n=Math.min(n,Math.floor(((g.bag[id]||0)-(hold.get(id)||0))/q))
  return n
}

// A suggestion opens another recipe. Only an explicit player choice can
// make it or add it to the list. Never change a requested method, borrow
// kept stock, assume future salvage, or trade one shortage for another.
const substitutes=preparations.filter(r=>r.key)
export function componentOption(g,plan,shop){
  if(!shop||!plan.missing||!plan.steps.length)return
  const pinned=new Map(plan.rows.filter(r=>r.kind==='recipe').map(r=>[r.id,r.n]))
  const draft={shopping:plan.rows,mode:g.mode}
  let best
  for(const {recipe:base,count,key} of plan.steps){
    const need=count-(pinned.get(key)||0)
    if(!need||base.key)continue
    for(const r of substitutes){
      if(r.id!==base.id||pinned.has(r.key))continue
      const max=ceiling(g,r,Math.ceil(need*base.n/r.n),shop.hold)
      for(let n=1;n<=max;n++){
        if(craftPlan(g,r,n,shop.fire,shop.bench).reason)continue
        const order=planOrder(draft,r.key,n)
        if(!order)continue
        const next=shoppingPlan(g,order.rows)
        if([...next.need.values()].some(row=>row.left>(plan.need.get(row.id)?.left||0)))continue
        const saved=[]
        let units=0
        for(const {id,left} of plan.need.values()){
          const fewer=left-(next.need.get(id)?.left||0)
          if(fewer>0){saved.push([id,fewer]);units+=fewer}
        }
        if(!units)continue
        if(!best||next.missing<best.missing||next.missing===best.missing&&
          (units>best.units||units===best.units&&n<best.n))best={r,n,saved,units,missing:next.missing}
        if(!next.missing)break
      }
    }
  }
  return best
}

// One unit may need another pocket but a larger batch can empty a stack.
// Use the same range for both the list labels and the exchange itself.
export function stepStatus(g,{recipe:r,count},shop){
  const {hold,fire,bench}=shop
  const n=ceiling(g,r,count,hold)
  for(let size=n;size>1;size--)if(!craftPlan(g,r,size,fire,bench).reason)return {size}
  const {reason}=craftPlan(g,r,1,fire,bench)
  if(reason)return {reason}
  if(n<1){
    const id=Object.keys(r.cost).find(id=>g.bag[id]-r.cost[id]<(hold.get(id)||0))
    return {reason:'Keep '+items[id].name+' for your list'}
  }
  return {size:1}
}

export function assemblyPlan(g,plan=shoppingPlan(g)){
  const {steps}=plan
  if(!steps.length||g.dead||g.health<=0)return {route:[]}
  const shop=workshop(g,plan),{hold,fire,bench}=shop
  const pending=steps.find(({recipe:r})=>!stationFor(bench,r)||r.fire&&!fire||
    r.lesson&&!g.tradeskills?.known.includes(r.lesson))
  const route=[],seen=new Set()
  // Bound the cost for large shopping lists, including at a dedicated host.
  // For incomplete stock or a missing station, offer only a useful next step.
  const possible=!pending&&!plan.missing
  let checks=0,limited=false,first
  const shell={mode:g.mode,tradeskills:g.tradeskills,skill:key=>g.skill(key),testKit:g.testKit,loan:g.loan,loanCount:g.loanCount}
  function walk(pack,jobs){
    if(!jobs.steps.length)return true
    if(route.length>=24){limited=true;return false}
    const key=jobs.steps.map(s=>s.key+'~'+s.count).join('|')
    if(seen.has(key))return false
    seen.add(key)
    let block
    for(const step of jobs.steps){
      const r=step.recipe
      if(!stationFor(bench,r)||r.fire&&!fire)continue
      for(let n=ceiling(pack,r,step.count,hold);n>0;n--){
        if(++checks>400){limited=true;return false}
        const {reason,after}=craftPlan(pack,r,n,fire,bench,undefined,true)
        if(reason){block??={step,reason,after};continue}
        const {load,capacity,slots,limit}=after
        route.push({step,n,load,capacity,slots,limit})
        if(!possible)return false
        // Rebuilding from held parts may change the order of later steps,
        // especially when the last batch for a separate target is complete.
        const future={...shell,...after,shopping:jobs.rows}
        madeForList(future,r,n)
        const remaining=shoppingPlan(future)
        if(!remaining.missing&&walk(future,remaining))return true
        if(limited)return false
        route.pop()
      }
    }
    first??={route:route.slice(),block}
    return false
  }
  const complete=walk(g,plan)
  // Prefer the original order if no complete route was found. Explain
  // where that order would stop before asking for the first confirmation.
  const chosen=complete||!first?route:first.route
  const head=chosen[0]
  return {shop,route:chosen,complete,limited,pending,block:complete?null:first?.block,
    offer:head&&offer(g,head.step,head.n)}
}

export function nextCraft(g,plan=shoppingPlan(g)){
  return assemblyPlan(g,plan).offer
}

export function makeOrderedItem(g,token){
  if(typeof token!=='string'||!token||token.length>160)return
  const offer=nextCraft(g)
  if(offer?.token!==token||!g.craft(offer.key,offer.count))return
  const {id,total}=offer
  return {id,total,made:g.prepared[id]}
}

export const confirmCraft=(g,token)=>!!makeOrderedItem(g,token)
