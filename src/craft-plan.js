import {sewingTable,sewAtTable,needlework} from './wardrobe/pattern-book.js'
import {items} from './items.js'
import {trades} from './trade-goods.js'
import {roomFor} from './packing.js'
import {withinReach,reachRadius} from './vicinity.js'

export const craftLimit=12

// Resolve both stations once for an open catalogue. Check again at the
// moment of crafting, including for a machine whose loose goods are gone.
export function stations(g){
  const result={bench:false,sewing:false}
  if(!g.space?.nearby||g.driving||g.passenger||g.flight||g.pilot||g.helm||g.board)return result
  const room=g.space.room(g.p,g.y)
  for(const f of g.space.nearby(g.p,'containers',reachRadius,room)){
    const sewing=sewingTable(f)
    if(!sewing&&f.fitting!=='bench'||!withinReach(g,f,room))continue
    if(sewing)result.sewing=true
    else result.bench=true
    if(result.bench&&result.sewing)break
  }
  return result
}
export const atBench=g=>stations(g).bench
export function stationFor(place,r){
  if(!r.bench)return true
  if(typeof place==='boolean')return place
  return place.bench||place.sewing&&sewAtTable(r)
}

// Both the menu and the action price the whole exchange. A larger batch can
// free a stack slot that a single item would leave occupied.
export function craftPlan(g,r,count=1,fire=g.atFire,bench,recovered){
  if(!r||!Number.isInteger(count)||count<1||count>craftLimit)return {reason:'Invalid batch'}
  const delta={...recovered}
  let missing=0,have=0
  for(const [id,n] of Object.entries(r.cost)){
    const held=(g.bag[id]||0)+(delta[id]||0)
    if(held<n*count)missing++
    if(held)have++
    delta[id]=(delta[id]||0)-n*count
  }
  const total=r.n*count
  delta[r.id]=(delta[r.id]||0)+total
  const cold=r.fire&&!fire
  const needsBench=!!r.bench&&!stationFor(bench??stations(g),r)
  const lesson=r.lesson&&!g.tradeskills?.known.includes(r.lesson)
  const reason=lesson?'Study '+trades[r.lesson][0]+' in Journal → Trades':missing?'Missing '+missing+(missing===1?' ingredient':' ingredients'):
    cold?'Find a fire, canteen or caravan':needsBench?
      sewAtTable(r)?'Stand by a sewing table or workbench':'Stand beside a workbench':roomFor(g,delta)
  return {r,reason,cold,needsBench,missing,have,total,delta}
}
export function maxBatch(g,r){
  const ceiling=Math.min(craftLimit,...Object.entries(r.cost).map(([k,n])=>Math.floor((g.bag[k]||0)/n)))
  if(ceiling<2)return 0
  const fire=g.atFire,bench=r.bench&&stations(g)
  for(let n=ceiling;n>=2;n--)if(!craftPlan(g,r,n,fire,bench).reason)return n
  return 0
}
const garments={
  head:'head hat headwear',face:'face',hands:'hands gloves',neck:'neck scarf',back:'back pack bag',sling:'sling bag',
  shirt:'shirt top',mid:'mid layer',body:'outerwear coat jacket',suit:'suit',base:'base layer',
  legs:'trousers legs pants',feet:'footwear shoes feet',socks:'socks'
}
export function matchesRecipe(r,query){
  if(!query)return true
  const names=[r.id,...Object.keys(r.cost)].map(k=>items[k].name).join(' ')+(r.bench?' workbench':'')+
    (needlework(r)?' sewing '+(garments[items[r.id].slot]||'')+(r.cost.thread||r.id==='thread'?' thread':''):'')+
    ' '+(r.edition||'')+' '+(r.trade?trades[r.trade][0]:'')
  return query.toLowerCase().trim().split(/\s+/).every(word=>names.toLowerCase().includes(word))
}
