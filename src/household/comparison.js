import {phrase} from '../message-format.js'
import {items} from '../items.js'
import {insulation,rainProtection} from '../climate.js'
import {kgLimit,slotLimit} from '../packing.js'
import {obstructingGear,protection,wornSlots} from '../wardrobe/loadout.js'
import {issued} from '../wardrobe/ratings.js'
import {dyeName} from '../wardrobe/fabric-picker.js'
import {searchedWardrobe} from './packing.js'

const change=n=>(n>0?'+':'−')+Math.abs(n)
const points=n=>Math.round(100*n)

// Use actual worn bonuses and the condition of the player's clothes.
// Compare one piece in isolation. A take does not promise a swap and a
// gain in total pocket capacity is not a promise of that many free slots.
export function layerDifference(g,id){
  const slot=items[id]?.slot
  if(!wornSlots.includes(slot))return ''
  const current=g.equip,old=current[slot]
  if(id===old)return ''
  const clash=obstructingGear(current,id,slot)
  if(clash)return phrase('household.clash','Remove {name} before wearing',{name:items[clash].name})
  const equip={...current,[slot]:id},after={equip,garments:g.garments}
  const gain=[]
  const warmth=Math.round(10*(insulation(after)-insulation(g)))/10
  if(warmth)gain.push(phrase('household.warmth','{value} insulation',{value:change(warmth)}))
  const dry=points(rainProtection(g)),next=points(rainProtection(after))
  if(next!==dry)gain.push(phrase('household.rain','Rain cover {dry}% → {next}%',{dry,next}))
  const guard=points(protection(current)),armour=points(protection(equip))
  if(guard!==armour)gain.push(phrase('household.armour','Protection {guard}% → {armour}%',{guard,armour}))
  const slots=slotLimit(equip)-slotLimit(current)
  if(slots)gain.push(phrase('household.pockets','Pocket limit {value}',{value:change(slots)}))
  if(slot==='back'||slot==='suit'){
    const carry=kgLimit(g,equip)-kgLimit(g,current)
    if(carry)gain.push(phrase('household.weight','Carry limit {value} kg',{value:change(carry)}))
  }
  if(slot==='feet'){
    const before=points(issued[old]?.audibility??1),after=points(issued[id]?.audibility??1)
    if(before!==after)gain.push(phrase('household.noise','Footstep radius {before}% → {after}%',{before,after}))
    const saved=(issued[id]?.staminaSaving??0)-(issued[old]?.staminaSaving??0)
    if(saved>0)gain.push(phrase('household.endurance','Less effort to run'))
    if(saved<0)gain.push(phrase('household.heavy','More effort to run'))
  }
  if(!gain.length)return ''
  const effects=gain.join(' · ')
  return old?phrase('household.swap','In place of {name} · {effects}',{name:items[old].name,effects}):
    phrase('household.worn','When worn · {effects}',{effects})
}

export function wardrobeNote(g,f,id){
  if(!searchedWardrobe(g,f)||!g.cache[f.id][id])return ''
  const dye=g.storedFabrics?.[f.id]?.[id]
  return [dye&&dyeName(dye),layerDifference(g,id)].filter(Boolean).join(' · ')
}
