import {stations,stationFor,craftPlan,craftLimit} from './craft-plan.js'
import {shoppingPlan} from './shopping.js'

// Offer one explicit exchange. A list may contain multiple trips' worth of
// supplies, so the next useful craft can be smaller than the job or a full
// inventory batch. Protect tracked stock and anything currently worn.
export function nextCraft(g,plan=shoppingPlan(g)){
  if(!plan.steps.length||g.dead||g.health<=0)return
  const hold=new Map()
  for(const row of plan.rows)if(row.kind==='item')hold.set(row.id,row.n)
  for(const id of Object.values(g.equip??{}))if(id&&!hold.has(id))hold.set(id,1)
  const fire=g.atFire,bench=stations(g)
  for(const {key,recipe:r,count} of plan.steps){
    if(!stationFor(bench,r)||r.fire&&!fire)continue
    const materials=Object.entries(r.cost)
    let n=Math.min(craftLimit,count)
    for(const [id,q] of materials)n=Math.min(n,Math.floor(((g.bag[id]||0)-(hold.get(id)||0))/q))
    for(;n>0;n--){
      const check=craftPlan(g,r,n,fire,bench)
      if(check.reason)continue
      const token=[key,count,n,g.prepared?.[r.id]||0].join('~')
      return {key,id:r.id,count:n,total:check.total,cost:materials.map(([id,q])=>[id,n*q]),token}
    }
  }
}

export function confirmCraft(g,token){
  if(typeof token!=='string'||!token||token.length>160)return false
  const offer=nextCraft(g)
  if(offer?.token!==token)return false
  return !!g.craft(offer.key,offer.count)
}
