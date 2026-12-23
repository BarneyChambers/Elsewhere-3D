import {items} from '../items.js'
import {stockName} from './specialties.js'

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
  return g.storedExpiry?.[f.id]?.[only]<=g.clock?'spoiled':only
}

export function groundName(g,f,prompt=false){
  const id=looseId(g,f)
  if(!id)return stockName(f)
  const bag=g.cache[f.id]
  const count=bag[id]||Object.values(bag).find(n=>n>0)
  const source=f.id.startsWith('drop/party/')?'Shared · ':prompt?'':'Dropped · '
  return source+items[id].name+(count>1?' × '+count:'')
}
