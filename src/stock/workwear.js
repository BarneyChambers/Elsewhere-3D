import {hash,random} from '../geo.js'
import {dress,garmentFabric} from '../wardrobe/wardrobe.js'
import {clothingManifest,inventoryGear,recoverable} from '../wardrobe/ratings.js'
import {militaryLine,militaryStock} from './military.js'

// One supply of freshly laundered work clothes per eligible workplace.
// The probabilities describe finding an unattended set at the workplace,
// not an independent chance for each drawer, floor or piece of clothing.
const department=(name,presets,chance=1,limit=0,slots=[])=>({name,presets,chance,limit,slots})
export const ranges={
  kitchen:department('Chef’s uniform',[19]),
  service:department('Dining room uniform',[108,108,20],.62),
  takeaway:department('Counter uniform',[20],.74),
  coffee:department('Café staff uniform',[108,20,20],.6),
  workshop:department('Mechanic’s gear',[17],.85),
  courier:department('Courier gear',[22],.6),
  mail:department('Postal uniform',[21]),
  ramp:department('Ground crew gear',[104]),
  ship:department('Deck crew gear',[27]),
  patrol:department('Patrol uniform',[31,31,31,34,35]),
  turnout:department('Firefighter’s gear',[36]),
  security:department('Guard uniform',[29],.4),
  medical:department('Clinical uniform',[101,102,38]),
  surgery:department('Surgical scrubs',[38]),
  rescue:department('Emergency response gear',[37,37,38]),
  lab:department('Laboratory clothing',[25],.84),
  trade:department('Workshop clothing',[112,105,16],.52),
  power:department('Electrical workwear',[26,105],.8),
  field:department('Farm workwear',[18,116],.72),
  forestry:department('Trail gear',[69,82],.7),
  games:department('Changing room kit',[8,76,78,79,114]),
  boxing:department('Boxing kit',[79]),
  climbing:department('Climbing gear',[82]),
  pool:department('Poolside gear',[109,109,110]),
  athletic:department('Training clothes',[8,8,78]),
  diving:department('Diving gear',[84]),
  event:department('Event staff kit',[115],.6),
  reception:department('Front desk uniform',[4,108],.42),
  cold:department('Cold store gear',[82,111],.8,3,['body','mid','hands','legs','head']),
  rail:department('Clothes rail',[1,2,3,4,5,6,7,9,10,11,12,13,14,15,92,113,114],1,3),
  shoes:department('Shoe display',[1,2,3,4,7,10,11,12,13,14,15,18,19,36,77,113],1,1,['feet']),
  wardrobe:department('Wardrobe',[1,2,3,4,5,6,7,8,9,10,11,12,13,14,15,61,113,114],1,2),
  hall:department('Outdoor clothing',[2,7,9,13,14,22,27,61,69,82,111,114],.8,1,['body','mid','hands','head','neck'])
}
// These individually stocked cuts suit the location but are not part
// of a complete preset. Keep the secondary draw on its own seed stream.
ranges.patrol.spares=['kepi','custodian']
ranges.workshop.spares=['weldingHelmet','toolBelt']
ranges.power.spares=['toolBelt']
ranges.event.spares=['santaHat','cravat','tailcoat','tutu']
ranges.rail.spares=['fedora','cravat','fleece','varsityJacket','tailcoat']
ranges.cold.spares=['ushanka','thermal','fleece']
ranges.forestry.spares=['boonie','thermal']
ranges.diving.spares=['rebreather']
export const byBusiness={
  restaurant:'kitchen',canteen:'kitchen',bakery:'kitchen',pastry:'kitchen',butcher:'kitchen',deli:'kitchen',
  cafe:'coffee',coffee:'coffee',pub:'service',bar:'service',biergarten:'service',fast_food:'takeaway',ice_cream:'takeaway',
  car_repair:'workshop',garage:'workshop',garages:'workshop',bicycle:'workshop',motorcycle:'workshop',
  post_office:'mail',ferry_terminal:'ship',police:'patrol',fire_station:'turnout',bank:'security',courthouse:'security',
  hospital:'medical',clinic:'medical',doctors:'medical',dentist:'surgery',veterinary:'medical',pharmacy:'lab',
  laboratory:'lab',research_institute:'lab',electronics:'trade',hardware:'trade',workshop:'trade',factory:'trade',
  industrial:'trade',craft:'trade',farm:'field',barn:'field',cowshed:'field',greenhouse:'field',stable:'field',
  sports_centre:'games',sports_hall:'games',public_bath:'pool',aquarium:'diving',cinema:'event',theatre:'event',
  arts_centre:'event',hotel:'reception',motel:'reception',hostel:'reception'
}
export const byVenue={
  'air-cargo':'ramp',freight:'trade',sorting:'mail',ferry:'ship',emergency:'rescue',children:'medical',
  'cycle-depot':'courier','signal-depot':'power','solar-power':'power','wind-power':'power',
  'weather-station':'forestry','seed-bank':'lab',sawmill:'trade','cold-store':'cold',cannery:'trade',
  'service-station':'workshop',refuge:'forestry',keeper:'ship',boxing:'boxing',climbing:'climbing',
  fitness:'athletic',dance:'athletic',swimming:'pool',gymnasium:'games',bowling:'event',billiards:'event',
  skate:'athletic',botanical:'lab',observatory:'lab',planetarium:'event'
}
const get=(table,key)=>Object.hasOwn(table,key)?table[key]:undefined
// A farm's timber or instrument store is part of the same operation.
// Preserve its inventory when the second workspace becomes a storage bay.
export const stockVenue=room=>room.venue||room.storageFor
export const departmentFor=room=>get(byVenue,stockVenue(room))??get(byBusiness,room.business)
const cabinets=['wardrobe','cabinet','clothing','rack','industrial']
const stockPoint=new Set([...cabinets,'shelf'])
export const spareChance=.32
const personal=new Set(['shoes','rail','wardrobe','hall'])
export const workplaceChance=key=>personal.has(key)?1:ranges[key].chance
export function acceptsClothes(f){
  if(!f.room||!stockPoint.has(f.fitting)||f.issue||f.post||f.storage||f.metro||
    f.vehicle||f.pickup||f.stall||f.reserve||!Object.hasOwn(ranges,f.workwear))return false
  if(personal.has(f.workwear))return ['clothing','wardrobe','shelf'].includes(f.fitting)
  return departmentFor(f)===f.workwear
}

