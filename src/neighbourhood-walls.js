import {facadeSpace} from './facade-space.js'
import {estateHousing,housingWall} from './chinese-housing.js'
import {quayWall} from './chinese-waterfront.js'
import {laneWall} from './chinese-lanes.js'
import {estateApartment} from './russian-panels.js'
import {estateWall} from './russian-estates.js'
import {courtyardQuarter,courtyardWall} from './arabian-houses.js'
import {timberHome} from './russian-verges.js'
import {timberWall} from './russian-timber.js'
import {perimeterBlock} from './russian-attics.js'
import {perimeterWall} from './russian-perimeter.js'
import {boulevardStone} from './commercial-towers.js'
import {exchangeOffice} from './russian-exchange.js'
import {stoneOffice} from './russian-offices.js'
import {ringsIntersect} from './geo.js'

// The room owns its openings and collision. Select one exterior for a
// street before drawing any window cases. A tenant's display and the
// ground entrance remain attached to the door in the room builder.
export function exterior(a,venue){
  if(estateHousing(a))return housingWall
  if(a?.quay)return quayWall
  if(a?.lane)return laneWall
  if(estateApartment(a?.quarter))return estateWall
  if(!venue&&courtyardQuarter(a))return courtyardWall
  if(timberHome(a?.quarter))return timberWall
  if(perimeterBlock(a?.quarter))return perimeterWall
  if(!venue&&a?.quarter?.region==='ar'&&a.quarter.district==='boulevard'&&!a.glazed)return boulevardStone
  if(exchangeOffice(a?.quarter)&&!a.glazed)return stoneOffice
}

// A folded or L-shaped frontage can face its own return. Test the actual
// apron rather than the centre of a wall before projecting beyond it.
export function projection(f,w,blocks){
  const {q,len}=w
  let {gap}=facadeSpace(f,w,blocks,2.15)
  if(f.p.length>4&&gap>.12){
    for(const depth of [gap,.86,.38]){
      if(depth>gap)continue
      const zone=[q(.06,.012),q(len-.06,.012),q(len-.06,depth),q(.06,depth)]
      if(!ringsIntersect(zone,f.p))return depth
    }
    return 0
  }
  return gap
}
