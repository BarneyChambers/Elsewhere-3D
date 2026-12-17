import {hits,pad} from '../geo.js'

// The atlas already has an extensible tag contract. Look at the purpose of
// a site before the shell of its building, then the surrounding land use.
const aliases={
  residential:'house apartments terrace residential detached semidetached_house bungalow',
  hospital:'hospital clinic veterinary medical pharmacy doctors dentist healthcare',
  airport:'airport terminal aerodrome helipad heliport hangar',
  military:'military barracks base naval_base airbase',
  construction:'construction builder builders_yard',
  police:'police police_station sheriff',
  prison:'prison jail detention_centre',
  farm:'farm farmhouse farmyard farmland orchard vineyard allotments barn stable meadow',
  restaurant:'restaurant pub cafe refectory dining canteen bakery kitchen',
  fast_food:'fast_food ice_cream',
  beach:'beach beach_resort swimming_pool',
  church:'church cathedral chapel abbey',
  ski:'ski ski_resort ski_school skiing snowboard snowboarding',
  financial:'financial financial_district bank office insurance commercial government',
  retail:'retail supermarket clothes electronics books mall marketplace convenience',
  industrial:'industrial factory workshop warehouse mill plant substation wastewater_plant',
  wedding:'wedding wedding_venue banquet_hall',
  stadium:'stadium sports_centre pitch ice_rink arena',
  research:'science research laboratory research_institute',
  spaceport:'spaceport cosmodrome launchpad space_centre',
  fire_station:'fire_station ambulance_station',
  university:'university college library school campus dormitory',
  mine:'mine mineshaft quarry',
  garage:'garage garages auto car_repair car_parts tyres car_wash fuel',
  maritime:'harbour marina pier dock lighthouse ferry_terminal shipyard port',
  post_office:'post_office post_box depot sorting_office',
  transit:'station subway_entrance bus_station train_station tram_stop bus_stop halt',
  gym:'gym fitness_centre martial_arts boxing',
  circuit:'raceway karting motocross motor',
  alpine:'alpine_hut mountain_pass',
  wilderness:'wood forest camp_site cabin nature_reserve ranger_station',
  festival:'festival fairground',
  costume_shop:'costume costume_shop fancy_dress',
  amusement_park:'amusement_park theme_park',
  entertainment:'bar cinema theatre studio nightclub concert_hall arts_centre music_venue',
  ceremonial:'memorial museum palace monument'
}
export const trades=new Map()
for(const [environment,names] of Object.entries(aliases)){
  for(const name of names.split(' '))trades.set(name,environment)
}
export function featureEnvironment(t,feature={}){
  if(t.military||t.landuse==='military')return 'military'
  if(t.amenity==='place_of_worship'&&t.religion==='christian')return 'church'
  if(t.aeroway==='spaceport'||t['space:facility'])return 'spaceport'
  if(t.aeroway)return 'airport'
  if(t['piste:type']||t.aerialway)return 'ski'
  for(const value of [feature.campus?.role,t.amenity,t.shop,t.office,t.tourism,t.leisure,t.sport,
    t.man_made,t.highway,t.railway,t.building,t.natural,t.landuse,t.historic]){
    if(trades.has(value))return trades.get(value)
  }
  if(feature.port)return 'maritime'
  if(feature.campus)return 'university'
  if(t.shop)return 'retail'
  if(t.office)return 'financial'
  if(t.power)return 'industrial'
  if(t.railway)return 'transit'
}

// Straight-line distance in metres. A frontage across the road can have visitors
// from a nearby institution. A military installation never casts a radius.
export const catchment={police:64,hospital:52,fire_station:44,prison:28,airport:54,construction:32,
  university:40,garage:26,stadium:48,restaurant:24,beach:35,post_office:28,industrial:28,church:26}

// Index the existing padded query once. Keep only the neighbouring features
// omitted from this sector's clipped map, with no duplicate map icons, stock
// or doors. A service lease has a point of entry and no separate atlas POI.
export function venueIndex(fs,services){
  const entries=[]
  const add=(id,p,environment,box)=>{
    const radius=catchment[environment]
    if(radius)entries.push({id,p,environment,box,range:pad(box,radius)})
  }
  for(const f of fs)if(f.kind==='point'||f.kind==='area')
    add(f.id,f.p,featureEnvironment(f.tags,f),f.box)
  for(const {id,p,business} of services?.values()||[])
    add(id,[p],featureEnvironment(business.tags),[...p,...p])
  return entries
}
export function nearbyVenues(index,box){
  const nearby=[]
  for(const v of index)if(hits(v.range,box)&&!hits(v.box,box)){
    const {id,p,environment}=v
    nearby.push({id,p,environment})
  }
  return nearby
}