// Claim a real, searchable fitting after the floor plan has been finalised.
// Prefer clothing storage over stock racks and the main service counter.
// Never change a container ID, the building name or its use for trading.
export function staffClothes(room,shelf,issue){
  if(room.level||room.ghost||room.satchel||room.hall&&room.hall!=='community')return
  const line=departmentFor(room)
  if(!line||random(hash(room.id+'/laundry',room.salt))()>=ranges[line].chance)return
  for(const type of cabinets){
    const fitting=room.fittings.find(f=>f!==shelf&&f.type===type&&!f.outerwear)
    if(fitting)return {fitting,line}
  }
  if(shelf&&!issue&&shelf.type!=='mailboxes')return {fitting:shelf,line}
}
export function clothingLabel(staff,piece,room){
  if(staff&&staff.fitting===piece)return {workwear:staff.line,issueName:ranges[staff.line].name}
  if(room.ghost||!piece)return
  if(piece.outerwear)return {workwear:'hall'}
  if(piece.type==='wardrobe'||piece.type==='clothing'){
    const name=room.business
    return {workwear:name==='shoes'?'shoes':name==='clothes'||name==='tailor'?'rail':'wardrobe'}
  }
}

// Price, inventory ID and physical properties come from the same cuts as
// the actors. A new fabric is derived only for a previously unopened source.
// The player can preview that fabric without stocking or marking a container.
const prepared=new WeakMap()
export function uniformStock(f,seed){
  const issued=f.workwear==='military'&&(f.military==='gear'||f.military==='command')
  const line=issued?militaryLine(f):acceptsClothes(f)?ranges[f.workwear]:null
  if(!line)return
  const memo=prepared.get(f)
  if(memo?.seed===seed&&memo?.line===line&&memo?.id===f.id)return memo.fabrics
  if(issued){
    // The Wear set preview and the host's confirmation must agree with
    // the exact wearable subset. Weapons and food stay in the case.
    const state={preset:f.military==='command'?48:46,seed:hash(f.id+'/dye',seed)}
    const fabrics={}
    for(const id of Object.keys(militaryStock(f,seed))){
      if(Object.hasOwn(inventoryGear,id))fabrics[id]=Object.freeze(garmentFabric(state,inventoryGear[id]))
    }
    prepared.set(f,{seed,line,id:f.id,fabrics:Object.freeze(fabrics)})
    return fabrics
  }
  const r=random(hash(f.id+'/clothing',seed)),preset=r.pick(line.presets)
  const state=dress(preset,hash(f.id+'/dye',seed))
  if(line.slots.length)state.items=state.items.filter(i=>line.slots.includes(recoverable.get(i.id)?.slot))
  const fabrics=clothingManifest(state)
  if(line.limit){
    const keys=Object.keys(fabrics)
    const count=r.int(1,line.limit)
    while(keys.length>count){
      const [id]=keys.splice(r.int(0,keys.length-1),1)
      delete fabrics[id]
    }
  }
  if(line.spares){
    const roll=random(hash(f.id+'/spares',seed))
    if(roll()<spareChance){
      const cut=roll.pick(line.spares),item=recoverable.get(cut)
      fabrics[item.id]??=garmentFabric(state,cut)
    }
  }
  if(!Object.keys(fabrics).length)return
  for(const dye of Object.values(fabrics))Object.freeze(dye)
  prepared.set(f,{seed,line,id:f.id,fabrics:Object.freeze(fabrics)})
  return fabrics
}

export function fabricAt(g,f,id){
  if(!f)return
  const stored=g.storedFabrics?.[f.id]?.[id]
  if(stored||!f.workwear||Object.hasOwn(g.cache??{},f.id))return stored
  return uniformStock(f,g.seedInt)?.[id]
}
