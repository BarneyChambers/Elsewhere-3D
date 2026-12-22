import {hash,random} from '../geo.js'
import {specialties,specialtyFor} from './specialties.js'
import {stockVenue} from './workwear.js'

// One loose item on a real work surface. Use the same departments as
// the surrounding stock, but only the small things that fit on a table.
// Each listed item has an equal share of that department's displays.
const shown={
  optician:'lens',dentist:'gauze coldPack',paediatric:'comfortTin plasters',ambulance:'fieldPad foilSheet',
  prescriptions:'travelDrops gauze',veterinary:'gauze',watches:'watch',art:'postcard slides',
  photography:'slides',cinema:'soda chocolate',theatre:'thread sewing',strings:'cassette',jazz:'cassette soda',
  sanctuary:'book letter',library:'book diary',sorting:'letter parcel',terminal:'ticket postcard',
  coachHall:'postcard',flightHall:'postcard',crossing:'water postcard',
  freight:'parcel tape',ramp:'tape letter',radar:'cell compass',astronomy:'lens slides',
  marine:'compass line',aquarium:'water',alpine:'heatPouch fieldTonic',sports:'boostGel coldPack muscleRub',
  dance:'ankleWrap coldPack',boxing:'fingerTape coldPack',pool:'soap muscleRub',games:'dice soda',
  billiards:'eightball',bicycle:'bell',paint:'tape',roadside:'roadbook water',mill:'flour oats',
  timber:'braid',electrical:'cell fuse wire',pottery:'crock',haberdashery:'sewing thread',laundry:'soap',
  footwear:'thread',produce:'apple tomato lemon',orchard:'apple pear marmalade',dairy:'milk cheese',apiary:'honey',
  greenhouse:'seed',stables:'carrot',seafood:'tuna lemon',smokehouse:'sausage matches',cold:'milk cheese',
  cannery:'beans tuna sweetcorn',deli:'cheese tomato',takeaway:'soda',sweets:'chocolate honey',gelato:'milk chocolate'
}
const stand=(label,ids)=>({label,ids:ids.split(' ')})
export const displays={
  ...Object.fromEntries(Object.entries(shown).map(([key,ids])=>[key,stand(specialties[key].name,ids)])),
  reception:stand('Public desks','letter book'),mall:stand('Shopping centre','letter tape'),
  patrol:stand('Police station','radio cell'),rescue:stand('Fire station','fieldPad foilSheet'),
  garage:stand('Repair garage','wire fuse'),guest:stand('Hotel','soap travelDrops'),
  barber:stand('Barber and salon','soap'),grain:stand('Grain stores and drying houses','oats braid')
}

const local={police:'patrol',fire_station:'rescue'}
const venues={mall:'mall',oast:'grain',gambrel:'grain',spares:'garage'}
const services={civic:'reception',salon:'barber',hotel:'guest'}
const lookup=(table,key)=>Object.hasOwn(table,key)?table[key]:null

export function displayFor(room,place){
  // The ground-floor tenant does not own an apartment or office upstairs.
  const venue=stockVenue(room)
  const tenant=room.level?null:lookup(venues,venue)??lookup(local,room.business)??
    specialtyFor({venue,business:room.business,fitting:'shelf'})
  const line=tenant??lookup(services,place)
  const stand=lookup(displays,line)
  if(!stand)return
  const item=random(hash(room.id+'/worktop',room.salt)).pick(stand.ids)
  return {item,line}
}

// A previously revealed surface belongs to the save, even across a
// catalogue change. Never replace an old pickup, or refill an empty one.
export function visiblePickup(item,bag){
  if(!bag||bag[item])return item
  if(bag.spoiled)return 'spoiled'
  return Object.keys(bag).find(key=>bag[key]>0)
}
