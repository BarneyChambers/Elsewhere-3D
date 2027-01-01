import {site} from './site.js'
import {culvert,installation,serviceDrop,utilityYard} from './installations.js'

// Doors and business points are consumed by building(). The lane and
// carpark continue through the ordinary streets and fuel-service builders.
export function buildHoldingPart(tile,f){
  switch(f.fringe.part){
    case 'building': case 'forecourt':return false
    case 'lane':culvert(tile,f);return false
    case 'pole': case 'wire':serviceDrop(tile,f);break
    case 'pump': case 'tower':installation(tile,f);break
    case 'yard':{
      const g=site(tile,f.fringe)
      if(['relay','water','well','substation'].includes(g.kind))utilityYard(g)
    }
  }
  return true
}
