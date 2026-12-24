import {hash,random} from './geo.js'
import {placeKind} from './places.js'

// The first floor above a shop can be a flat or a continuation of the
// business. Taller live/work buildings have homes above the working floors.
export function upstairsUse(base,level){
  // The village shopkeeper lives over the shop, including the publican.
  if(base.shire&&base.store&&!base.hall)return null
  if(base.abbey)return base.business
  if(base.campus&&base.campus!=='residence')return base.business
  const kind=placeKind(base)
  if(base.hall)return null
  if(['medical','school','office','books','bank','hotel','civic','laboratory','pavilion'].includes(kind))return base.business
  if(!base.store)return null
  if(base.type==='tools')return level===1?base.business:'office'
  if(level!==1||hash(base.id+'/staff',base.salt)%5>=2)return null
  if(['bakery','restaurant','coffee','pub','butcher'].includes(kind))return 'bakery'
  return 'office'
}

// Household descriptions still inform stories and save-compatible names.
// The occupied floor solver derives positions directly from usable space.
const homes=['studio','galley','family','shared','atelier','study','parlour','terrace','lodgings']
const preferred={
  meal:'family',pieDay:'galley',bottling:'galley',traveller:'lodgings',departure:'shared',
  letters:'study',birdwatch:'study',garden:'terrace',seedlings:'terrace',cards:'parlour',lateShow:'parlour',
  sewingRoom:'atelier',clocks:'atelier',painter:'atelier',medic:'studio',radio:'studio'
}

const workplaces={
  grocery:'market',bakery:'bakery',butcher:'bakery',restaurant:'dining',coffee:'dining',pub:'pub',
  medical:'clinic',school:'classroom',laboratory:'laboratory',pavilion:'changing',office:'office',
  bank:'bank',books:'library',auto:'workshop',hardware:'workshop',electronics:'repair',clothes:'boutique',
  salon:'salon',hotel:'hotel',gift:'gift',florist:'garden',civic:'civic',transit:'station',farm:'farm'
}

export function planFor(room,story,area){
  const r=random(hash('floor plan',room.salt))
  const kind=placeKind(room)
  if(room.hall)return {name:room.hall}
  if(kind==='home'&&!room.store){
    if(room.campus==='residence'||room.abbey==='dormitory'){
      const name=r.pick(['shared','lodgings'])
      return {name,home:true,story}
    }
    const suitable=area<81?['studio','galley','study','terrace']:room.tier>0?['parlour','family','study','terrace','galley']:
      room.tier<0?['atelier','shared','lodgings','galley','family']:homes
    const name=suitable.includes(preferred[story])&&r()<.52?preferred[story]:r.pick(suitable)
    return {name,home:true,story}
  }
  // A roadside unit has its own outside door. Keep the reception and
  // guest corridors for buildings that actually contain several rooms.
  const name=room.business==='motel'&&!room.stairs&&area<=95?'motel':
    room.business==='post_office'?'post_office':workplaces[kind]
  return {name,kind,variant:r.int(0,2)}
}
