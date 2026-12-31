import catalogue from '../docs/Zombie-outfits.json' with {type:'json'}
import {dist2,hash,pick,random,roll,segDist2} from './geo.js'

// The wardrobe and the playable tables share the same stable catalogue IDs.
// The draw for a rare encounter is independent of both occupation and gear.
const rows=catalogue.groups.flatMap(g=>g.outfits)
export const outfits=Object.fromEntries(rows.map(o=>[o.id,o]))
const workers={},specialists={},rare=[],ordinary=[]
for(const o of rows){
  const group=o.id.slice(0,3)
  if(o.rare){
    specialists[group]=o.id
    rare.push(o.id)
  }else{
    (workers[group]??=[]).push(o.id)
    ordinary.push(o.id)
  }
}
const business=new Map()
for(const [group,list] of Object.entries({
  MED:'hospital clinic dentist doctors pharmacy veterinary medical',
  CIV:'fire_station police courthouse civic townhall parking prison',
  KIT:'restaurant cafe bakery butcher fast_food pub bar ice_cream seafood refectory',
  OFC:'office commercial bank insurance',
  GAR:'garage garages car car_repair car_wash car_parts fuel bicycle auto tyres',
  BLD:'construction builder builders_yard hardware',
  UTL:'substation plant wastewater_plant water_works pumping_station power_station',
  TRN:'station train_station subway_entrance halt tram_stop bus_station bus_stop',
  SEA:'marina harbour lighthouse ferry_terminal pier dock shipyard',
  AIR:'aerodrome terminal hangar',
  AGR:'farm farmyard farmhouse orchard vineyard allotments barn stable greengrocer',
  RNG:'cabin forest wood camp_site chalet alpine_hut ranger_station nature_reserve',
  RTL:'retail clothes grocery supermarket marketplace mall florist convenience',
  HTL:'hotel motel hostel guest_house resort',
  EDU:'library school university college museum kindergarten gallery',
  STG:'theatre cinema studio music arts_centre concert_hall',
  REC:'stadium swimming_pool sports_centre pitch park fitness_centre beach',
  PST:'post_office post_box warehouse depot freight',
  MFG:'industrial factory workshop mill',
  NBR:'house detached semidetached_house residential bungalow terrace apartments dormitory'
}))for(const name of list.split(' '))business.set(name,group)
business.set('fish market','SEA')
business.set('hydroelectric station','UTL')
business.set('pumping station','UTL')
// Where the source gives a precise trade, bias part of the local share
// towards its signature uniform. The other workers still draw from the
// whole sector, so a pharmacy can have a pharmacist and visiting patients.
for(const [businessName,id] of Object.entries({
  pharmacy:'MED-05',dentist:'MED-08',veterinary:'MED-09',hospital:'MED-01',clinic:'MED-02',
  police:'CIV-01',fire_station:'CIV-04',parking:'CIV-06',restaurant:'KIT-01',bakery:'KIT-04',
  cafe:'KIT-07',butcher:'KIT-05',office:'OFC-01',bank:'OFC-04',car_repair:'GAR-01',
  garage:'GAR-01',tyres:'GAR-02',fuel:'GAR-05',bicycle:'GAR-08',bus_stop:'TRN-03',
  ferry_terminal:'SEA-01',orchard:'AGR-01',vineyard:'AGR-04',supermarket:'RTL-02',
  florist:'RTL-03',hotel:'HTL-01',library:'EDU-02',school:'EDU-01',cinema:'STG-02',
  beach:'REC-04',post_office:'PST-01',warehouse:'PST-07'
}))business.set(businessName,id)
function workplace(t){
  if(t.aeroway)return 'AIR'
  if(t.power)return 'UTL'
  if(t.railway)return 'TRN'
  return business.get(t.amenity)||business.get(t.tourism)||business.get(t.leisure)||
    business.get(t.man_made)||business.get(t.shop)||(t.shop?'RTL':t.office?'OFC':business.get(t.building))
}

