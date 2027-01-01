import {site} from './site.js'
import {culvert,installation,serviceDrop,utilityYard} from './installations.js'
import {camp,layby,ruin} from './shelters.js'
import {industry} from './industry.js'
import {residence,roadside} from './frontage.js'

const yards={
  relay:utilityYard,water:utilityYard,well:utilityYard,substation:utilityYard,
  camp,ruin,layby,works:industry,quarry:industry,depot:industry,salvage:industry,
  homes:residence,farm:residence,cottage:residence,shop:roadside,checkpoint:roadside,fuel:roadside
}

// Doors and business points are consumed by building(). The lane and
// carpark continue through the ordinary streets and fuel-service builders.
export function buildHoldingPart(tile,f){
  switch(f.fringe.part){
    case 'building': case 'forecourt':return false
    case 'lane':culvert(tile,f);return false
    case 'pole': case 'wire':serviceDrop(tile,f);break
    case 'pump': case 'tower':installation(tile,f);break
    case 'yard':yards[f.fringe.kind](site(tile,f.fringe));break
  }
  return true
}
