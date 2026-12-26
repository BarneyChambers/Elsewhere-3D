import {firstExpiry} from '../food/freshness.js'
import {items} from '../items.js'
import {stockName} from './specialties.js'
import {wardrobePlan} from '../household/packing.js'
import {phrase} from '../message-format.js'

// Only identify a loose, already published stack. A dedicated client can
// see an empty shell before its contents arrive. Inspecting the floor must
// never generate stock, reveal a parcel or settle a fridge on the host.
export function looseId(g,f){
  if(f.kind!=='dropped'||f.atShelf||f.outfit||f.gear||f.storage)return
  const bag=g.cache[f.id]
  if(!bag)return
  let only
  for(const id in bag){
    if(!Object.hasOwn(bag,id)||!bag[id])continue
    if(only||!Object.hasOwn(items,id)||!Number.isSafeInteger(bag[id])||bag[id]<0)return
    only=id
  }
  if(!only)return
  const dates=g.storedExpiry?.[f.id]?.[only]
  if(firstExpiry(dates)<=g.clock){
    // A partially spoiled pile will show as two stacks after the next
    // storage check. Keep the generic label until the player searches it.
    if(Array.isArray(dates)&&dates.at(-1)[0]>g.clock)return
    return 'spoiled'
  }
  return only
}

export function groundName(g,f,prompt=false){
  if(f.fitting==='wardrobe'&&!f.issueName&&wardrobePlan(g,f)?.tall)return phrase('household.wardrobe','Wardrobe')
  const id=looseId(g,f)
  if(!id)return stockName(f)
  const bag=g.cache[f.id]
  const count=bag[id]||Object.values(bag).find(n=>n>0)
  const source=f.id.startsWith('drop/party/')?'Shared · ':prompt?'':'Dropped · '
  return source+items[id].name+(count>1?' × '+count:'')
}
