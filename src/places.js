import {hash} from './geo.js'

// One identity for the frontage, stock on display and things a player
// can take. Keep the local generator's business, name and address intact.
const placeTypes={
  coffee:'cafe ice_cream coffee',
  pub:'bar pub biergarten',
  restaurant:'restaurant fast_food deli canteen',
  grocery:'grocery convenience greengrocer supermarket food market marketplace',
  bakery:'bakery pastry confectionery',
  butcher:'butcher seafood',
  medical:'dentist doctors hospital pharmacy clinic optician veterinary',
  clothes:'clothes shoes laundry tailor',
  salon:'beauty hairdresser barber',
  electronics:'electronics computer mobile_phone',
  auto:'garage garages car car_repair fuel bicycle motorcycle',
  hardware:'industrial warehouse hangar shed hardware weapons workshop factory',
  office:'office offices commercial post_office',
  civic:'museum townhall courthouse police fire_station theatre public church cathedral chapel place_of_worship community_centre',
  books:'books library',
  school:'school college kindergarten university',
  laboratory:'laboratory research_institute',
  pavilion:'sports_centre sports_hall',
  florist:'florist garden_centre greenhouse',
  gift:'jewelry jewellery gift art',
  farm:'farm barn cowshed farm_auxiliary stable',
  transit:'station train_station terminal transportation bus_station ferry_terminal',
  hotel:'hotel motel hostel guest_house',
  bank:'bank atm'
}
const byTag=new Map()
for(const [kind,tags] of Object.entries(placeTypes))for(const tag of tags.split(' '))byTag.set(tag,kind)
const fallback={medical:'medical',food:'grocery',tools:'hardware',clothes:'clothes',parts:'electronics',garden:'florist',library:'books'}
export function placeKind(room){
  if(room.hall)return 'civic'
  if(room.campus==='research'||room.campus==='science'&&room.level)return 'laboratory'
  if(room.campus==='pavilion')return 'pavilion'
  return byTag.get(room.business)||fallback[room.type]||(room.store?'grocery':'home')
}

const stories=['meal','traveller','letters','garden','radio','medic','birdwatch','sewingRoom',
  'clocks','cards','lateShow','bottling','pieDay','departure','painter','seedlings']
export {placeTypes,stories}
export const homeStory=room=>stories[hash(room.id+'/home',room.salt||0)%stories.length]

export function identity(room){
  const place=placeKind(room)
  return place==='home'?homeStory(room):place
}

// Called at generation time, before any search. Only the ground-floor
// counter is issued this tag. Upstairs tenants and desks cannot inherit it.
const frontages={
  police:['police','Police equipment locker'],weapons:['sporting','Sporting arms rack'],
  fire_station:['rescue','Fire rescue kit']
}
export function frontStock(room){
  if(room.level||room.hall||room.ghost||!Object.hasOwn(frontages,room.business))return
  const [issue,issueName]=frontages[room.business]
  return {issue,issueName}
}
