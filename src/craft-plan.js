import {items} from './items.js'
import {trades} from './trade-goods.js'
import {roomFor} from './packing.js'
import {withinReach,reachRadius} from './vicinity.js'

export function atBench(g){
  if(!g.space?.nearby||g.driving||g.flight||g.pilot||g.helm||g.board)return false
  const room=g.space.room(g.p,g.y)
  return g.space.nearby(g.p,'containers',reachRadius,room).some(f=>f.fitting==='bench'&&withinReach(g,f,room))
}

// Both the menu and the action price the whole exchange. A larger batch can
// free a stack slot that a single item would leave occupied.
export function craftPlan(g,r,count=1,fire=g.atFire,bench,recovered){
  if(!r||!Number.isInteger(count)||count<1||count>12)return {reason:'Invalid batch'}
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
  const needsBench=!!r.bench&&!(bench??atBench(g))
  const lesson=r.lesson&&!g.tradeskills?.known.includes(r.lesson)
  const reason=lesson?'Study '+trades[r.lesson][0]+' in Journal → Trades':missing?'Missing '+missing+(missing===1?' ingredient':' ingredients'):
    cold?'Find a fire, canteen or caravan':needsBench?'Stand beside a workbench':roomFor(g,delta)
  return {r,reason,cold,needsBench,missing,have,total,delta}
}
export function maxBatch(g,r){
  const ceiling=Math.min(12,...Object.entries(r.cost).map(([k,n])=>Math.floor((g.bag[k]||0)/n)))
  if(ceiling<2)return 0
  const fire=g.atFire,bench=r.bench&&atBench(g)
  for(let n=ceiling;n>=2;n--)if(!craftPlan(g,r,n,fire,bench).reason)return n
  return 0
}
export function matchesRecipe(r,query){
  if(!query)return true
  const names=[r.id,...Object.keys(r.cost)].map(k=>items[k].name).join(' ')+(r.bench?' workbench':'')+
    ' '+(r.edition||'')+' '+(r.trade?trades[r.trade][0]:'')
  return query.toLowerCase().trim().split(/\s+/).every(word=>names.toLowerCase().includes(word))
}
