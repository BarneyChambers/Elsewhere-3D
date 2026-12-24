import {dist2} from './geo.js'
import {looseId} from './stock/loose.js'
import {dropPoint} from './stock/placing.js'

// Only a loose pile or the Exploration starter pack can follow the player
// ashore. Leave cargo, other actors, deliveries and authored caches alone.
function loose(f){
  return !f.support&&f.story==null&&!f.storage&&!f.atShelf&&!f.room&&
    (f.kind==='dropped'&&/^drop\/\d+$/.test(f.id)||f.kind==='cache'&&f.id==='drop/camp-kit')
}

// Sector activation has already settled drops onto the new surface.
// Compare against the untouched checkpoint so ordinary riverbed items
// stay put. Keep each original stock key, expiry and garment record.
export function recoverCopyDrops(g,origin,drops){
  const s=g.space
  if(!drops?.length||g.swimming||g.driving||g.support||!s.water(origin)||s.water(g.p,g.y))return
  const previous=new Map()
  for(const f of drops){
    // The Exploration pack is placed 4.5 m from the arrival point.
    if(loose(f)&&dist2(f.p,origin)<=5**2)previous.set(f.id,f)
  }
  if(!previous.size)return
  // Each placement also scans the other piles. Bound that work on a
  // crowded checkpoint, then use the usual fallback at the player's feet.
  let moved=0
  for(const f of g.drops){
    const old=previous.get(f.id)
    if(!old||!loose(f)||old.kind!==f.kind||dist2(old.p,f.p)>0||old.y-f.y<1.5||
      !s.water(f.p,f.y)||!Object.keys(g.cache[f.id]??{}).length)continue
    const p=moved<16?dropPoint(g,looseId(g,f)):g.p
    f.p=p.slice()
    f.y=s.ground(p,g.y)+.12
    previous.delete(f.id)
    moved++
  }
}
