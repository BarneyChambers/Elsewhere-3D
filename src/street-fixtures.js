import {cityAt} from './regions.js'
import {chineseColumn} from './chinese-lamp-columns.js'
import {chineseBusPlate} from './chinese-bus-stops.js'
import {chineseShelter} from './chinese-bus-shelters.js'
import {chineseMast} from './chinese-utility-poles.js'
import {chineseLamp,chineseBench} from './chinese-street-fittings.js'
import {russianColumn} from './russian-lamp-columns.js'
import {russianMast} from './russian-masts.js'
import {benchIron,russianLamp,russianPlaque} from './russian-streets.js'
import {russianBusPlate,russianShelter} from './russian-transit.js'
import {arabianColumn} from './arabian-lamp-columns.js'
import {arabianMast} from './arabian-masts.js'
import {arabianLamp,arabianBench,arabianPlaque} from './arabian-street-fittings.js'
import {arabianBusPlate,arabianShelter} from './arabian-transit.js'

// Regions can supply individual fittings. A stop plate and shelter share
// a boarding pad, including the portion painted by a neighbouring sector.
const fixtures=new Map([
  ['zh',{mast:chineseMast,column:chineseColumn,lamp:chineseLamp,seat:0xc09767,bench:chineseBench,plate:chineseBusPlate,shelter:chineseShelter}],
  ['ru',{mast:russianMast,column:russianColumn,lamp:russianLamp,seat:0xdba875,bench:benchIron,plaque:russianPlaque,plate:russianBusPlate,shelter:russianShelter}],
  ['ar',{mast:arabianMast,column:arabianColumn,lamp:arabianLamp,seat:0xe4b17a,bench:arabianBench,plaque:arabianPlaque,plate:arabianBusPlate,shelter:arabianShelter}]
])
export const streetFixtures=(tile,district=tile.district)=>fixtures.get(district?.lang)

// At a town approach the road can cross a whole sector without a house.
// Recover its town only for fittings on that road. A country palette
// has no town centre and cannot assign the sector an address.
export function roadDistrict(tile,id,p){
  if(tile.district||!tile.world||tile.isles||!id)return tile.district
  const city=cityAt(tile.world,id,p)
  return city?.center&&fixtures.has(city.lang)?city:null
}
