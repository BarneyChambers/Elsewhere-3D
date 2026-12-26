import {sewingTable,sewAtTable,needlework} from './wardrobe/pattern-book.js'
import {splitDyes,joinDyes} from './wardrobe/fabric-stack.js'
import {items} from './items.js'
import {trades} from './trade-goods.js'
import {packingAfter} from './packing.js'
import {withinReach,reachRadius} from './vicinity.js'
import {expiredCount,packAt} from './food/freshness.js'

export const craftLimit=12
export const craftXP=count=>4*count
export const wornPart=(g,id)=>!!items[id]?.slot&&g.equip?.[items[id].slot]===id
export function craftStock(g,id){
  if(id==='spoiled')return packAt(g).bag.spoiled||0
  const n=g.bag[id]||0
  return Math.max(0,n-expiredCount(g.perishable?.[id],n,g.clock)-Number(wornPart(g,id)))
}

// The first dye in a worn stack belongs to the survivor. Consume spare
// copies in pocket order, even when several go into the same batch.
export function spareFabrics(g,delta){
  if(!g.fabrics)return
  let saved
  for(const [id,n] of Object.entries(delta)){
    if(n>=0||!wornPart(g,id)||!g.fabrics[id]?.spares)continue
    const count=g.bag[id]-1
    const {taken,left}=splitDyes(g.fabrics[id],count+1,1)
    saved??={}
    saved[id]=joinDyes(taken,1,splitDyes(left,count,-n).left,count+n)
  }
  return saved
}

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
export function craftPlan(g,r,count=1,fire=g.atFire,bench,recovered,preview=false){
  if(!r||!Number.isInteger(count)||count<1||count>craftLimit)return {reason:'Invalid batch'}
  const delta={...recovered}
  let missing=0,have=0,worn
  for(const [id,n] of Object.entries(r.cost)){
    const held=craftStock(g,id)+(delta[id]||0)
    if(held<n*count){
      missing++
      if(wornPart(g,id))worn=id
    }
    if(held)have++
    delta[id]=(delta[id]||0)-n*count
  }
  const total=r.n*count
  delta[r.id]=(delta[r.id]||0)+total
  const cold=r.fire&&!fire
  const needsBench=!!r.bench&&!stationFor(bench??stations(g),r)
  const lesson=r.lesson&&!g.tradeskills?.known.includes(r.lesson)
  const blocked=r.trade&&g.mode==='horde'?'Trades unavailable in Horde':lesson?'Study '+trades[r.lesson][0]+' in Journal → Trades':
    worn?'Take off '+items[worn].name+' or use a spare':missing?'Missing '+missing+(missing===1?' ingredient':' ingredients'):
    cold?'Find a fire, canteen or caravan':needsBench?
      sewAtTable(r)?'Stand by a sewing table or workbench':'Stand beside a workbench':''
  const after=(!blocked||preview&&!missing)&&packingAfter(packAt(g),delta)
  return {r,reason:blocked||after.reason,cold,needsBench,missing,have,total,delta,...(preview&&{after:after||null})}
}
export function maxBatch(g,r){
  const ceiling=Math.min(craftLimit,...Object.entries(r.cost).map(([k,n])=>Math.floor(craftStock(g,k)/n)))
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
