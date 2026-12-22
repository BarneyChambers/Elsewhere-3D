import {inventoryGear,issued} from './ratings.js'
import {conflicts} from './wardrobe.js'

// Keep the original six pose fields in their wire order. Additional slots
// travel as a fitted appearance just like dyed gear or a custom outfit.
export const poseSlots=['body','back','hands','feet','legs','neck']
export const accessorySlots=['head','eyes','face','suit','base','socks','waist','sling','wrist','jewellery',
  'radio','tool','shoulders','elbows','forearms','knees','shins','holster','pouches','harness']
// Fit a worn one-piece first so its seals displace the cosmetic look
// consistently. The old packed pose always keeps its six original slots.
export const wornSlots=['suit',...poseSlots,...accessorySlots.filter(k=>k!=='suit')]
export const packSlots=['body','legs','back','hands','feet','neck',...accessorySlots]
export const gearLabels={back:'Bag',body:'Outerwear',legs:'Trousers',hands:'Hands',feet:'Footwear',gun:'In hand',
  neck:'Neck',head:'Headwear',eyes:'Eyewear',face:'Face',suit:'Full outfit',base:'Base layer',
  socks:'Socks',waist:'Belt',sling:'Shoulder bag',wrist:'Watch',jewellery:'Jewellery',radio:'Radio',
  tool:'Accessory',shoulders:'Shoulders',elbows:'Elbows',forearms:'Forearms',knees:'Knees',shins:'Shins',
  holster:'Holster',pouches:'Pouches',harness:'Harness'}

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
  let reduction=body+head*(1-body)
  for(const key of ['suit','shoulders','elbows','forearms','knees','shins','tool']){
    const extra=issued[equip[key]]?.mitigation
    if(extra)reduction+=extra*(1-reduction)
  }
  return reduction
}
