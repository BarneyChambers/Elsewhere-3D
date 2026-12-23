export {projection} from './facade-space.js'
import {estateHousing,housingWall} from './chinese-housing.js'
import {quayWall} from './chinese-waterfront.js'
import {laneWall} from './chinese-lanes.js'
import {arcadeWall} from './chinese-arcades.js'
import {worksWall} from './works-fronts.js'
import {estateApartment} from './russian-panels.js'
import {estateWall} from './russian-estates.js'
import {courtyardQuarter,courtyardWall} from './arabian-houses.js'
import {timberHome} from './russian-verges.js'
import {timberWall} from './russian-timber.js'
import {perimeterBlock} from './russian-attics.js'
import {perimeterWall} from './russian-perimeter.js'
import {villaWall} from './arabian-villas.js'
import {boulevardStone} from './commercial-towers.js'
import {exchangeOffice} from './russian-exchange.js'
import {stoneOffice} from './russian-offices.js'

// The room owns its openings and collision. Select one exterior for a
// street before drawing any window cases. A tenant's display and the
// ground entrance remain attached to the door in the room builder.
export function exterior(a,venue){
  if(a?.works)return worksWall
  if(estateHousing(a))return housingWall
  if(a?.quay)return quayWall
  if(a?.lane)return laneWall
  if(a?.arcade)return arcadeWall
  if(estateApartment(a?.quarter))return estateWall
  if(!venue&&a?.quarter?.region==='ar'&&a.quarter.district==='villas'&&!a.glazed)return villaWall
  if(!venue&&courtyardQuarter(a))return courtyardWall
  if(timberHome(a?.quarter))return timberWall
  if(perimeterBlock(a?.quarter))return perimeterWall
  if(!venue&&a?.quarter?.region==='ar'&&a.quarter.district==='boulevard'&&!a.glazed)return boulevardStone
  if(exchangeOffice(a?.quarter)&&!a.glazed)return stoneOffice
}
