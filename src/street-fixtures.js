import {benchIron,russianLamp,russianPlaque} from './russian-streets.js'
import {russianBusPlate,russianShelter} from './russian-transit.js'

// Regions can supply individual fittings. A stop plate and shelter share
// a boarding pad, including the portion painted by a neighbouring sector.
const fixtures=new Map([
  ['ru',{lamp:russianLamp,seat:0xdba875,bench:benchIron,plaque:russianPlaque,plate:russianBusPlate,shelter:russianShelter}]
])
export const streetFixtures=tile=>fixtures.get(tile.district?.lang)
