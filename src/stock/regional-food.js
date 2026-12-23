import {languageList} from '../../Elsewhere/src/languages.js'
import {hash,random} from '../geo.js'
import {markets,marketMeals} from '../food/seasonings.js'
import {teaMenu} from '../food/tearoom.js'
import {houseSpecials} from '../food/kitchens.js'
import {restaurants} from './kitchens.js'
import {specialtyFor} from './specialties.js'

// Keep the pantry tied to the building's own city, including flats over
// shops. The nearest sector centre can be across the language boundary.
// A merchant also deals with one other region. The public assortment
// never needs a roll or a look into a saved container to identify it.
const regions=Object.keys(markets)
export const locality=Object.fromEntries(languageList.map(l=>[l.code,l.name]))
export const foodRates={
  grocery:{shelf:.81,market:.74,rack:.58,cabinet:.43},
  restaurant:{shelf:.65,bench:.72,cabinet:.54},
  meal:{shelf:.38,cabinet:.34}
}
export const importChance=.24

// Local service adds one daily offer and a chance at one loose serving.
// The alternate worktop draw never touches the pantry or a saved item.
export const menus={coffee:'cafe',pub:'cafe',bakery:'cafe',restaurant:'dining'}
export const tableChance=.64
// The cuisine recorded by the world generator takes precedence over
// the city at street level. Generic and local restaurants follow the city.
// Select a stable house menu for a restaurant signed simply as Asian.
export const cuisines={pizza:['it'],italian:['it'],indian:['hi'],asian:['zh','ja','id']}
export const cuisineNames=Object.fromEntries(Object.entries(restaurants).map(([key,r])=>[key,r.seller.label]))
export const regionalTables=Object.fromEntries(regions.flatMap(code=>{
  const staples=markets[code]
  const meal=marketMeals.find(row=>staples.every(k=>row[6][k]))
  return [
    ['cafe_'+code,{label:locality[code]+' region · Cafés, bakeries and pubs',ids:teaMenu[code]}],
    ['dining_'+code,{label:locality[code]+' region · Restaurants',ids:[meal[0],houseSpecials[code][0],...teaMenu[code]]}]
  ]
}))

for(const [cuisine,r] of Object.entries(restaurants))
  regionalTables['menu_'+cuisine]={label:r.seller.label,ids:r.plates}

export function menuLine(place,region,cuisine){
  if(place==='restaurant'&&Object.hasOwn(restaurants,cuisine))return 'menu_'+cuisine
  if(Object.hasOwn(menus,place)&&Object.hasOwn(markets,region))return menus[place]+'_'+region
}

export function localDish(f){
  if(!f.counter||!f.region||f.fitting!=='shelf'||f.company!=null||f.issue||f.post||f.stall||
    f.metro||f.reserve||f.pickup||f.vehicle||f.storage||specialtyFor(f))return
  return regionalTables[menuLine(f.place,f.region,f.cuisine)]?.ids
}

export function supplyRegion(room,place){
  if(room.ghost||room.hall||room.campus||room.storageFor)return
  if(!Object.hasOwn(foodRates,place)&&!Object.hasOwn(menus,place))return
  if(place!=='meal'&&!room.store)return
  if(!room.level&&place==='restaurant'&&Object.hasOwn(cuisines,room.cuisine)){
    const options=cuisines[room.cuisine]
    return options.includes(room.marketRegion)?room.marketRegion:options[hash(room.id+'/house-menu',0)%options.length]
  }
  if(Object.hasOwn(markets,room.marketRegion))return room.marketRegion
}

export function regionalGoods(f){
  const {place,fitting,region}=f
  if(!region||!Object.hasOwn(markets,region)||!Object.hasOwn(foodRates,place)||
    !Object.hasOwn(foodRates[place],fitting)||f.workwear&&fitting==='cabinet'||f.issue||f.post||f.company!=null||
    f.roadStock||f.vehicle||f.metro||f.storage||f.gathering||f.pickup||f.reserve||f.stall||specialtyFor(f))return
  const local=markets[region],rate=foodRates[place][fitting]
  if(place==='grocery'&&['shelf','market','rack'].includes(fitting)){
    const offset=1+hash(f.id+'/merchant',0)%(regions.length-1)
    const supplier=regions[(regions.indexOf(region)+offset)%regions.length]
    return {local,rate,supplier,imports:markets[supplier]}
  }
  return {local,rate}
}

export function rollRegion(f,seed,put){
  const stock=regionalGoods(f)
  if(!stock)return
  const local=random(hash(f.id+'/local-kitchen',seed))
  if(local()<stock.rate)put(local.pick(stock.local))
  if(stock.imports){
    const delivery=random(hash(f.id+'/imported-kitchen',seed))
    if(delivery()<importChance)put(delivery.pick(stock.imports))
  }
}

export function possibleRegion(f,ids){
  const stock=regionalGoods(f)
  if(stock)ids.push(...stock.local,...stock.imports??[])
}
