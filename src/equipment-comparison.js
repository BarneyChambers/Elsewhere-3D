import {insulation} from './climate.js'
import {packAt} from './food/freshness.js'
import {items} from './items.js'
import {phrase} from './message-format.js'
import {clothing,kgLimit,packingAfter,slotLimit} from './packing.js'
import {protection} from './wardrobe/loadout.js'

const signed=n=>n>0?'+'+n:String(n)

// An item in the pack trades places with the old piece. One from a
// container adds its weight AND leaves the old piece in a pocket. A
// workbench may have spent that old piece in the recipe already.
export function equipmentComparison(g,id,mode='held',after){
  const slot=items[id]?.slot
  if(!clothing.includes(slot))return ''
  g=packAt(g)
  const worn=g.equip[slot]
  if(worn===id){
    if(mode!=='held')return ''
    const equip={...g.equip}
    delete equip[slot]
    const {reason,slots,limit,capacity}=packingAfter(g,{},equip)
    if(reason)return phrase('inventory.removeBlocked','To remove · {reason}',{reason})
    return phrase('inventory.removeAfter','After removal · {slots} / {limit} slots · {capacity} kg limit',{slots,limit,capacity})
  }
  const pack=after?.bag?Object.assign(Object.create(g),{bag:after.bag,equip:after.equip}):g
  const equip={...pack.equip,[slot]:id}
  const slots=slotLimit(equip)-slotLimit(g.equip)
  const kg=kgLimit(g,equip)-kgLimit(g)
  const heat=Math.round((insulation({equip,garments:g.garments})-insulation(g))*10)/10
  const before=Math.round(protection(g.equip)*100),guard=Math.round(protection(equip)*100)
  const notes=[]
  if(slots)notes.push(phrase('inventory.slots','{slots} slots',{slots:signed(slots)}))
  if(kg)notes.push(phrase('inventory.carry','{kg} kg limit',{kg:signed(kg)}))
  if(heat)notes.push(phrase('inventory.insulation','{heat} insulation',{heat:signed(heat)}))
  if(guard!==before)notes.push(phrase('inventory.guard','Infected damage reduction {before}% → {guard}%',{before,guard}))
  if(mode!=='craft'||after?.bag){
    const result=packingAfter(pack,mode==='source'?{[id]:1}:{},equip)
    if(result.reason)notes.push(phrase('inventory.equipBlocked','Equip blocked · {reason}',{reason:result.reason}))
    else if(slots||kg)notes.push(phrase('inventory.equipped','{used} / {limit} slots after',{used:result.slots,limit:result.limit}))
  }
  if(!notes.length)return worn?phrase('inventory.wearing','Wearing {name} · {effect}',{name:items[worn].name,effect:items[worn].note}):''
  notes.unshift(worn?phrase('inventory.swap','If worn instead of {name}',{name:items[worn].name}):phrase('inventory.equip','If worn'))
  return notes.join(' · ')
}
