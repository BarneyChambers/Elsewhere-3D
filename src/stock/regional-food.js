import {languageList} from '../../Elsewhere/src/languages.js'
import {hash,random} from '../geo.js'
import {markets} from '../food/seasonings.js'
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

export function supplyRegion(room,place){
  if(room.ghost||room.hall||room.campus||room.storageFor||!Object.hasOwn(foodRates,place))return
  if(place!=='meal'&&!room.store)return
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