// Only the owning sector contributes. An offset to find clear pavement or
// an adjacent sector arriving late must never change a worker's identity.
const districts=new WeakMap()
function district(d){
  const addresses=new Map(),sites=[],roads=[]
  for(const r of d.rooms||[]){
    const group=r.company===1?'AIR':r.company===7?'STG':r.campus?'EDU':business.get(r.business)
    if(group)addresses.set(r.id,group)
  }
  for(const door of d.doors||[]){
    const group=addresses.get(door.id)||workplace(door.tags||{})||business.get(door.kind)
    if(group){
      addresses.set(door.id,group)
      sites.push({p:door.p,group})
    }
  }
  for(const f of d.features||[]){
    const t=f.tags
    if(f.kind==='point'){
      const group=workplace(t)||business.get(t.highway)
      if(group){
        addresses.set(f.id,group)
        sites.push({p:f.p[0],group})
      }
    }else if(f.kind==='line'){
      const group=t.railway?'TRN':t.aeroway?'AIR':t.route==='ferry'?'SEA':
        ['path','track','footway'].includes(t.highway)?'RNG':
        ['primary','secondary','motorway','trunk'].includes(t.highway)?'PST':null
      if(group)roads.push({path:f.p,group})
    }
  }
  for(const f of d.fixtures||[])if(f.type==='garage')sites.push({p:f.p,group:'GAR'})
  const family=d.rooms?.find(r=>r.architecture)?.architecture
  const {temperature,biome,elevation}=d.env||{}
  const cold=temperature<.27||biome==='alpine'||elevation>1650
  const route=d.quays?.length?'SEA':d.planes?.length?'AIR':
    cold||biome==='forest'||biome==='taiga'?'RNG':biome&&!d.doors?.length?'AGR':'NBR'
  const mix=regional[family]||(cold?regional.timber:temperature>.62?regional.tile:regional.brick)
  const result={addresses,sites,roads,mix,route}
  districts.set(d,result)
  return result
}
const regional={
  timber:['RNG','AGR','HTL'],panel:['TRN','MFG','UTL'],brick:['OFC','KIT','BLD'],
  court:['RTL','BLD','AGR'],veranda:['SEA','AGR','KIT'],tile:['KIT','AGR','REC'],
  lantern:['TRN','OFC','STG'],gallery:['RTL','MFG','PST'],glass:['OFC','HTL','AIR'],
  stone:['EDU','STG','CIV']
}
const travelling=['TRN','PST','GAR','UTL','CIV']
const related={AIR:'PST',BLD:'GAR',MFG:'GAR',HTL:'STG',REC:'RNG',CIV:'MED'}
export {catalogue as occupationRoster,business,regional,travelling,related}
function localGroup(d,id,p,site){
  const address=site||(id.endsWith('/front')?id.slice(0,-6):id.endsWith('/resident')?id.slice(0,-9):null)
  let group=d.addresses.get(address)
  if(!group){
    let best=26**2
    for(const s of d.sites){
      const distance=dist2(p,s.p)
      if(distance<best){best=distance;group=s.group}
    }
  }
  if(!group){
    let best=13**2
    for(const road of d.roads)for(let i=1;i<road.path.length;i++){
      const distance=segDist2(p,road.path[i-1],road.path[i])
      if(distance<best){best=distance;group=road.group}
    }
  }
  return group||d.route
}
export function profession(id,seed,d,p,site){
  const key=hash(id+'/occupation',seed)
  const special=roll(key)<1/catalogue.rareEvery,chance=roll(key,1)
  const data=d&&p&&(districts.get(d)||district(d))
  if(!special){
    if(chance<.12)return pick(ordinary,key,2)
    if(chance<.24)return pick(workers[pick(data?.mix||regional.brick,key,3)],key,2)
    if(chance<.34||id.endsWith('/occupant')&&chance<.63)return pick(workers[pick(travelling,key,3)],key,2)
    if(chance<.46)return pick(workers.NBR,key,2)
  }
  const local=data?localGroup(data,id,p,site):'NBR',group=local.slice(0,3)
  if(special){
    const nearby=specialists[group]||specialists[related[group]]
    return nearby&&chance<.8?nearby:pick(rare,key,2)
  }
  if(chance>=.8&&outfits[local]&&!outfits[local].rare)return local
  return pick(workers[group],key,2)
}

const [common,uncommon]=catalogue.weights
export function outfitLoot(id,seed,outfit){
  const row=outfits[outfit],chance=roll(hash(id+'/pockets',seed))*100
  const item=row.loot[chance<common?0:chance<common+uncommon?1:2]
  const loot={[item]:1}
  if(row.rare)loot[rewards[outfit].id]=1
  return loot
}

// A fallen infected can carry one everyday weapon in addition to their pockets.
export const infectedMelee=['fw105','fw108','fw113','fw126','fw130','fw140','fw141','fw124']
export const infectedMeleeChance=.10

export function infectedStock(id,seed,outfit=profession(id,seed)){
  const bag=outfitLoot(id,seed,outfit)
  const r=random(hash(id+'/melee',seed))
  if(r()<infectedMeleeChance)bag[r.pick(infectedMelee)]=1
  return bag
}

// Each special item is issued exclusively in addition to the normal roll.
export const rewards={
  'MED-10':{id:'skylark',art:'firstbox',weight:.22,slot:'neck',slots:6,note:'Wear this shoulder sling for six extra pockets. Leaves your back free for a pack.'},
  'GAR-10':{id:'redline',art:'handbook',weight:.15,action:'Log setup',note:'In a stopped car, save the current tuning. Use again to swap it with the saved setup.'},
  'TRN-10':{id:'departure',art:'watch',weight:.08,action:'Check sunset',note:'Read the local sunset time. Carry this watch for a chime half an hour before sunset.'},
  'SEA-10':{id:'keeper',art:'binoculars',weight:.36,action:'Look',note:'Raise the scope to mark a sighted place on the map and log its compass bearing.'},
  'AGR-10':{id:'winterpear',art:'seed',weight:.03,action:'Plant',note:'Plant by a vegetable plot for a perennial crop of pears every 18 hours, even in frost.'},
  'RNG-10':{id:'ridgeline',art:'map',weight:.18,action:'Survey',note:'Select a route or waypoint on the map to read the ascent and descent over nearby ground.'},
  'STG-10':{id:'pier',art:'cassette',weight:.062,action:'Listen',note:'A live recording of the final encore. Restores mood and energy once every two hours.'},
  'PST-10':{id:'routezero',art:'postbag',weight:.85,slot:'back',slots:30,carry:120,note:'Airmail bag with five rows of pockets and 120 kg of extra carrying capacity.'}
}
