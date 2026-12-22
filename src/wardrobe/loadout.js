import {inventoryGear,issued} from './ratings.js'
import {conflicts} from './wardrobe.js'

// Keep the original six pose fields in their wire order. Additional slots
// travel as a fitted appearance just like dyed gear or a custom outfit.
export const poseSlots=['body','back','hands','feet','legs','neck']
export const accessorySlots=['head','eyes','face']
export const wornSlots=[...poseSlots,...accessorySlots]
export const packSlots=['body','legs','back','hands','feet','neck',...accessorySlots]
export const gearLabels={back:'Bag',body:'Outerwear',legs:'Trousers',hands:'Hands',feet:'Footwear',gun:'In hand',
  neck:'Neck',head:'Headwear',eyes:'Eyewear',face:'Face'}

// Two physical items must never occupy incompatible mounts. A failed
// attempt leaves both inventories intact. Cosmetic layers are resolved
// separately by visibleWardrobe and do not consume pockets.
export function obstructingGear(equip,id,slot){
  const cut=inventoryGear[id]
  if(!cut)return
  for(const key of wornSlots){
    if(key===slot)continue
    const held=equip[key],other=inventoryGear[held]
    // The medical sling is an existing neck reward. Its pockets must
    // remain available with either a satchel or a backpack on the back.
    if(!other||id==='skylark'&&key==='back'||held==='skylark'&&slot==='back')continue
    if(conflicts({items:[{id:other,side:'both'}]},cut).length)return held
  }
}

export function protection(equip){
  const body=issued[equip.body]?.mitigation||0,head=issued[equip.head]?.mitigation||0
  return body+head*(1-body)
}
