import {hash,roll} from './geo.js'

// One independent roll per actor. Do not consume locomotion, appearance or
// scavenging draws when changing the distribution of wearable equipment.
export const garments={vest:1,coat:2,jacket:3}
export const bags=['satchel','pack','ruck']
export const isWearable=id=>typeof id==='string'&&(bags.includes(id)||Object.hasOwn(garments,id))
export function infectedGear(id,seed){
  const salt=hash(id+'/wardrobe',seed)
  if(roll(salt)>.18)return
  const carrier=id.endsWith('/occupant')?.83:id.endsWith('/resident')?.24:.48
  const quality=roll(salt,2)
  if(roll(salt,1)<carrier)return quality<.68?'satchel':quality<.96?'pack':'ruck'
  return quality<.54?'jacket':quality<.87?'coat':'vest'
}

export function wornGear(g,z){
  if(!z.gear||!isWearable(z.gear))return
  if(z.dropped&&!g.cache['drop/'+z.id]?.[z.gear])return
  return z.gear
}
