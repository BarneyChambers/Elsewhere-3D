import {campContact} from './camp-contact.js'
import {privateParcel} from './stock/parcels.js'
import {campSource} from './caravan.js'
import {dist2} from './geo.js'
import {autoWear,items} from './items.js'
import {roomFor} from './packing.js'
import {phrase} from './message-format.js'
import {inScope,takeStacks,validAmount,validScope,neededItems,listedUnits} from './transfer-plan.js'
import {outfitPlan,putOnSet} from './wardrobe/dressing.js'

export const reachRadius=2.75
// A stopped driver can still use their own boot. Seated passengers,
// pilots and travellers cannot forage along a moving route. During a
// dismount only the explicitly opened boot of that vehicle is eligible.
export const canSearch=(g,vehicle)=>!g.flight&&!g.dead&&!g.passenger&&!g.pilot&&!g.helm&&!g.trainTrip&&
  (!g.board||!!vehicle&&g.board.id===vehicle&&g.board.exit&&g.board.elapsed>=0&&!g.board.pickup)
export function withinReach(g,f,room=g.space.room(g.p,g.y)){
  if(!f||!canSearch(g)||g.driving||f.room&&f.room!==room?.id)return false
  if(g.vault||g.descent||f.support&&f.support!==g.support)return false
  if(f.type==='stash')return g.structures.includes(f)&&campContact(g,f)
  if(dist2(g.p,f.p)>reachRadius**2)return false
  const y=f.y??g.space.height(f.p)
  if(Math.abs(y-g.y)>2.1)return false
  if(f.story!==undefined&&f.story!==(room?.level||0))return false
  // A short ray to the item itself, regardless of which way the camera
  // faces. Ignore the storage box being inspected, never walls or doors.
  return g.space.cast(g.p,g.y+(g.crouch?.94:1.36),f.p,y+.28,.012,f.id)>.985
}

export function vicinity(g){
  if(!canSearch(g))return []
  const {space,p}=g,room=space.room(p,g.y)
  const sources=new Map()
  const add=f=>{
    if(!f||sources.has(f.id))return
    const bag=g.peekLoot(f)
    if(!f.storage&&!Object.keys(bag).length)return
    sources.set(f.id,{f,bag,distance:Math.sqrt(dist2(p,f.p))})
  }
  if(!g.driving){
    for(const list of [space.nearby(p,'containers',reachRadius,room),g.drops,g.structures.filter(b=>b.storage)]){
      for(const f of list)if(withinReach(g,f,room)){
        add(privateParcel(g,f))
        add(f)
      }
    }
  }
  const camper=campSource(g)
  if(camper)add(camper)
  for(const boot of g.nearbyBoots())add(boot)
  return [...sources.values()].sort((a,b)=>a.distance-b.distance||a.f.id.localeCompare(b.f.id))
}

export function takeNearby(g,sourceId,id,amount=1,equip=false,autoEquip=true){
  return acquire(g,sourceId,id,amount,equip?'wear':autoEquip?'auto':'pocket')
}
export function takeInHands(g,sourceId,id){
  return acquire(g,sourceId,id,1,'carry')
}
function acquire(g,sourceId,id,amount,mode){
  // Re-query the real source. A menu refresh, empty drop or a different
  // floor must never duplicate loot or pick up a different row.
  if(!validAmount(amount))return 0
  const source=vicinity(g).find(s=>s.f.id===sourceId)
  if(!source||!Object.hasOwn(items,id)||!source.bag[id])return 0
  const {f}=source
  g.reveal(f)
  if(mode==='wear')return g.wearFrom(f,id)
  if(mode==='auto'&&source.bag[id]===1&&autoWear(g,id,f))return g.wearFrom(f,id,'auto')
  const carry=mode==='carry'
  const n=g.transfer(f,id,amount,false,false,carry?'carry':'take')
  if(n){
    g.cleanDrop(f)
    if(carry)g.holdItem(id,false)
  }
  return n
}

export function wearSet(g,sourceId,key){
  const source=vicinity(g).find(s=>s.f.id===sourceId)
  const plan=source&&outfitPlan(g,source.f,source.bag)
  if(!plan||plan.key!==key){g.message('Outfit unavailable · check the source');return 0}
  if(plan.reason){g.message(plan.reason);return 0}
  g.reveal(source.f)
  return putOnSet(g,source.f,key)
}

export function collectNearby(g,sourceId,scope,allowStack){
  if(!validScope(scope))return 0
  const needed=scope==='needed'?neededItems(g):null
  const nearby=vicinity(g).filter(s=>(!sourceId||sourceId===s.f.id)&&
    (!scope||Object.keys(s.bag).some(id=>inScope(id,scope,needed))))
  const mission=s=>s.f.id===g.mission?.cache?1:0
  nearby.sort((a,b)=>mission(b)-mission(a))
  // Leave duplicate sources sealed when the nearer stack covers the goal.
  const sources=nearby.filter(s=>!needed||listedUnits(needed,s.bag)).map(s=>s.f)
  for(const f of sources)g.reveal(f)
  const {moved:count,left:remaining,reason,waiting}=takeStacks(g,sources,scope,allowStack)
  for(const f of sources)g.cleanDrop(f)
  if(waiting)g.message('Waiting for supplies')
  else if(!count&&!remaining&&needed)g.message('Nothing on the list in reach')
  else if(!count&&!remaining)g.message(scope==='clothing'?'No clothing in reach':'No supplies in reach')
  else g.message('Took '+count+(count===1?' item':' items')+(remaining?' · '+phrase('inventory.leftBehind','{remaining} left behind',{remaining})+(reason?' · '+reason:''):''))
  return count
}

export function canWear(g,id){
  const slot=items[id]?.slot
  return !!slot&&!roomFor(g,{[id]:1},{...g.equip,[slot]:id})
}
